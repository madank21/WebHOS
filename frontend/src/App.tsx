import React from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Login } from './pages/Login';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { NurseDashboard } from './pages/NurseDashboard';
import { ReceptionistDashboard } from './pages/ReceptionistDashboard';
import { ShieldCheck, LogOut } from 'lucide-react';

const DashboardSwitch: React.FC = () => {
  const { user, authError, logout } = useAuth();
  const [logoutError, setLogoutError] = React.useState<string | null>(null);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout();
    } catch {
      setLogoutError('Sign-out failed. Please try again.');
    }
  };

  if (!user) {
    return (
      <>
        <Login />
        {authError && (
          <p role="alert" className="fixed bottom-4 left-4 right-4 mx-auto max-w-md rounded-lg bg-rose-100 p-3 text-center text-sm text-rose-800">
            {authError}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Navigation Header */}
      <header className="bg-slate-900 border-b border-slate-800 text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-sky-400" />
          <div>
            <h1 className="font-bold text-base leading-none">Secure Hospital Records System</h1>
            <p className="text-[11px] text-slate-400 mt-1">PostgreSQL Database-Enforced Security Architecture</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs font-semibold">{user.first_name} {user.last_name}</div>
            <div className="text-[10px] text-sky-400 uppercase tracking-wider">{user.role} ({user.username})</div>
          </div>
          <button
            onClick={() => { void handleLogout(); }}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6">
        {logoutError && <p role="alert" className="mb-4 text-sm text-rose-700">{logoutError}</p>}
        {user.role === 'doctor' && <DoctorDashboard />}
        {user.role === 'admin' && <AdminDashboard />}
        {user.role === 'nurse' && <NurseDashboard wardId={user.ward_id} />}
        {user.role === 'receptionist' && <ReceptionistDashboard />}
      </main>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <DashboardSwitch />
    </AuthProvider>
  );
};

export default App;
