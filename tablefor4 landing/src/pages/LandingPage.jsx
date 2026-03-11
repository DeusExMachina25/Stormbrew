import React from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Lock, ArrowRight, Activity, Database } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function LandingPage() {
  const navigate = useNavigate();
  const { scrollY } = useScroll();
  void motion;

  // Hyper-efficient Parallax transforms (no heavy re-renders)
  const yBg = useTransform(scrollY, [0, 1000], [0, 200]);
  const yOrb1 = useTransform(scrollY, [0, 1000], [0, -300]);
  const yOrb2 = useTransform(scrollY, [0, 1000], [0, 400]);

  // Staggered container for the portal cards
  const portalContainerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15,
        delayChildren: 0.1
      }
    }
  };

  // Spring physics for individual cards
  const springItemVariants = {
    hidden: { y: 30, opacity: 0, scale: 0.98 },
    show: {
      y: 0,
      opacity: 1,
      scale: 1,
      transition: {
        type: "spring",
        stiffness: 110,
        damping: 20,
        mass: 1
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans selection:bg-[#A8BD44]/30 overflow-hidden relative">
      
      {/* Background Layer with Parallax Elements */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {/* Grid Pattern with Parallax */}
        <motion.div 
          style={{ y: yBg }}
          className="absolute inset-[-20%] bg-[linear-gradient(rgba(148,163,184,0.2)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.2)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_80%_80%_at_50%_50%,#000_20%,transparent_100%)]"
        />
        
        {/* Floating gradient orbs */}
        <motion.div 
          style={{ y: yOrb1 }}
          className="absolute top-[10%] left-[15%] w-[40rem] h-[40rem] bg-[#A8BD44]/15 rounded-full blur-[100px] mix-blend-multiply"
        />
        <motion.div 
          style={{ y: yOrb2 }}
          className="absolute bottom-[10%] right-[10%] w-[50rem] h-[50rem] bg-slate-400/20 rounded-full blur-[120px] mix-blend-multiply"
        />
      </div>

      {/* Global Glass Layer */}
      <div className="fixed inset-4 md:inset-8 z-10 pointer-events-none rounded-3xl backdrop-blur-[16px] bg-white/40 border border-white/60 shadow-[0_8px_32px_0_rgba(148,163,184,0.2)]"></div>

      {/* Main Content - sits above the glass layer */}
      <div className="relative z-20 px-8 md:px-12 py-10 md:py-14 max-w-[100vw] overflow-x-hidden">
        
        {/* Global Header */}
        <nav className="flex justify-between items-center mix-blend-multiply mb-16">
          <div className="text-xl font-bold tracking-tighter text-slate-900 select-none flex items-center gap-3">
            <span className="w-5 h-5 bg-[#A8BD44] flex items-center justify-center rounded-sm"></span>
            TABLE FOR 4
          </div>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-[#A8BD44] animate-pulse"></div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
              System: Active
            </div>
          </div>
        </nav>

        {/* Hero Section */}
        <main className="flex flex-col items-center justify-center min-h-[50vh] text-center mb-24">
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            <h1 className="text-[12vw] leading-[0.85] font-black tracking-tighter text-slate-900 select-none uppercase">
              Table <span className="text-[#A8BD44] italic pr-4">For</span> 4
            </h1>
          </motion.div>
          
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.8, ease: "easeOut" }}
            className="space-y-6 max-w-4xl mx-auto mt-12"
          >
            <h2 className="text-3xl md:text-5xl lg:text-6xl font-black tracking-tighter text-slate-900 uppercase">
              What If Your Plan Met The Real World?
            </h2>
            <p className="text-xl md:text-2xl font-medium leading-relaxed text-slate-700 max-w-2xl mx-auto mix-blend-multiply">
              The future doesn't follow your plan. We help you plan for the future you didn't expect.
            </p>
          </motion.div>
        </main>

        {/* Infinite Kinetic Marquee */}
        <div className="w-full overflow-hidden bg-slate-900 text-[#A8BD44] py-5 my-24 transform -rotate-1 scale-[1.03] shadow-2xl rounded-sm">
          <motion.div
            animate={{ x: [0, -1000] }}
            transition={{ repeat: Infinity, ease: "linear", duration: 25 }}
            className="whitespace-nowrap flex gap-12 text-sm font-bold uppercase tracking-[0.3em]"
          >
            {[...Array(8)].map((_, i) => (
              <span key={i} className="flex items-center gap-12">
                <span>Strategic Advisory</span>
                <span className="w-1.5 h-1.5 bg-white rounded-full"></span>
                <span>Data Integration</span>
                <span className="w-1.5 h-1.5 bg-white rounded-full"></span>
                <span>Supply Chain Intelligence</span>
                <span className="w-1.5 h-1.5 bg-white rounded-full"></span>
              </span>
            ))}
          </motion.div>
        </div>

        {/* Client-Specific Portal Zone */}
        <section className="max-w-7xl mx-auto mt-32 mb-16">
          <div className="mb-12 flex items-center justify-between border-b-2 border-slate-900/10 pb-4">
            <div className="flex items-center gap-4">
              <Database size={20} className="text-slate-900" />
              <h2 className="text-sm uppercase tracking-[0.2em] text-slate-900 font-bold">
                Deployments
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">03 ACTIVE</span>
          </div>

          <motion.div
            variants={portalContainerVariants}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-50px" }}
            className="grid grid-cols-1 md:grid-cols-3 gap-8"
          >
            {/* Alpha - Locked State */}
            <motion.div variants={springItemVariants} className="relative p-8 border border-white/40 bg-white/20 backdrop-blur-md rounded-2xl flex flex-col h-[360px] justify-between cursor-not-allowed group shadow-sm transition-all hover:bg-white/30">
              <div className="flex justify-between items-start">
                <h3 className="text-2xl font-bold text-slate-400 uppercase tracking-tight">Alpha</h3>
                <Lock size={20} className="text-slate-400" />
              </div>
              <div className="space-y-4">
                <div className="h-[2px] w-full bg-slate-300/50"></div>
                <p className="text-[11px] text-slate-500 font-bold tracking-[0.2em] uppercase">Auth Required</p>
              </div>
            </motion.div>

            {/* Beta - Locked State */}
            <motion.div variants={springItemVariants} className="relative p-8 border border-white/40 bg-white/20 backdrop-blur-md rounded-2xl flex flex-col h-[360px] justify-between cursor-not-allowed group shadow-sm transition-all hover:bg-white/30">
              <div className="flex justify-between items-start">
                <h3 className="text-2xl font-bold text-slate-400 uppercase tracking-tight">Beta</h3>
                <Lock size={20} className="text-slate-400" />
              </div>
              <div className="space-y-4">
                <div className="h-[2px] w-full bg-slate-300/50"></div>
                <p className="text-[11px] text-slate-500 font-bold tracking-[0.2em] uppercase">Pending Config</p>
              </div>
            </motion.div>

            {/* Stormcrow - Active Corporate State */}
            <motion.div 
              onClick={() => navigate('/login', { state: { portal: 'Stormcrow' } })}
              variants={springItemVariants} 
              className="relative p-8 border-2 border-slate-900 bg-slate-900 rounded-2xl flex flex-col h-[360px] justify-between group transition-all duration-500 hover:shadow-2xl hover:shadow-[#A8BD44]/20 overflow-hidden cursor-pointer"
            >
              {/* Animated Background Extension */}
              <div className="absolute inset-0 bg-[#A8BD44] scale-y-0 group-hover:scale-y-100 transition-transform duration-700 ease-[0.16,1,0.3,1] origin-bottom"></div>

              <div className="relative z-10 flex justify-between items-start">
                <h3 className="text-2xl font-bold text-white group-hover:text-slate-900 transition-colors duration-500 uppercase tracking-tight">
                  Stormcrow
                </h3>
                <Activity size={24} className="text-[#A8BD44] group-hover:text-slate-900 animate-pulse transition-colors duration-500" />
              </div>

              <div className="relative z-10 space-y-6 mt-auto">
                <p className="text-sm text-slate-300 group-hover:text-slate-800 transition-colors duration-500 leading-relaxed font-medium">
                  Comprehensive demand forecasting matrix. Access live operational modeling.
                </p>
                <div className="h-[2px] w-full bg-slate-800 group-hover:bg-slate-900/20 transition-colors duration-500"></div>
                <div className="flex items-center justify-between text-[#A8BD44] group-hover:text-slate-900 text-xs font-bold tracking-[0.2em] transition-colors duration-500">
                  <span>ENTER WORKSPACE</span>
                  <ArrowRight size={18} className="group-hover:translate-x-4 transition-transform duration-500 ease-out" />
                </div>
              </div>
            </motion.div>
          </motion.div>
        </section>

        {/* Technical Architecture Logos */}
        <section className="max-w-7xl mx-auto pb-16 mt-24">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "0px" }}
            variants={{
              hidden: { opacity: 0 },
              show: { 
                opacity: 1, 
                transition: { staggerChildren: 0.1, delayChildren: 0.2 } 
              }
            }}
            className="flex flex-wrap justify-between items-center select-none pt-8 border-t border-slate-900/10"
          >
            {['ENTERPRISE GRADE', 'CLOUD NATIVE', 'ISO 27001', 'REAL-TIME SYNC', 'SOC 2 TYPE II'].map((tech) => (
              <motion.div
                key={tech}
                variants={{
                  hidden: { y: 10, opacity: 0 },
                  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100 } }
                }}
                className="text-[10px] md:text-xs font-bold tracking-[0.2em] text-slate-500/80 hover:text-slate-900 transition-colors uppercase"
              >
                {tech}
              </motion.div>
            ))}
          </motion.div>
        </section>

      </div>
    </div>
  );
}
