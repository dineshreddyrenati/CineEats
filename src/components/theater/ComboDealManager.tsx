import { useEffect, useState } from 'react';
import { Building2, Gift } from 'lucide-react';
import { ComboDeal, supabase, Theater } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export default function ComboDealManager() {
  const { user } = useAuth();
  const [theater, setTheater] = useState<Theater | null>(null);
  const [combos, setCombos] = useState<ComboDeal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    supabase.from('theaters').select('*').eq('owner_id', user.id).maybeSingle().then(async ({ data }) => {
      setTheater(data);
      if (data) {
        const { data: comboData } = await supabase
          .from('combo_deals')
          .select('*, restaurant:restaurants(*)')
          .eq('theater_id', data.id)
          .order('created_at', { ascending: false });
        setCombos(comboData || []);
      }
      setLoading(false);
    });
  }, [user]);

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1">Combo Deals</h1>
      <p className="text-gray-400 mb-6">Approved offers created from accepted partnership negotiations</p>

      {!theater && !loading && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
          <p className="text-amber-300 text-sm">Please set up your theater before negotiating combo offers.</p>
        </div>
      )}

      {theater && combos.length === 0 && !loading && (
        <div className="text-center py-16 text-gray-500">
          <Gift size={40} className="mx-auto mb-3 text-gray-700" />
          <p>No negotiated combo offers yet</p>
          <p className="text-sm text-gray-600 mt-1">Accept a restaurant partnership and agree on an offer in the Collaboration Center.</p>
        </div>
      )}

      <div className="space-y-3">
        {combos.map(combo => {
          const isLive = combo.is_active && combo.theater_approved && combo.restaurant_approved && new Date(combo.valid_until) >= new Date();
          return (
            <div key={combo.id} className="bg-gray-900 rounded-xl p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-white font-semibold">{combo.title}</h2>
                  <p className="text-gray-400 text-sm mt-1">{combo.description}</p>
                  <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-3">
                    <span className="text-amber-400 font-medium">{combo.discount_percentage}% off</span>
                    <span>Min {combo.min_ticket_count} tickets</span>
                    <span className="flex items-center gap-1"><Building2 size={11} /> {combo.restaurant?.name || 'Restaurant partner'}</span>
                    <span>Sharing: Theater {combo.commission_split.theater}% / Restaurant {combo.commission_split.restaurant}%</span>
                  </div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${isLive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-700 text-gray-400'}`}>
                  {isLive ? 'Live' : 'Inactive'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
