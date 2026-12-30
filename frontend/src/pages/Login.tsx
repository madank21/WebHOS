import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { ShieldCheck, Lock, User, AlertCircle } from 'lucide-react';
import axios from 'axios';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        setError('Too many sign-in attempts. Please try again later.');
      } else {
        setError('Sign-in failed. Check your credentials and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4">
      <div className="max-w-md w-full bg-slate-800 rounded-xl shadow-2xl p-8 border border-slate-700">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 bg-sky-500/10 rounded-full text-sky-400 mb-3">
            <ShieldCheck className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Secure Hospital Records</h2>
          <p className="text-sm text-slate-400 mt-1">PostgreSQL Database-Enforced Security & SCRAM Authentication</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-start gap-3 text-rose-400 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-300 mb-2">PostgreSQL Database User</label>
            <div className="relative">
              <User className="w-5 h-5 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. doc_001, nurse_001, nurse_002"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 text-sm"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-300 mb-2">SCRAM Password</label>
            <div className="relative">
              <Lock className="w-5 h-5 absolute left-3 top-3 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 text-sm"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-sky-600 hover:bg-sky-500 text-white font-semibold py-2.5 px-4 rounded-lg shadow-lg shadow-sky-600/30 transition duration-150 ease-in-out disabled:opacity-50 text-sm"
          >
            {loading ? 'Authenticating via SCRAM...' : 'Sign In to Database'}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-700 text-xs text-slate-400 text-center">
          <p className="font-semibold text-slate-300 mb-1">Standard Test Accounts:</p>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 text-left">
            <div>Doctor: <code className="text-sky-400">doc_001</code></div>
            <div>Nurse: <code className="text-sky-400">nurse_001</code></div>
            <div>Second ward: <code className="text-sky-400">nurse_002</code></div>
            <div>Reception: <code className="text-sky-400">reception_001</code></div>
            <div>Admin: <code className="text-sky-400">admin_001</code></div>
          </div>
        </div>
      </div>
    </div>
  );
};
