import { useState } from 'react';
import { AlertCircle, CheckCircle, QrCode, Search, Ticket, XCircle } from 'lucide-react';
import { supabase, Booking } from '../../lib/supabase';

type ComboBooking = Booking & {
  show?: {
    show_date: string;
    show_time: string;
    movie?: { title: string };
    theater?: { name: string };
  };
  combo_deal?: {
    title: string;
    discount_percentage: number;
    restaurant?: { name: string };
  };
};

export default function ComboVerification() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<{ booking: ComboBooking | null; valid: boolean; message: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const verify = async () => {
    if (!input.trim()) return;
    setSearching(true);
    setResult(null);

    const { data, error } = await supabase
      .from('bookings')
      .select('*, show:shows(*, movie:movies(*), theater:theaters(*)), combo_deal:combo_deals(*, restaurant:restaurants(*))')
      .not('combo_deal_id', 'is', null)
      .or(`booking_reference.eq.${input.trim().toUpperCase()},qr_code.ilike.%${input.trim()}%`)
      .maybeSingle();

    if (error || !data) {
      setResult({ booking: null, valid: false, message: 'Combo booking not found for your restaurant.' });
      setSearching(false);
      return;
    }

    if (data.booking_status === 'cancelled') {
      setResult({ booking: data as ComboBooking, valid: false, message: 'This booking has been cancelled.' });
      setSearching(false);
      return;
    }

    if (data.restaurant_verified_at) {
      setResult({ booking: data as ComboBooking, valid: false, message: 'This combo was already verified by the restaurant.' });
      setSearching(false);
      return;
    }

    setResult({ booking: data as ComboBooking, valid: true, message: 'Valid combo booking. Apply the accepted dining offer.' });
    setSearching(false);
  };

  const markVerified = async () => {
    if (!result?.booking) return;
    setVerifying(true);
    const { data, error } = await supabase.rpc('verify_restaurant_combo', { target_booking_id: result.booking.id });
    setResult(prev => prev ? {
      ...prev,
      valid: false,
      booking: prev.booking ? { ...prev.booking, restaurant_verified_at: new Date().toISOString() } : null,
      message: error ? error.message : (data || 'Restaurant combo verified.'),
    } : null);
    setVerifying(false);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Combo Verification</h1>
        <p className="text-gray-400">Verify dining combo bookings before releasing partner payout</p>
      </div>

      <div className="bg-gray-900 rounded-xl p-6 mb-5">
        <div className="flex items-center justify-center mb-6">
          <div className="w-20 h-20 bg-emerald-500/20 rounded-2xl flex items-center justify-center">
            <QrCode size={40} className="text-emerald-400" />
          </div>
        </div>

        <label className="block text-sm font-medium text-gray-400 mb-2">Booking Reference or QR Code</label>
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && verify()}
            placeholder="e.g., AB1234CD"
            className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 text-sm uppercase tracking-widest"
          />
          <button
            onClick={verify}
            disabled={searching || !input.trim()}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 text-white font-bold px-5 py-3 rounded-xl transition-all flex items-center gap-2 text-sm"
          >
            {searching ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <><Search size={16} /> Verify</>
            )}
          </button>
        </div>
      </div>

      {result && (
        <div className={`rounded-xl overflow-hidden border ${
          result.valid
            ? 'border-emerald-500/30 bg-emerald-500/10'
            : 'border-red-500/30 bg-red-500/10'
        }`}>
          <div className="p-4 flex items-center gap-3">
            {result.valid
              ? <CheckCircle size={24} className="text-emerald-400 flex-shrink-0" />
              : <XCircle size={24} className="text-red-400 flex-shrink-0" />
            }
            <p className={`font-semibold ${result.valid ? 'text-emerald-300' : 'text-red-300'}`}>
              {result.message}
            </p>
          </div>

          {result.booking && (
            <div className="px-4 pb-4 grid grid-cols-2 gap-3 text-sm border-t border-gray-700 pt-4">
              <div>
                <p className="text-gray-500 text-xs">Combo</p>
                <p className="text-white">{result.booking.combo_deal?.title}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Reference</p>
                <p className="text-white font-mono">{result.booking.booking_reference}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Movie</p>
                <p className="text-white">{result.booking.show?.movie?.title}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Theater</p>
                <p className="text-white">{result.booking.show?.theater?.name}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Show Time</p>
                <p className="text-white">
                  {result.booking.show?.show_date
                    ? new Date(result.booking.show.show_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                    : '-'} at {result.booking.show?.show_time?.slice(0, 5)}
                </p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Offer</p>
                <p className="text-emerald-400 font-semibold">{result.booking.combo_deal?.discount_percentage}% off</p>
              </div>
            </div>
          )}

          {result.valid && (
            <div className="px-4 pb-4">
              <button
                onClick={markVerified}
                disabled={verifying}
                className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 text-white font-bold py-2.5 rounded-xl text-sm transition-all flex items-center justify-center gap-2"
              >
                {verifying ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Ticket size={16} /> Mark Restaurant Side Verified</>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 bg-gray-900 rounded-xl p-4 flex items-start gap-3">
        <AlertCircle size={16} className="text-emerald-400 mt-0.5 flex-shrink-0" />
        <p className="text-gray-400 text-sm">
          Verify only after honoring the accepted combo offer. App payout is split according to the accepted deal after theater and restaurant verification are both done.
        </p>
      </div>
    </div>
  );
}
