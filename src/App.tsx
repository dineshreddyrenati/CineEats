import { AuthProvider, useAuth } from './context/AuthContext';
import AuthPage from './components/AuthPage';
import UserDashboard from './components/user/UserDashboard';
import TheaterDashboard from './components/theater/TheaterDashboard';
import RestaurantDashboard from './components/restaurant/RestaurantDashboard';
import { isSupabaseConfigured } from './lib/supabase';

function ConfigurationRequired() {
  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-6">
      <div className="max-w-xl rounded-2xl border border-amber-500/30 bg-gray-900 p-8 shadow-2xl">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">
          CineEats setup
        </p>
        <h1 className="mt-3 text-3xl font-bold text-white">Connect your Supabase project</h1>
        <p className="mt-4 text-gray-300">
          Add your Supabase URL and anonymous key to a local <code className="text-amber-400">.env</code> file,
          then restart the development server.
        </p>
        <pre className="mt-6 overflow-x-auto rounded-lg bg-gray-950 p-4 text-sm text-gray-200">
          VITE_SUPABASE_URL=https://your-project.supabase.co{'\n'}
          VITE_SUPABASE_ANON_KEY=your-anon-key
        </pre>
      </div>
    </div>
  );
}

function AppRouter() {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400 text-sm">Loading CineEats...</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthPage />;
  }

  switch (profile.role) {
    case 'theater_rep':
      return <TheaterDashboard />;
    case 'restaurant_rep':
      return <RestaurantDashboard />;
    default:
      return <UserDashboard />;
  }
}

export default function App() {
  if (!isSupabaseConfigured) {
    return <ConfigurationRequired />;
  }

  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
