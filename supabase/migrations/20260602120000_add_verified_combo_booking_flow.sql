/*
  # Verified combo booking and payout release

  Books movie seats through a single database function, validates live combo
  offers, and releases partner earnings only after the required verification.
*/

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS theater_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS restaurant_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS payout_released_at timestamptz,
  ADD COLUMN IF NOT EXISTS combo_payout_status text NOT NULL DEFAULT 'not_required'
    CHECK (combo_payout_status IN ('not_required', 'awaiting_theater', 'awaiting_restaurant', 'ready', 'released'));

DROP POLICY IF EXISTS "Restaurant reps can view combo bookings" ON bookings;
CREATE POLICY "Restaurant reps can view combo bookings"
  ON bookings FOR SELECT TO authenticated
  USING (
    combo_deal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM combo_deals
      JOIN restaurants ON restaurants.id = combo_deals.restaurant_id
      WHERE combo_deals.id = bookings.combo_deal_id
      AND restaurants.owner_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION release_booking_payout(target_booking_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_booking bookings%ROWTYPE;
  selected_payment payments%ROWTYPE;
  selected_show shows%ROWTYPE;
  selected_combo combo_deals%ROWTYPE;
  month_num integer := EXTRACT(MONTH FROM now())::integer;
  year_num integer := EXTRACT(YEAR FROM now())::integer;
BEGIN
  SELECT * INTO selected_booking
  FROM bookings
  WHERE id = target_booking_id
  FOR UPDATE;

  IF selected_booking.id IS NULL OR selected_booking.payout_released_at IS NOT NULL THEN
    RETURN;
  END IF;

  IF selected_booking.combo_deal_id IS NULL AND selected_booking.theater_verified_at IS NULL THEN
    RETURN;
  END IF;

  IF selected_booking.combo_deal_id IS NOT NULL
    AND (selected_booking.theater_verified_at IS NULL OR selected_booking.restaurant_verified_at IS NULL)
  THEN
    UPDATE bookings
    SET combo_payout_status = CASE
      WHEN theater_verified_at IS NULL THEN 'awaiting_theater'
      ELSE 'awaiting_restaurant'
    END
    WHERE id = selected_booking.id;
    RETURN;
  END IF;

  SELECT * INTO selected_payment
  FROM payments
  WHERE id = selected_booking.payment_id;

  SELECT * INTO selected_show
  FROM shows
  WHERE id = selected_booking.show_id;

  IF selected_payment.id IS NULL OR selected_show.id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO partner_earnings (
    partner_type, partner_id, period_month, period_year,
    total_revenue, total_commission, platform_fees, payout_amount
  ) VALUES (
    'theater', selected_show.theater_id, month_num, year_num,
    selected_payment.amount, selected_payment.theater_commission,
    selected_payment.platform_fee, selected_payment.theater_commission
  )
  ON CONFLICT (partner_type, partner_id, period_month, period_year)
  DO UPDATE SET
    total_revenue = partner_earnings.total_revenue + EXCLUDED.total_revenue,
    total_commission = partner_earnings.total_commission + EXCLUDED.total_commission,
    platform_fees = partner_earnings.platform_fees + EXCLUDED.platform_fees,
    payout_amount = partner_earnings.payout_amount + EXCLUDED.payout_amount,
    updated_at = now();

  IF selected_booking.combo_deal_id IS NOT NULL AND selected_payment.restaurant_commission > 0 THEN
    SELECT * INTO selected_combo
    FROM combo_deals
    WHERE id = selected_booking.combo_deal_id;

    INSERT INTO partner_earnings (
      partner_type, partner_id, period_month, period_year,
      total_revenue, total_commission, platform_fees, payout_amount
    ) VALUES (
      'restaurant', selected_combo.restaurant_id, month_num, year_num,
      selected_payment.amount, selected_payment.restaurant_commission,
      0, selected_payment.restaurant_commission
    )
    ON CONFLICT (partner_type, partner_id, period_month, period_year)
    DO UPDATE SET
      total_revenue = partner_earnings.total_revenue + EXCLUDED.total_revenue,
      total_commission = partner_earnings.total_commission + EXCLUDED.total_commission,
      payout_amount = partner_earnings.payout_amount + EXCLUDED.payout_amount,
      updated_at = now();
  END IF;

  UPDATE bookings
  SET payout_released_at = now(),
      combo_payout_status = 'released'
  WHERE id = selected_booking.id;
END;
$$;

CREATE OR REPLACE FUNCTION book_movie_show(
  p_show_id uuid,
  p_seat_ids uuid[],
  p_payment_method text,
  p_combo_deal_id uuid DEFAULT NULL
)
RETURNS TABLE (
  booking_id uuid,
  booking_reference text,
  qr_code text,
  payment_id uuid,
  total_amount numeric,
  advance_paid numeric,
  balance_due numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_show shows%ROWTYPE;
  selected_combo combo_deals%ROWTYPE;
  seat_count integer := COALESCE(array_length(p_seat_ids, 1), 0);
  regular_count integer;
  premium_count integer;
  gross_total numeric(10,2);
  payable_total numeric(10,2);
  advance_amount numeric(10,2);
  balance_amount numeric(10,2);
  platform_amount numeric(10,2);
  theater_amount numeric(10,2);
  restaurant_amount numeric(10,2) := 0;
  new_booking_id uuid;
  new_payment_id uuid;
  generated_qr text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to book seats.';
  END IF;

  IF seat_count = 0 THEN
    RAISE EXCEPTION 'Select at least one seat.';
  END IF;

  IF p_payment_method NOT IN ('card', 'upi', 'netbanking', 'wallet') THEN
    RAISE EXCEPTION 'Unsupported payment method.';
  END IF;

  SELECT * INTO selected_show
  FROM shows
  WHERE id = p_show_id AND is_active = true
  FOR UPDATE;

  IF selected_show.id IS NULL THEN
    RAISE EXCEPTION 'Show is not available.';
  END IF;

  PERFORM 1
  FROM seats
  WHERE id = ANY(p_seat_ids) AND show_id = p_show_id
  FOR UPDATE;

  IF (
    SELECT count(*) FROM seats WHERE id = ANY(p_seat_ids) AND show_id = p_show_id
  ) <> seat_count THEN
    RAISE EXCEPTION 'One or more selected seats are invalid for this show.';
  END IF;

  IF EXISTS (SELECT 1 FROM seats WHERE id = ANY(p_seat_ids) AND is_booked = true) THEN
    RAISE EXCEPTION 'One or more selected seats are already booked.';
  END IF;

  SELECT
    count(*) FILTER (WHERE seat_type = 'regular'),
    count(*) FILTER (WHERE seat_type = 'premium')
  INTO regular_count, premium_count
  FROM seats
  WHERE id = ANY(p_seat_ids);

  gross_total := (regular_count * selected_show.price_regular) + (premium_count * selected_show.price_premium);
  payable_total := gross_total;

  IF p_combo_deal_id IS NOT NULL THEN
    SELECT * INTO selected_combo
    FROM combo_deals
    WHERE id = p_combo_deal_id
      AND theater_id = selected_show.theater_id
      AND is_active = true
      AND theater_approved = true
      AND restaurant_approved = true
      AND valid_from <= CURRENT_DATE
      AND valid_until >= CURRENT_DATE;

    IF selected_combo.id IS NULL THEN
      RAISE EXCEPTION 'This combo offer is expired or not approved by both partners.';
    END IF;

    IF seat_count < selected_combo.min_ticket_count THEN
      RAISE EXCEPTION 'This combo requires at least % tickets.', selected_combo.min_ticket_count;
    END IF;

    IF selected_combo.max_party_size IS NOT NULL AND seat_count > selected_combo.max_party_size THEN
      RAISE EXCEPTION 'This combo is limited to % guests.', selected_combo.max_party_size;
    END IF;

    payable_total := ROUND(gross_total - ((gross_total * selected_combo.discount_percentage) / 100), 2);
  END IF;

  IF p_combo_deal_id IS NULL THEN
    advance_amount := payable_total;
    balance_amount := 0;
  ELSE
    advance_amount := CEIL(payable_total * 0.75);
    balance_amount := payable_total - advance_amount;
  END IF;
  platform_amount := ROUND(advance_amount * 0.02, 2);

  IF p_combo_deal_id IS NULL THEN
    theater_amount := advance_amount - platform_amount;
  ELSE
    theater_amount := ROUND(((advance_amount - platform_amount) * ((selected_combo.commission_split->>'theater')::numeric)) / 100, 2);
    restaurant_amount := (advance_amount - platform_amount) - theater_amount;
  END IF;

  generated_qr := 'CINEATS-' || extract(epoch from now())::bigint || '-' || substring(auth.uid()::text, 1, 8);

  INSERT INTO bookings (
    user_id, show_id, total_amount, advance_paid, balance_due,
    payment_status, num_seats, qr_code, combo_deal_id, combo_payout_status
  ) VALUES (
    auth.uid(), p_show_id, payable_total, advance_amount, balance_amount,
    CASE WHEN p_combo_deal_id IS NULL THEN 'fully_paid' ELSE 'advance_paid' END,
    seat_count, generated_qr, p_combo_deal_id,
    CASE WHEN p_combo_deal_id IS NULL THEN 'not_required' ELSE 'awaiting_theater' END
  )
  RETURNING id INTO new_booking_id;

  INSERT INTO payments (
    payment_type, reference_id, user_id, amount, platform_fee,
    theater_commission, restaurant_commission, commission_rate,
    payment_method, payment_status, transaction_id, completed_at, combo_deal_id
  ) VALUES (
    CASE WHEN p_combo_deal_id IS NULL THEN 'ticket_booking' ELSE 'combo_booking' END,
    new_booking_id, auth.uid(), advance_amount, platform_amount,
    theater_amount, restaurant_amount,
    CASE WHEN p_combo_deal_id IS NULL THEN 100 ELSE (selected_combo.commission_split->>'theater')::numeric END,
    p_payment_method, 'completed',
    'TXN' || extract(epoch from now())::bigint || upper(substring(gen_random_uuid()::text, 1, 6)),
    now(), p_combo_deal_id
  )
  RETURNING id INTO new_payment_id;

  UPDATE bookings SET payment_id = new_payment_id WHERE id = new_booking_id;

  INSERT INTO booking_seats (booking_id, seat_id)
  SELECT new_booking_id, unnest(p_seat_ids);

  UPDATE seats SET is_booked = true WHERE id = ANY(p_seat_ids);
  UPDATE shows SET available_seats = GREATEST(available_seats - seat_count, 0) WHERE id = p_show_id;

  IF p_combo_deal_id IS NOT NULL THEN
    UPDATE combo_deals
    SET total_bookings = COALESCE(total_bookings, 0) + 1,
        total_revenue = COALESCE(total_revenue, 0) + advance_amount
    WHERE id = p_combo_deal_id;
  END IF;

  RETURN QUERY
  SELECT new_booking_id, b.booking_reference, b.qr_code, new_payment_id,
         b.total_amount, b.advance_paid, b.balance_due
  FROM bookings b
  WHERE b.id = new_booking_id;
END;
$$;

CREATE OR REPLACE FUNCTION verify_theater_booking(target_booking_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_booking bookings%ROWTYPE;
BEGIN
  SELECT b.* INTO selected_booking
  FROM bookings b
  JOIN shows s ON s.id = b.show_id
  JOIN theaters t ON t.id = s.theater_id
  WHERE b.id = target_booking_id AND t.owner_id = auth.uid()
  FOR UPDATE OF b;

  IF selected_booking.id IS NULL THEN
    RAISE EXCEPTION 'This ticket is not for your theater.';
  END IF;

  IF selected_booking.booking_status = 'cancelled' THEN
    RAISE EXCEPTION 'This ticket has been cancelled.';
  END IF;

  IF selected_booking.booking_status = 'completed' THEN
    RETURN 'Ticket was already verified at the theater.';
  END IF;

  UPDATE bookings
  SET booking_status = 'completed',
      theater_verified_at = COALESCE(theater_verified_at, now()),
      combo_payout_status = CASE
        WHEN combo_deal_id IS NULL THEN 'ready'
        WHEN restaurant_verified_at IS NULL THEN 'awaiting_restaurant'
        ELSE 'ready'
      END
  WHERE id = selected_booking.id;

  PERFORM release_booking_payout(selected_booking.id);
  RETURN 'Ticket verified. Payout will release after all required partner checks.';
END;
$$;

CREATE OR REPLACE FUNCTION verify_restaurant_combo(target_booking_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_booking bookings%ROWTYPE;
BEGIN
  SELECT b.* INTO selected_booking
  FROM bookings b
  JOIN combo_deals c ON c.id = b.combo_deal_id
  JOIN restaurants r ON r.id = c.restaurant_id
  WHERE b.id = target_booking_id AND r.owner_id = auth.uid()
  FOR UPDATE OF b;

  IF selected_booking.id IS NULL THEN
    RAISE EXCEPTION 'This combo booking is not for your restaurant.';
  END IF;

  IF selected_booking.booking_status = 'cancelled' THEN
    RAISE EXCEPTION 'This booking has been cancelled.';
  END IF;

  UPDATE bookings
  SET restaurant_verified_at = COALESCE(restaurant_verified_at, now()),
      combo_payout_status = CASE
        WHEN theater_verified_at IS NULL THEN 'awaiting_theater'
        ELSE 'ready'
      END
  WHERE id = selected_booking.id;

  PERFORM release_booking_payout(selected_booking.id);
  RETURN 'Combo verified. Payout will release after all required partner checks.';
END;
$$;

GRANT EXECUTE ON FUNCTION book_movie_show(uuid, uuid[], text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION verify_theater_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION verify_restaurant_combo(uuid) TO authenticated;
