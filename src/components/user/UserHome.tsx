import {
  Film,
  UtensilsCrossed,
  Gift,
  ArrowRight,
  Star,
  Clock,
  MapPin,
  Zap,
  Ticket,
  ChefHat,
  Search,
  CalendarCheck,
  Percent,
  Sparkles,
  ShoppingBag,
  Timer,
  BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type Tab = 'home' | 'movies' | 'restaurants' | 'combos' | 'bookings' | 'orders';

interface Props {
  onNavigate: (tab: Tab) => void;
}

const orderSteps = [
  {
    title: 'Choose a restaurant',
    detail: 'Browse curated partners near your theater or location.',
    icon: <Search size={18} />,
  },
  {
    title: 'Pre-order your meal',
    detail: 'Select pickup, table reservation, or showtime-ready food.',
    icon: <ShoppingBag size={18} />,
  },
  {
    title: 'Arrive on time',
    detail: 'Track order progress and collect without waiting.',
    icon: <BadgeCheck size={18} />,
  },
];

const featuredFood = [
  {
    title: 'Showtime Pickup',
    subtitle: 'Meals prepared around your movie schedule',
    image: 'https://images.pexels.com/photos/4958790/pexels-photo-4958790.jpeg?auto=compress&cs=tinysrgb&w=900',
    tab: 'restaurants' as Tab,
  },
  {
    title: 'Table Reservations',
    subtitle: 'Reserve seats at partner restaurants before the rush',
    image: 'https://images.pexels.com/photos/5779787/pexels-photo-5779787.jpeg?auto=compress&cs=tinysrgb&w=900',
    tab: 'restaurants' as Tab,
  },
  {
    title: 'Meal + Movie Combos',
    subtitle: 'Food-led bundles with ticket add-ons',
    image: 'https://images.pexels.com/photos/3184192/pexels-photo-3184192.jpeg?auto=compress&cs=tinysrgb&w=900',
    tab: 'combos' as Tab,
  },
];

const quickActions = [
  {
    label: 'Pre-Order Food',
    hint: 'Pickup or reserve tables',
    tab: 'restaurants' as Tab,
    icon: <UtensilsCrossed size={21} />,
    className: 'from-emerald-300 to-teal-500 text-gray-950',
    featured: true,
  },
  {
    label: 'Track Orders',
    hint: 'Live food status',
    tab: 'orders' as Tab,
    icon: <Timer size={21} />,
    className: 'from-lime-300 to-emerald-500 text-gray-950',
  },
  {
    label: 'Food Combos',
    hint: 'Save on meals',
    tab: 'combos' as Tab,
    icon: <Percent size={21} />,
    className: 'from-rose-400 to-pink-500 text-white',
  },
  {
    label: 'Book Movie',
    hint: 'Add tickets later',
    tab: 'movies' as Tab,
    icon: <Film size={21} />,
    className: 'from-amber-300 to-orange-500 text-gray-950',
  },
];

export default function UserHome({ onNavigate }: Props) {
  const { profile } = useAuth();
  const firstName = profile?.full_name?.split(' ')[0] || 'Food Lover';

  return (
    <div className="min-h-screen">
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="https://images.pexels.com/photos/4958790/pexels-photo-4958790.jpeg?auto=compress&cs=tinysrgb&w=1800"
            alt="Restaurant table with food"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07080d] via-[#07080d]/90 to-[#07080d]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07080d] via-transparent to-[#07080d]/35" />
        </div>

        <div className="relative px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
          <div className="max-w-6xl">
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-200">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1.5 text-emerald-200">
                <Sparkles size={15} />
                Pre-order meals first
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5">
                <MapPin size={15} className="text-amber-300" />
                Nearby restaurants and theaters
              </span>
            </div>

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
              <div>
                <p className="text-sm font-semibold uppercase text-emerald-300">Welcome back, {firstName}</p>
                <h1 className="mt-3 max-w-3xl text-4xl font-black leading-tight text-white sm:text-5xl lg:text-6xl">
                  Pre-order food before the movie rush.
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-7 text-gray-300 sm:text-lg">
                  Discover restaurants, reserve tables, schedule pickup, and keep your movie booking as the easy add-on.
                </p>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <button
                    onClick={() => onNavigate('restaurants')}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-3.5 font-black text-gray-950 shadow-xl shadow-emerald-500/20 transition hover:bg-emerald-300"
                  >
                    Pre-Order Now <ArrowRight size={18} />
                  </button>
                  <button
                    onClick={() => onNavigate('orders')}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-6 py-3.5 font-bold text-white backdrop-blur transition hover:bg-white/15"
                  >
                    Track My Orders <ShoppingBag size={18} />
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-emerald-300/20 bg-[#10131c]/85 p-4 shadow-2xl shadow-black/30 backdrop-blur">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <p className="text-sm font-bold text-white">Food Order Flow</p>
                    <p className="text-xs text-gray-400">From craving to pickup</p>
                  </div>
                  <ChefHat size={23} className="text-emerald-300" />
                </div>
                <div className="mt-4 space-y-3">
                  {orderSteps.map((step, index) => (
                    <div key={step.title} className="flex items-start gap-3 rounded-2xl bg-white/[0.05] p-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-300/15 text-emerald-300">
                        {step.icon}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{index + 1}. {step.title}</p>
                        <p className="mt-0.5 text-xs leading-5 text-gray-400">{step.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 pb-8 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="-mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickActions.map(action => (
              <button
                key={action.label}
                onClick={() => onNavigate(action.tab)}
                className={`group rounded-2xl border p-4 text-left shadow-xl shadow-black/15 transition hover:-translate-y-0.5 ${
                  action.featured
                    ? 'border-emerald-300/30 bg-emerald-300/10 hover:bg-emerald-300/15'
                    : 'border-white/10 bg-[#11141d] hover:border-white/20 hover:bg-[#151925]'
                }`}
              >
                <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${action.className}`}>
                  {action.icon}
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="font-bold text-white">{action.label}</p>
                    <p className="mt-1 text-sm text-gray-400">{action.hint}</p>
                  </div>
                  <ArrowRight size={17} className="text-gray-500 transition group-hover:text-white" />
                </div>
              </button>
            ))}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.9fr)]">
            <div>
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-emerald-300">Food-first planning</p>
                  <h2 className="text-2xl font-black text-white">Pre-order options users notice first</h2>
                </div>
                <button
                  onClick={() => onNavigate('restaurants')}
                  className="hidden rounded-xl border border-white/10 px-4 py-2 text-sm font-bold text-gray-200 transition hover:bg-white/10 sm:inline-flex"
                >
                  Browse food
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {featuredFood.map(item => (
                  <button
                    key={item.title}
                    onClick={() => onNavigate(item.tab)}
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-[#11141d] text-left transition hover:-translate-y-0.5 hover:border-emerald-300/30"
                  >
                    <div className="relative h-40 overflow-hidden">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#11141d] via-transparent to-transparent" />
                      <div className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-black/45 text-emerald-300 backdrop-blur">
                        <UtensilsCrossed size={18} />
                      </div>
                    </div>
                    <div className="p-4">
                      <p className="font-bold text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-5 text-gray-400">{item.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-emerald-500/20 via-[#11141d] to-amber-500/15 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400 text-gray-950">
                  <Clock size={22} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-200">Order status</p>
                  <h2 className="text-xl font-black text-white">Food stays front and center</h2>
                </div>
              </div>
              <p className="mt-4 text-sm leading-6 text-gray-300">
                Make it obvious that users can track preparation, pickup windows, table reservations, and restaurant updates.
              </p>
              <div className="mt-5 space-y-3">
                {[
                  { label: 'Preparing', value: 'Kitchen accepted' },
                  { label: 'Pickup ETA', value: 'Synced to timing' },
                  { label: 'Reserved', value: 'Table confirmed' },
                ].map(status => (
                  <div key={status.label} className="flex items-center justify-between rounded-2xl bg-white/[0.06] p-3">
                    <span className="text-sm font-bold text-white">{status.label}</span>
                    <span className="text-xs text-emerald-200">{status.value}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => onNavigate('orders')}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 font-black text-gray-950 transition hover:bg-emerald-100"
              >
                View My Orders <ArrowRight size={18} />
              </button>
            </div>
          </div>

          <div className="mt-8 rounded-3xl border border-white/10 bg-[#11141d] p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: <ChefHat size={18} className="text-emerald-300" />, text: 'Restaurant First', detail: 'Food discovery is primary' },
                { icon: <Clock size={18} className="text-lime-300" />, text: 'Timed Pickup', detail: 'Meals ready when needed' },
                { icon: <Star size={18} className="text-amber-300" />, text: 'Trusted Partners', detail: 'Curated nearby places' },
                { icon: <Ticket size={18} className="text-rose-300" />, text: 'Movie Add-On', detail: 'Tickets stay one tap away' },
              ].map(item => (
                <div key={item.text} className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.06]">
                    {item.icon}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{item.text}</p>
                    <p className="text-xs text-gray-400">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 rounded-3xl border border-amber-300/15 bg-amber-300/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-amber-200">Need tickets too?</p>
              <p className="mt-1 text-sm text-gray-300">Movie booking is still available, but the dashboard keeps food pre-ordering first.</p>
            </div>
            <button
              onClick={() => onNavigate('movies')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-200/20 px-5 py-3 text-sm font-black text-white transition hover:bg-amber-200/10"
            >
              Book Movie <Film size={17} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
