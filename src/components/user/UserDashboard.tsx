import { useState } from 'react';
import { Film, UtensilsCrossed, Calendar, ShoppingBag, Home, LogOut, Menu, Bell, User, Gift, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import MovieBrowse from './MovieBrowse';
import MyBookings from './MyBookings';
import RestaurantSearch from './RestaurantSearch';
import MyOrders from './MyOrders';
import UserHome from './UserHome';
import ComboOffers from './ComboOffers';
import { ComboDeal } from '../../lib/supabase';

type Tab = 'home' | 'movies' | 'restaurants' | 'combos' | 'bookings' | 'orders';

export default function UserDashboard() {
  const { profile, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [comboToBook, setComboToBook] = useState<ComboDeal | null>(null);

  const navItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home size={20} /> },
    { id: 'restaurants', label: 'Pre-Order Food', icon: <UtensilsCrossed size={20} /> },
    { id: 'orders', label: 'My Orders', icon: <ShoppingBag size={20} /> },
    { id: 'combos', label: 'Food Combos', icon: <Gift size={20} /> },
    { id: 'movies', label: 'Movie Booking', icon: <Film size={20} /> },
    { id: 'bookings', label: 'My Tickets', icon: <Calendar size={20} /> },
  ];

  const renderContent = () => {
    const navigate = (nextTab: Tab) => {
      setComboToBook(null);
      setTab(nextTab);
    };

    switch (tab) {
      case 'home': return <UserHome onNavigate={navigate} />;
      case 'movies': return <MovieBrowse initialCombo={comboToBook} />;
      case 'restaurants': return <RestaurantSearch />;
      case 'combos': return <ComboOffers onBack={() => setTab('home')} onBookCombo={(combo) => { setComboToBook(combo); setTab('movies'); }} />;
      case 'bookings': return <MyBookings />;
      case 'orders': return <MyOrders />;
    }
  };

  return (
    <div className="min-h-screen bg-[#07080d] flex text-white">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#0d0f16]/95 backdrop-blur-xl border-r border-white/10 transform transition-transform lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:flex lg:flex-col shadow-2xl shadow-black/40`}>
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-300 via-teal-400 to-amber-300 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <UtensilsCrossed size={19} className="text-gray-950" />
            </div>
            <div>
              <span className="text-xl font-black text-white leading-none">CineEats</span>
              <p className="text-[11px] uppercase text-emerald-300/80">Food pre-order first</p>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-white/10">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 bg-emerald-400/15 rounded-2xl flex items-center justify-center ring-1 ring-emerald-300/20">
                <User size={18} className="text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-white font-semibold text-sm truncate">{profile?.full_name || 'User'}</p>
                <p className="text-gray-400 text-xs truncate">{profile?.email}</p>
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {navItems.map(item => (
            <button
              key={item.id}
              onClick={() => { setComboToBook(null); setTab(item.id); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all ${
                tab === item.id
                  ? 'bg-white text-gray-950 shadow-lg shadow-amber-500/10'
                  : 'text-gray-400 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="px-4 pb-4">
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <Sparkles size={16} />
              Pre-order ready
            </div>
            <p className="mt-1 text-xs text-emerald-100/70">Reserve meals early and pick them up right on time.</p>
          </div>
        </div>

        <div className="p-4 border-t border-white/10">
          <button
            onClick={signOut}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-gray-400 hover:bg-red-500/10 hover:text-red-300 transition-all"
          >
            <LogOut size={20} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 bg-[#0d0f16]/85 backdrop-blur-xl border-b border-white/10 px-4 py-3 flex items-center justify-between lg:hidden">
          <button onClick={() => setMobileMenuOpen(true)} className="text-gray-400 hover:text-white">
            <Menu size={24} />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-emerald-300 via-teal-400 to-amber-300 rounded-xl flex items-center justify-center">
              <UtensilsCrossed size={14} className="text-gray-950" />
            </div>
            <span className="text-white font-bold">CineEats</span>
          </div>
          <button className="text-gray-400 hover:text-white">
            <Bell size={20} />
          </button>
        </header>

        <main className="flex-1 overflow-auto bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.18),transparent_30%),radial-gradient(circle_at_top_right,rgba(245,158,11,0.12),transparent_28%),#07080d]">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}
