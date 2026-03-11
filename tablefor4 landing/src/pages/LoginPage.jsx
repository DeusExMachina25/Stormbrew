import React, { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowLeft, Shield } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function LoginPage() {
  const [accessId, setAccessId] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const authTimeoutRef = useRef(null);
  const { scrollY } = useScroll();
  const portalName = location.state?.portal || 'Stormcrow';
  void motion;

  useEffect(() => () => {
    if (authTimeoutRef.current) clearTimeout(authTimeoutRef.current);
  }, []);

  // Hyper-efficient Parallax transforms
  const yBg = useTransform(scrollY, [0, 1000], [0, 150]);
  const yOrb1 = useTransform(scrollY, [0, 1000], [0, -200]);

  const handleLogin = (e) => {
    e.preventDefault();
    setIsAuthenticating(true);
    authTimeoutRef.current = setTimeout(() => {
      setIsAuthenticating(false);
      navigate('/stormcrow', { replace: true, state: { portal: portalName } });
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 font-sans selection:bg-[#A8BD44]/30 overflow-hidden relative flex flex-col">
      
      {/* Background Layer with Parallax Elements */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {/* Grid Pattern with Parallax */}
        <motion.div 
          style={{ y: yBg }}
          className="absolute inset-[-20%] bg-[linear-gradient(rgba(148,163,184,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.1)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_80%_80%_at_50%_50%,#000_30%,transparent_100%)]"
        />
        
        {/* Deep background glow */}
        <motion.div 
          style={{ y: yOrb1 }}
          className="absolute top-[20%] right-[20%] w-[40rem] h-[40rem] bg-[#A8BD44]/10 rounded-full blur-[100px] mix-blend-screen"
        />
      </div>

      {/* Global Glass Layer */}
      <div className="fixed inset-4 md:inset-8 z-10 pointer-events-none rounded-3xl backdrop-blur-[12px] bg-white/[0.03] border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)]"></div>

      {/* Main Content */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center p-8 md:p-12">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="w-full max-w-md relative"
        >
          <button 
            onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/')}
            className="flex items-center gap-2 text-slate-500 hover:text-[#A8BD44] hover:bg-white/5 px-3 py-2 -ml-3 rounded-lg transition-all mb-12 text-sm font-bold tracking-[0.2em] uppercase cursor-pointer"
          >
            <ArrowLeft size={16} />
            Return
          </button>

          <div className="mb-10">
            <div className="flex items-center gap-3 mb-4">
              <Shield className="text-[#A8BD44]" size={28} />
              <h1 className="text-3xl font-black tracking-tighter uppercase text-white">Secure Access</h1>
            </div>
            <p className="text-slate-400 font-medium leading-relaxed">
              {portalName} Environment. Unauthorized access is strictly prohibited.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase ml-1">Access ID</label>
              <input 
                type="text" 
                value={accessId}
                onChange={(e) => setAccessId(e.target.value)}
                className="w-full bg-slate-900/50 backdrop-blur-sm border border-slate-700/50 text-white p-4 rounded-xl focus:outline-none focus:border-[#A8BD44] transition-colors font-mono shadow-inner"
                placeholder="OP-██████-██"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase ml-1">Passphrase</label>
              <input 
                type="password" 
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                className="w-full bg-slate-900/50 backdrop-blur-sm border border-slate-700/50 text-white p-4 rounded-xl focus:outline-none focus:border-[#A8BD44] transition-colors font-mono tracking-widest shadow-inner"
                placeholder="••••••••••••"
                required
              />
            </div>

            <button 
              type="submit"
              disabled={isAuthenticating}
              className="w-full bg-[#A8BD44] text-slate-900 font-black tracking-[0.2em] uppercase p-4 mt-8 rounded-xl hover:bg-[#b8cc55] hover:shadow-[0_0_20px_rgba(168,189,68,0.4)] transition-all flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isAuthenticating ? (
                <span className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-slate-900 animate-pulse"></div>
                  Authenticating...
                </span>
              ) : (
                'Initialize'
              )}
            </button>
          </form>

          <div className="mt-8 pt-8 border-t border-slate-800/50 text-center">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
              System: Table For 4 / Node: {portalName}
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
