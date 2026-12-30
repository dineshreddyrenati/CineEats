/*
  # Update movie booking payment split

  Movie-only bookings now collect 100% at booking time.
  Combo bookings continue to collect 75% now and leave 25% due at the restaurant.
*/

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

GRANT EXECUTE ON FUNCTION book_movie_show(uuid, uuid[], text, uuid) TO authenticated;
