import { useState } from 'react';
import { Download, Smartphone, Apple, Monitor, CheckCircle2, Share2, Copy, Check, Shield, Zap, Sparkles } from 'lucide-react';

export default function DownloadApp({ installPrompt, onInstallClick, isInstalled }) {
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleInstall = async () => {
    if (!installPrompt || installing) return;
    setInstalling(true);
    try {
      await onInstallClick();
    } finally {
      setInstalling(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore clipboard errors */ }
  };

  return (
    <div className="flex-1 p-6 lg:p-8 space-y-6 overflow-y-auto max-h-screen">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl lg:text-3xl font-display font-bold text-white">Download SaveWise App</h2>
          <p className="text-gray-500 text-xs mt-1">Install SaveWise on your phone or computer for 1-tap full-screen access</p>
        </div>
      </div>

      {/* Hero Install Card */}
      <div className="glass rounded-2xl p-6 lg:p-8 border border-savings/20 bg-gradient-to-br from-savings/10 via-transparent to-emerald-500/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-savings/15 text-savings text-[11px] font-semibold">
              <Sparkles className="h-3.5 w-3.5" /> Free • No App Store Needed • Instant Updates
            </div>
            <h3 className="text-xl font-display font-bold text-white">
              {isInstalled ? 'SaveWise is Installed on This Device' : 'Get SaveWise on Your Home Screen'}
            </h3>
            <p className="text-xs text-gray-300 leading-relaxed">
              {isInstalled
                ? 'You are already using the installed SaveWise app. Share the link below to install it on another phone or computer.'
                : 'Install SaveWise directly from your browser. It opens full-screen like a native app, uses almost zero storage, and stays automatically updated.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            {isInstalled ? (
              <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-savings/20 border border-savings/40 text-savings text-sm font-semibold">
                <CheckCircle2 className="h-4 w-4" /> App Installed
              </div>
            ) : installPrompt ? (
              <button
                onClick={handleInstall}
                disabled={installing}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-savings to-emerald-400 text-white text-sm font-semibold shadow-lg shadow-savings/25 hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {installing ? 'Installing...' : 'Install SaveWise App'}
              </button>
            ) : (
              <button
                onClick={copyLink}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold transition-all cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-savings" /> : <Copy className="h-4 w-4 text-savings" />}
                {copied ? 'Link Copied!' : 'Copy App Link'}
              </button>
            )}
          </div>
        </div>

        {/* Shareable link bar */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-gray-400 flex items-center gap-2">
            <Share2 className="h-3.5 w-3.5 text-savings" />
            <span>Open this link on your phone:</span>
            <code className="px-2 py-0.5 rounded bg-black/40 text-savings font-mono">{appUrl}</code>
          </div>
          <button
            onClick={copyLink}
            className="text-[11px] text-savings hover:underline flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </div>

      {/* Step-by-step guides for every device */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-savings/15 text-savings"><Smartphone className="h-4 w-4" /></div>
            <h4 className="text-sm font-semibold text-white">Android (Chrome)</h4>
          </div>
          <ol className="text-xs text-gray-300 space-y-2 list-decimal list-inside">
            <li>Open <span className="text-white font-medium">Chrome</span> and visit SaveWise.</li>
            <li>Tap the <span className="text-white font-medium">⋮ menu</span> in the top-right corner.</li>
            <li>Tap <span className="text-savings font-semibold">Install app</span> or <span className="text-savings font-semibold">Add to Home screen</span>.</li>
            <li>Tap <span className="text-white font-medium">Install</span> to add the icon.</li>
          </ol>
        </div>

        <div className="glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white"><Apple className="h-4 w-4" /></div>
            <h4 className="text-sm font-semibold text-white">iPhone / iPad (Safari)</h4>
          </div>
          <ol className="text-xs text-gray-300 space-y-2 list-decimal list-inside">
            <li>Open <span className="text-white font-medium">Safari</span> and visit SaveWise.</li>
            <li>Tap the <span className="text-white font-medium">Share</span> button (square with up arrow).</li>
            <li>Scroll down and tap <span className="text-savings font-semibold">Add to Home Screen</span>.</li>
            <li>Tap <span className="text-white font-medium">Add</span> in the top-right corner.</li>
          </ol>
        </div>

        <div className="glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-accent/15 text-accent"><Monitor className="h-4 w-4" /></div>
            <h4 className="text-sm font-semibold text-white">Laptop / Desktop</h4>
          </div>
          <ol className="text-xs text-gray-300 space-y-2 list-decimal list-inside">
            <li>Open <span className="text-white font-medium">Chrome</span> or <span className="text-white font-medium">Edge</span>.</li>
            <li>Click the <span className="text-savings font-semibold">Install icon</span> on the right side of the address bar.</li>
            <li>Or click the <span className="text-white font-medium">Install SaveWise App</span> button above.</li>
          </ol>
        </div>
      </div>

      {/* Benefits */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass rounded-2xl p-5 flex items-start gap-3">
          <div className="p-2 rounded-xl bg-savings/15 text-savings shrink-0"><Zap className="h-4 w-4" /></div>
          <div>
            <h4 className="text-xs font-semibold text-white">Instant Full-Screen Experience</h4>
            <p className="text-[11px] text-gray-400 mt-1">Opens directly from your phone home screen without browser tabs or URL bars.</p>
          </div>
        </div>
        <div className="glass rounded-2xl p-5 flex items-start gap-3">
          <div className="p-2 rounded-xl bg-savings/15 text-savings shrink-0"><Shield className="h-4 w-4" /></div>
          <div>
            <h4 className="text-xs font-semibold text-white">Safe &amp; Always Up-to-Date</h4>
            <p className="text-[11px] text-gray-400 mt-1">Protected by AES-256-GCM encryption and automatically gets every new feature.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
