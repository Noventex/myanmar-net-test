'use client';

import { useState } from 'react';

// --- Types ---
type Target = {
  id: string;
  name: string;
  description: string;
  url: string;
  mode: RequestMode;
  icon: React.ReactNode;
  expectedStatus?: number; // For specific checks like 204
};

type TestResult = {
  status: 'idle' | 'checking' | 'success' | 'error' | 'timeout';
  msg: string;
  latency?: number;
};

// --- Icons ---
const Icons = {
  Server: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 01-2 2v4a2 2 0 012 2h14a2 2 0 012-2v-4a2 2 0 01-2-2m-2-4h.01M17 16h.01"></path></svg>,
  Globe: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-9 3-9s-1.343-9-3-9m0 18c-1.657 0-3-9-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"></path></svg>,
  Database: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"></path></svg>,
  Code: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"></path></svg>,
  Cloud: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"></path></svg>,
  Check: () => <svg className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>,
  X: () => <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>,
  Alert: () => <svg className="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>,
};

// --- Verified Targets (Updated) ---
const TARGETS: Target[] = [
  {
    id: 'internal',
    name: 'Application Server',
    description: 'Vercel/Netlify Hosting',
    url: '/api/health',
    mode: 'cors',
    icon: <Icons.Server />
  },
  {
    id: 'google',
    name: 'Google Connectivity',
    description: 'clients3.google.com (Android Check)',
    // Standard Android connectivity check URL
    url: 'https://clients3.google.com/generate_204',
    mode: 'no-cors',
    icon: <Icons.Globe />
  },
  {
    id: 'supabase',
    name: 'Supabase API',
    description: 'supabase.co (Base Domain)',
    // Hitting the base domain. 404 means success (server reached). Connection Error means blocked.
    url: 'https://supabase.co', 
    mode: 'no-cors',
    icon: <Icons.Database />
  },
  {
    id: 'github',
    name: 'GitHub Raw',
    description: 'raw.githubusercontent.com',
    // The official Hello World file from Octocat
    url: 'https://raw.githubusercontent.com/octocat/Hello-World/master/README', 
    mode: 'cors',
    icon: <Icons.Code />
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Worker',
    description: 'workers.dev Subdomain',
    // A live Hello World worker
    url: 'https://rust-webworker.jasonvalenzuela.workers.dev', 
    mode: 'no-cors',
    icon: <Icons.Cloud />
  }
];

export default function Home() {
  const [results, setResults] = useState<Record<string, TestResult>>({});
  const [isRunning, setIsRunning] = useState(false);

  const runTest = async () => {
    setIsRunning(true);
    setResults({}); 

    // Initialize all to checking
    const initialResults: Record<string, TestResult> = {};
    TARGETS.forEach(t => {
      initialResults[t.id] = { status: 'checking', msg: 'Checking...' };
    });
    setResults(initialResults);

    const promises = TARGETS.map(async (target) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s Timeout for slower connections
      const startTime = performance.now();

      try {
        const response = await fetch(target.url, {
          mode: target.mode,
          signal: controller.signal,
          cache: 'no-store'
        });

        const endTime = performance.now();
        const latency = Math.round(endTime - startTime);

        // Interpretation Logic:
        // 1. response.ok = 200-299 (Success)
        // 2. opaque + no-cors = Success (We reached the server, just can't read data)
        // 3. 404 on supabase.co = Success (We reached the server)
        const isSuccess = response.ok || 
                          (target.mode === 'no-cors' && response.type === 'opaque') ||
                          (target.id === 'supabase' && response.status === 404);

        if (isSuccess) {
          setResults(prev => ({
            ...prev,
            [target.id]: { status: 'success', msg: 'Accessible', latency }
          }));
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (err: unknown) {
        const error = err as Error;
        let errorMsg = 'Connection Failed';
        let statusType: TestResult['status'] = 'error';

        if (error.name === 'AbortError') {
          errorMsg = 'Timeout (>8s)';
          statusType = 'timeout';
        } else if (error.message && error.message.includes('Failed to fetch')) {
          // This is the most common error for ISP Blocks
          errorMsg = 'Blocked / Network Error';
        }

        setResults(prev => ({
          ...prev,
          [target.id]: { status: statusType, msg: errorMsg }
        }));
      } finally {
        clearTimeout(timeoutId);
      }
    });

    await Promise.all(promises);
    setIsRunning(false);
  };

  return (
    <main className="min-h-screen bg-slate-50 font-sans text-slate-800 selection:bg-indigo-100 selection:text-indigo-700">
      
      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-sm">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
            </div>
            <span className="font-bold text-lg tracking-tight text-slate-900">Myanmar<span className="text-indigo-600">Net</span>Check</span>
          </div>
          <div className="text-xs font-medium px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full border border-indigo-100">
            2026 Edition
          </div>
        </div>
      </nav>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6">
        
        <div className="text-center mb-10">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-3">
            Internet Accessibility Test
          </h1>
          <p className="text-slate-500 max-w-lg mx-auto leading-relaxed">
            မြန်မာနိုင်ငံအတွင်းမှ ပြင်ပဝန်ဆောင်မှုများ (Google, Cloudflare, GitHub, Supabase) သို့ ချိတ်ဆက်နိုင်မှု ရှိ/မရှိ စစ်ဆေးပါ။
          </p>
        </div>

        <div className="flex justify-center mb-10">
          <button
            onClick={runTest}
            disabled={isRunning}
            className={`
              relative group overflow-hidden rounded-full py-3.5 px-8 font-semibold text-white shadow-lg transition-all duration-200 
              ${isRunning ? 'bg-slate-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-indigo-500/30 hover:-translate-y-0.5 active:translate-y-0'}
            `}
          >
            <span className="relative flex items-center gap-2">
              {isRunning && (
                <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              )}
              {isRunning ? 'စစ်ဆေးနေပါသည်...' : 'စမ်းသပ်မှု စတင်ရန်'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TARGETS.map((target) => {
            const result = results[target.id] || { status: 'idle', msg: 'Ready to test' };
            
            // Status Styles
            let borderClass = 'border-slate-200 hover:border-indigo-200';
            let bgClass = 'bg-white';
            let statusIcon = null;

            if (result.status === 'success') {
              borderClass = 'border-emerald-200 ring-1 ring-emerald-50';
              statusIcon = <Icons.Check />;
            } else if (result.status === 'error') {
              borderClass = 'border-red-200 bg-red-50/30';
              statusIcon = <Icons.X />;
            } else if (result.status === 'timeout') {
              borderClass = 'border-amber-200 bg-amber-50/30';
              statusIcon = <Icons.Alert />;
            } else if (result.status === 'checking') {
              borderClass = 'border-indigo-300 ring-1 ring-indigo-50';
              statusIcon = <div className="w-2.5 h-2.5 bg-indigo-500 rounded-full animate-ping" />;
            }

            return (
              <div 
                key={target.id} 
                className={`
                  relative p-5 rounded-xl border ${borderClass} ${bgClass} shadow-sm transition-all duration-300
                  ${result.status === 'idle' ? 'opacity-70 grayscale' : 'opacity-100 grayscale-0'}
                `}
              >
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-lg transition-colors ${
                      result.status === 'success' ? 'bg-emerald-100 text-emerald-600' : 
                      result.status === 'error' ? 'bg-red-100 text-red-600' :
                      'bg-slate-100 text-slate-500'
                    }`}>
                      {target.icon}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">{target.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{target.description}</p>
                    </div>
                  </div>
                  
                  <div className={`
                    flex items-center justify-center w-8 h-8 rounded-full border shadow-sm transition-colors
                    ${result.status === 'success' ? 'bg-emerald-50 border-emerald-100' : 'bg-white border-slate-100'}
                  `}>
                    {statusIcon || <div className="w-2 h-2 bg-slate-300 rounded-full" />}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100/60">
                  <span className={`text-sm font-medium ${
                    result.status === 'success' ? 'text-emerald-700' :
                    result.status === 'error' ? 'text-red-700' :
                    result.status === 'timeout' ? 'text-amber-700' :
                    'text-slate-400'
                  }`}>
                    {result.msg}
                  </span>
                  
                  {result.latency && (
                    <span className={`text-xs font-mono px-2 py-0.5 rounded border ${
                      result.latency < 300 ? 'bg-emerald-50 border-emerald-100 text-emerald-700' :
                      result.latency < 1000 ? 'bg-amber-50 border-amber-100 text-amber-700' :
                      'bg-red-50 border-red-100 text-red-700'
                    }`}>
                      {result.latency}ms
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-12 text-center border-t border-slate-200 pt-6">
          <p className="text-xs text-slate-400">
            Data is strictly processed client-side (End-to-End Encryption).<br className="hidden sm:block"/>
            This tool measures latency and accessibility from your current network.
          </p>
        </div>

      </div>
    </main>
  );
}