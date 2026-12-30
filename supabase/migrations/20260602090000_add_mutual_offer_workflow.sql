/*
  # Mutual collaboration offer workflow

  Collaboration requests must be accepted before negotiation begins. Each
  proposal can then be accepted or declined by the other partner. An accepted
  proposal becomes the active customer-facing combo deal.
*/

ALTER TABLE deal_negotiations
  ADD COLUMN IF NOT EXISTS response_status text NOT NULL DEFAULT 'pending'
    CHECK (response_status IN ('pending', 'accepted', 'declined', 'superseded')),
  ADD COLUMN IF NOT EXISTS responded_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_negotiations_pending_response
  ON deal_negotiations(collaboration_request_id, response_status, created_at DESC);

DROP POLICY IF EXISTS "Authenticated users can insert requests" ON collaboration_requests;
DROP POLICY IF EXISTS "Authenticated users can update requests" ON collaboration_requests;
DROP POLICY IF EXISTS "Entity owners can insert collaboration requests" ON collaboration_requests;
DROP POLICY IF EXISTS "Partners can update collaboration requests" ON collaboration_requests;

CREATE POLICY "Entity owners can insert collaboration requests"
  ON collaboration_requests FOR INSERT TO authenticated
  WITH CHECK (
    requester_type <> recipient_type
    AND (
      (requester_type = 'theater' AND EXISTS (
        SELECT 1 FROM theaters
        WHERE theaters.id = requester_id AND theaters.owner_id = auth.uid()
      ))
      OR
      (requester_type = 'restaurant' AND EXISTS (
        SELECT 1 FROM restaurants
        WHERE restaurants.id = requester_id AND restaurants.owner_id = auth.uid()
      ))
    )
  );

CREATE POLICY "Partners can update collaboration requests"
  ON collaboration_requests FOR UPDATE TO authenticated
  USING (
    (requester_type = 'theater' AND EXISTS (
      SELECT 1 FROM theaters
      WHERE theaters.id = requester_id AND theaters.owner_id = auth.uid()
    ))
    OR
    (recipient_type = 'theater' AND EXISTS (
      SELECT 1 FROM theaters
      WHERE theaters.id = recipient_id AND theaters.owner_id = auth.uid()
    ))
    OR
    (requester_type = 'restaurant' AND EXISTS (
      SELECT 1 FROM restaurants
      WHERE restaurants.id = requester_id AND restaurants.owner_id = auth.uid()
    ))
    OR
    (recipient_type = 'restaurant' AND EXISTS (
      SELECT 1 FROM restaurants
      WHERE restaurants.id = recipient_id AND restaurants.owner_id = auth.uid()
    ))
  )
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can view negotiations" ON deal_negotiations;
DROP POLICY IF EXISTS "Authenticated users can add negotiations" ON deal_negotiations;
DROP POLICY IF EXISTS "Partners can view negotiations" ON deal_negotiations;
DROP POLICY IF EXISTS "Partners can add negotiations" ON deal_negotiations;
DROP POLICY IF EXISTS "Partners can update negotiations" ON deal_negotiations;

CREATE POLICY "Partners can view negotiations"
  ON deal_negotiations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM collaboration_requests request
      WHERE request.id = deal_negotiations.collaboration_request_id
      AND (
        (request.requester_type = 'theater' AND EXISTS (
          SELECT 1 FROM theaters
          WHERE theaters.id = request.requester_id AND theaters.owner_id = auth.uid()
        ))
        OR
        (request.recipient_type = 'theater' AND EXISTS (
          SELECT 1 FROM theaters
          WHERE theaters.id = request.recipient_id AND theaters.owner_id = auth.uid()
        ))
        OR
        (request.requester_type = 'restaurant' AND EXISTS (
          SELECT 1 FROM restaurants
          WHERE restaurants.id = request.requester_id AND restaurants.owner_id = auth.uid()
        ))
        OR
        (request.recipient_type = 'restaurant' AND EXISTS (
          SELECT 1 FROM restaurants
          WHERE restaurants.id = request.recipient_id AND restaurants.owner_id = auth.uid()
        ))
      )
    )
  );

CREATE POLICY "Partners can add negotiations"
  ON deal_negotiations FOR INSERT TO authenticated
  WITH CHECK (
    response_status = 'pending'
    AND EXISTS (
      SELECT 1
      FROM collaboration_requests request
      WHERE request.id = deal_negotiations.collaboration_request_id
      AND request.status = 'accepted'
      AND (
        (deal_negotiations.sender_type = 'theater' AND EXISTS (
          SELECT 1 FROM theaters
          WHERE theaters.owner_id = auth.uid()
          AND theaters.id IN (request.requester_id, request.recipient_id)
        ))
        OR
        (deal_negotiations.sender_type = 'restaurant' AND EXISTS (
          SELECT 1 FROM restaurants
          WHERE restaurants.owner_id = auth.uid()
          AND restaurants.id IN (request.requester_id, request.recipient_id)
        ))
      )
    )
  );

CREATE POLICY "Partners can update negotiations"
  ON deal_negotiations FOR UPDATE TO authenticated
  USING (
    response_status = 'pending'
    AND EXISTS (
      SELECT 1
      FROM collaboration_requests request
      WHERE request.id = deal_negotiations.collaboration_request_id
      AND request.status = 'accepted'
      AND (
        (deal_negotiations.sender_type = 'restaurant' AND EXISTS (
          SELECT 1 FROM theaters
          WHERE theaters.owner_id = auth.uid()
          AND theaters.id IN (request.requester_id, request.recipient_id)
        ))
        OR
        (deal_negotiations.sender_type = 'theater' AND EXISTS (
          SELECT 1 FROM restaurants
          WHERE restaurants.owner_id = auth.uid()
          AND restaurants.id IN (request.requester_id, request.recipient_id)
        ))
      )
    )
  )
  WITH CHECK (response_status IN ('accepted', 'declined', 'superseded'));

DROP POLICY IF EXISTS "Theater reps can insert combo deals" ON combo_deals;
DROP POLICY IF EXISTS "Restaurant reps can insert combo deals" ON combo_deals;
DROP POLICY IF EXISTS "Theater reps can manage combo deals for their theaters" ON combo_deals;
DROP POLICY IF EXISTS "Theater reps can manage combo deals" ON combo_deals;
DROP POLICY IF EXISTS "Partners can insert negotiated combo deals" ON combo_deals;

CREATE POLICY "Partners can insert negotiated combo deals"
  ON combo_deals FOR INSERT TO authenticated
  WITH CHECK (
    collaboration_request_id IS NOT NULL
    AND theater_approved = true
    AND restaurant_approved = true
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM collaboration_requests request
      WHERE request.id = combo_deals.collaboration_request_id
      AND request.status = 'accepted'
      AND (
        EXISTS (
          SELECT 1 FROM theaters
          WHERE theaters.id = combo_deals.theater_id AND theaters.owner_id = auth.uid()
        )
        OR
        EXISTS (
          SELECT 1 FROM restaurants
          WHERE restaurants.id = combo_deals.restaurant_id AND restaurants.owner_id = auth.uid()
        )
      )
    )
  );

CREATE OR REPLACE FUNCTION accept_deal_negotiation(offer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_offer deal_negotiations%ROWTYPE;
  selected_request collaboration_requests%ROWTYPE;
  selected_theater_id uuid;
  selected_restaurant_id uuid;
  deal_id uuid;
BEGIN
  SELECT * INTO selected_offer
  FROM deal_negotiations
  WHERE id = offer_id
  FOR UPDATE;

  IF selected_offer.id IS NULL OR selected_offer.response_status <> 'pending' THEN
    RAISE EXCEPTION 'This offer is no longer waiting for a response.';
  END IF;

  SELECT * INTO selected_request
  FROM collaboration_requests
  WHERE id = selected_offer.collaboration_request_id
  AND status = 'accepted';

  IF selected_request.id IS NULL THEN
    RAISE EXCEPTION 'The collaboration request must be accepted before negotiating.';
  END IF;

  selected_theater_id := CASE
    WHEN selected_request.requester_type = 'theater' THEN selected_request.requester_id
    ELSE selected_request.recipient_id
  END;
  selected_restaurant_id := CASE
    WHEN selected_request.requester_type = 'restaurant' THEN selected_request.requester_id
    ELSE selected_request.recipient_id
  END;

  IF selected_offer.sender_type = 'theater' THEN
    IF NOT EXISTS (
      SELECT 1 FROM restaurants
      WHERE id = selected_restaurant_id AND owner_id = auth.uid()
    ) THEN
      RAISE EXCEPTION 'Only the restaurant partner can accept this theater offer.';
    END IF;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM theaters
      WHERE id = selected_theater_id AND owner_id = auth.uid()
    ) THEN
      RAISE EXCEPTION 'Only the theater partner can accept this restaurant offer.';
    END IF;
  END IF;

  UPDATE deal_negotiations
  SET response_status = 'accepted', responded_at = now()
  WHERE id = selected_offer.id;

  SELECT id INTO deal_id
  FROM combo_deals
  WHERE collaboration_request_id = selected_request.id
  LIMIT 1;

  IF deal_id IS NULL THEN
    INSERT INTO combo_deals (
      theater_id, restaurant_id, title, description, discount_percentage,
      commission_split, offer_type, max_party_size, min_ticket_count,
      terms_conditions, collaboration_request_id, theater_approved,
      restaurant_approved, is_active, valid_from, valid_until
    ) VALUES (
      selected_theater_id,
      selected_restaurant_id,
      'Movie & Dining Combo',
      'Exclusive theater and restaurant partner offer.',
      selected_offer.proposed_discount_percentage,
      selected_offer.proposed_commission_split,
      selected_offer.offer_type,
      selected_offer.max_party_size,
      selected_offer.min_ticket_count,
      selected_offer.terms,
      selected_request.id,
      true,
      true,
      true,
      CURRENT_DATE,
      CURRENT_DATE + 90
    )
    RETURNING id INTO deal_id;
  ELSE
    UPDATE combo_deals
    SET discount_percentage = selected_offer.proposed_discount_percentage,
        commission_split = selected_offer.proposed_commission_split,
        offer_type = selected_offer.offer_type,
        max_party_size = selected_offer.max_party_size,
        min_ticket_count = selected_offer.min_ticket_count,
        terms_conditions = selected_offer.terms,
        theater_approved = true,
        restaurant_approved = true,
        is_active = true,
        valid_from = CURRENT_DATE,
        valid_until = CURRENT_DATE + 90
    WHERE id = deal_id;
  END IF;

  RETURN deal_id;
END;
$$;

GRANT EXECUTE ON FUNCTION accept_deal_negotiation(uuid) TO authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'collaboration_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE collaboration_requests;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'deal_negotiations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE deal_negotiations;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'combo_deals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE combo_deals;
  END IF;
END $$;
