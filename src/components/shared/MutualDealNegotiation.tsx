import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Building2, Calendar, CheckCircle, Lock, MessageSquare, Send, UtensilsCrossed } from 'lucide-react';
import { CollaborationRequest, ComboDeal, DealNegotiation, supabase } from '../../lib/supabase';

type PartnerType = 'theater' | 'restaurant';
type OfferType = DealNegotiation['offer_type'];

interface Props {
  request: CollaborationRequest;
  actorType: PartnerType;
  onBack: () => void;
}

export default function MutualDealNegotiation({ request, actorType, onBack }: Props) {
  const [negotiations, setNegotiations] = useState<DealNegotiation[]>([]);
  const [comboDeal, setComboDeal] = useState<ComboDeal | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    proposed_discount_percentage: 15,
    proposed_commission_split: { theater: 70, restaurant: 30 },
    offer_type: 'per_person' as OfferType,
    min_ticket_count: 2,
    max_party_size: 4,
    terms: '',
  });

  const theaterName = request.requester_theater?.name || request.recipient_theater?.name || 'Theater partner';
  const restaurantName = request.requester_restaurant?.name || request.recipient_restaurant?.name || 'Restaurant partner';

  const loadData = useCallback(async () => {
    const [negotiationResult, dealResult] = await Promise.all([
      supabase.from('deal_negotiations').select('*').eq('collaboration_request_id', request.id).order('created_at'),
      supabase.from('combo_deals').select('*').eq('collaboration_request_id', request.id).maybeSingle(),
    ]);

    if (negotiationResult.error || dealResult.error) {
      setError(negotiationResult.error?.message || dealResult.error?.message || 'Failed to load negotiation');
      return;
    }

    const loadedNegotiations = (negotiationResult.data || []) as DealNegotiation[];
    setNegotiations(loadedNegotiations);
    setComboDeal((dealResult.data as ComboDeal) || null);

    const latest = loadedNegotiations[loadedNegotiations.length - 1];
    if (latest) {
      setForm({
        proposed_discount_percentage: latest.proposed_discount_percentage,
        proposed_commission_split: latest.proposed_commission_split,
        offer_type: latest.offer_type,
        min_ticket_count: latest.min_ticket_count,
        max_party_size: latest.max_party_size,
        terms: latest.terms || '',
      });
    }
  }, [request.id]);

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel(`deal-negotiations-${request.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deal_negotiations', filter: `collaboration_request_id=eq.${request.id}` }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'combo_deals', filter: `collaboration_request_id=eq.${request.id}` }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData, request.id]);

  const pendingOffer = [...negotiations].reverse().find(negotiation => negotiation.response_status === 'pending');
  const hasPendingOwnOffer = pendingOffer?.sender_type === actorType;
  const hasPendingPartnerOffer = Boolean(pendingOffer && pendingOffer.sender_type !== actorType);
  const isLive = Boolean(comboDeal?.is_active && comboDeal.theater_approved && comboDeal.restaurant_approved);
  const validUntilDate = comboDeal?.valid_until ? new Date(comboDeal.valid_until) : null;
  const isDealWithinValidity = Boolean(isLive && validUntilDate && validUntilDate.getTime() >= Date.now());
  const canEditOffer = !isDealWithinValidity;
  const validityLabel = validUntilDate
    ? validUntilDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : null;

  const updateOfferResponse = async (offerId: string, responseStatus: 'accepted' | 'declined' | 'superseded') => {
    const { error: updateError } = await supabase
      .from('deal_negotiations')
      .update({ response_status: responseStatus, responded_at: new Date().toISOString() })
      .eq('id', offerId)
      .eq('response_status', 'pending');

    if (updateError) throw updateError;
  };

  const acceptOffer = async () => {
    if (!pendingOffer || !hasPendingPartnerOffer) return;
    setSaving(true);
    setError(null);
    try {
      const { error: acceptError } = await supabase.rpc('accept_deal_negotiation', { offer_id: pendingOffer.id });
      if (acceptError) throw acceptError;
      await loadData();
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : 'Failed to accept offer');
    } finally {
      setSaving(false);
    }
  };

  const declineOffer = async () => {
    if (!pendingOffer || !hasPendingPartnerOffer) return;
    setSaving(true);
    setError(null);
    try {
      await updateOfferResponse(pendingOffer.id, 'declined');
      await loadData();
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : 'Failed to decline offer');
    } finally {
      setSaving(false);
    }
  };

  const sendProposal = async () => {
    if (hasPendingOwnOffer || !canEditOffer) return;
    setSaving(true);
    setError(null);
    try {
      if (pendingOffer && hasPendingPartnerOffer) {
        await updateOfferResponse(pendingOffer.id, 'superseded');
      }

      const { error: insertError } = await supabase.from('deal_negotiations').insert({
        collaboration_request_id: request.id,
        sender_type: actorType,
        ...form,
        response_status: 'pending',
      });
      if (insertError) throw insertError;
      await loadData();
    } catch (proposalError) {
      setError(proposalError instanceof Error ? proposalError.message : 'Failed to send offer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white mb-5 text-sm">
        <ArrowLeft size={16} /> Back to Collaboration Center
      </button>

      <h1 className="text-2xl font-bold text-white mb-1">Negotiate Combo Offer</h1>
      <p className="text-gray-400 mb-5">Send a sharing plan. The other partner can accept, deny, or counter it.</p>

      <div className="bg-gray-900 rounded-xl p-4 mb-5 flex items-center gap-3">
        <Building2 size={20} className="text-blue-400" />
        <span className="text-white font-semibold">{theaterName}</span>
        <span className="text-gray-600">+</span>
        <UtensilsCrossed size={20} className="text-emerald-400" />
        <span className="text-white font-semibold">{restaurantName}</span>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl p-4 mb-5 text-sm">{error}</div>}

      {isLive && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 mb-5 flex items-center gap-3">
          <CheckCircle className="text-emerald-400" size={22} />
          <div>
            <p className="text-emerald-300 font-bold">Combo offer is live</p>
            <p className="text-emerald-200/70 text-sm">
              Customers can now see the theater and restaurant offer.
              {validityLabel ? ` Valid until ${validityLabel}.` : ''}
            </p>
          </div>
        </div>
      )}

      {isDealWithinValidity && (
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 mb-5 flex items-start gap-3">
          <Lock className="text-blue-300 mt-0.5" size={20} />
          <div>
            <p className="text-blue-200 font-bold">Negotiation details are locked for the active deal</p>
            <p className="text-blue-100/70 text-sm">
              You can review the current negotiation below, but changes can be sent only after the deal valid date is completed
              {validityLabel ? ` on ${validityLabel}.` : '.'}
            </p>
          </div>
        </div>
      )}

      {hasPendingPartnerOffer && pendingOffer && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 mb-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle size={18} className="text-amber-400" />
            <p className="text-amber-300 font-semibold">New offer waiting for your decision</p>
          </div>
          <p className="text-gray-300 text-sm mb-4">
            {pendingOffer.proposed_discount_percentage}% customer discount with a {pendingOffer.proposed_commission_split.theater}% theater /
            {' '}{pendingOffer.proposed_commission_split.restaurant}% restaurant sharing plan.
          </p>
          <div className="flex gap-2">
            <button onClick={acceptOffer} disabled={saving} className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 text-white px-4 py-2 rounded-lg text-sm font-semibold">
              Accept Offer
            </button>
            <button onClick={declineOffer} disabled={saving} className="bg-red-500/20 hover:bg-red-500/30 text-red-300 px-4 py-2 rounded-lg text-sm font-semibold">
              Deny Offer
            </button>
          </div>
        </div>
      )}

      <div className="mb-5">
        <h2 className="text-white font-semibold mb-3">Offer History</h2>
        {negotiations.length === 0 ? (
          <div className="text-center py-8 text-gray-500 bg-gray-900 rounded-xl">
            <MessageSquare size={24} className="mx-auto mb-2 text-gray-700" />
            <p>No offers yet. Send the first plan below.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {negotiations.map(offer => (
              <div key={offer.id} className="bg-gray-900 rounded-xl p-4">
                <div className="flex justify-between gap-3 mb-2">
                  <p className="text-white text-sm font-semibold">{offer.sender_type === actorType ? 'Your offer' : `${offer.sender_type === 'theater' ? 'Theater' : 'Restaurant'} offer`}</p>
                  <span className={`text-xs font-semibold capitalize ${offer.response_status === 'accepted' ? 'text-emerald-400' : offer.response_status === 'pending' ? 'text-amber-400' : 'text-gray-500'}`}>
                    {offer.response_status}
                  </span>
                </div>
                <p className="text-gray-300 text-sm">{offer.proposed_discount_percentage}% discount | Sharing: Theater {offer.proposed_commission_split.theater}% / Restaurant {offer.proposed_commission_split.restaurant}%</p>
                {offer.terms && <p className="text-gray-500 text-xs mt-2">{offer.terms}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-white font-semibold mb-1">
              {isDealWithinValidity
                ? 'Negotiation Terms'
                : hasPendingPartnerOffer
                  ? 'Send Counteroffer'
                  : isLive
                    ? 'Send Revised Offer'
                    : 'Send Offer'}
            </h2>
            <p className="text-gray-500 text-sm">
              {isDealWithinValidity
                ? 'Current deal values are visible for review. Editing unlocks after the valid date ends.'
                : hasPendingOwnOffer
                  ? 'Waiting for the other partner to respond to your current offer.'
                  : isLive
                    ? 'The valid date has ended. You can now propose changes for the next deal.'
                    : 'Adjust the discount and sharing plan before sending.'}
            </p>
          </div>
          {isLive && validityLabel && (
            <div className="shrink-0 rounded-xl bg-white/5 px-3 py-2 text-right">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-300">
                <Calendar size={13} />
                Valid until
              </div>
              <p className="mt-1 text-sm font-bold text-white">{validityLabel}</p>
            </div>
          )}
        </div>

        <fieldset disabled={!canEditOffer || saving || hasPendingOwnOffer} className={!canEditOffer ? 'opacity-70' : ''}>
          <label className="block text-sm text-gray-400 mb-1">Customer Discount: <span className="text-white font-bold">{form.proposed_discount_percentage}%</span></label>
          <input type="range" min="5" max="40" step="5" value={form.proposed_discount_percentage} onChange={event => setForm(current => ({ ...current, proposed_discount_percentage: Number(event.target.value) }))} className="w-full mb-4 accent-amber-500 disabled:cursor-not-allowed" />

          <label className="block text-sm text-gray-400 mb-1">Sharing Plan: Theater <span className="text-blue-400 font-bold">{form.proposed_commission_split.theater}%</span> / Restaurant <span className="text-emerald-400 font-bold">{form.proposed_commission_split.restaurant}%</span></label>
          <input type="range" min="0" max="100" step="5" value={form.proposed_commission_split.theater} onChange={event => setForm(current => ({ ...current, proposed_commission_split: { theater: Number(event.target.value), restaurant: 100 - Number(event.target.value) } }))} className="w-full mb-4 accent-blue-500 disabled:cursor-not-allowed" />

          <div className="grid grid-cols-2 gap-3 mb-4">
            <select value={form.min_ticket_count} onChange={event => setForm(current => ({ ...current, min_ticket_count: Number(event.target.value) }))} className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm disabled:cursor-not-allowed">
              {[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count}+ tickets</option>)}
            </select>
            <select value={form.offer_type} onChange={event => setForm(current => ({ ...current, offer_type: event.target.value as OfferType }))} className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm disabled:cursor-not-allowed">
              <option value="per_person">Per person</option>
              <option value="per_family">Per family</option>
              <option value="flat">Flat discount</option>
            </select>
          </div>

          <textarea value={form.terms} onChange={event => setForm(current => ({ ...current, terms: event.target.value }))} placeholder="Additional terms" rows={2} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm resize-none mb-4 disabled:cursor-not-allowed" />
        </fieldset>

        <button onClick={sendProposal} disabled={saving || hasPendingOwnOffer || !canEditOffer} className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl flex justify-center items-center gap-2">
          {saving
            ? 'Saving...'
            : isDealWithinValidity
              ? `Locked until ${validityLabel || 'deal valid date'}`
              : <><Send size={16} /> {hasPendingPartnerOffer ? 'Send Counteroffer' : isLive ? 'Send Revised Offer' : 'Send Offer'}</>}
        </button>
      </div>
    </div>
  );
}
