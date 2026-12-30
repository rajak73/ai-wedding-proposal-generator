import { useCallback, useEffect, useState } from 'react';
import { Sparkles, History, BarChart3, AlertCircle, RefreshCw } from 'lucide-react';
import Form from './components/Form';
import ProposalView from './components/ProposalView';
import HistoryView from './components/HistoryView';
import DashboardView from './components/DashboardView';
import Spinner from './components/Spinner';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5002/api';

const ACCESS_KEY_STORAGE = 'thereelshoot_api_key';

// Calls the backend with the studio access key. When the backend answers 401,
// ask for the key, remember it in this browser, and retry once.
async function apiFetch(path, options = {}) {
  const send = (key) => {
    const headers = { ...(options.headers || {}) };
    if (key) headers.Authorization = `Bearer ${key}`;
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  };

  const usedKey = localStorage.getItem(ACCESS_KEY_STORAGE);
  const response = await send(usedKey);
  if (response.status !== 401) return response;

  // Another request may already have stored a new key while this one was in flight.
  let key = localStorage.getItem(ACCESS_KEY_STORAGE);
  if (!key || key === usedKey) {
    const entered = window.prompt('Enter the studio access key to use the proposal generator:');
    if (!entered || !entered.trim()) return response;
    key = entered.trim();
    localStorage.setItem(ACCESS_KEY_STORAGE, key);
  }
  return send(key);
}

// JSON request to the API. Throws an Error with a message fit to show staff.
async function apiJson(path, options) {
  let response;
  try {
    response = await apiFetch(path, options);
  } catch {
    throw new Error('Could not reach the server. Check the connection and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `The server answered ${response.status}.`);
  return data;
}

const postJson = (path, body) =>
  apiJson(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function App() {
  const [activeView, setActiveView] = useState('generator');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null); // { message, retry? }
  const [savedProposalId, setSavedProposalId] = useState(null);

  const [proposal, setProposal] = useState(null);
  const [inputDetails, setInputDetails] = useState(null);

  const [proposalsHistory, setProposalsHistory] = useState([]);
  const [analyticsData, setAnalyticsData] = useState({
    totalProposals: 0,
    mostPopularPackage: 'N/A',
    mostPopularCity: 'N/A',
    trend: []
  });

  const refresh = useCallback(async () => {
    try {
      const [history, analytics] = await Promise.all([apiJson('/proposals'), apiJson('/analytics')]);
      setProposalsHistory(history);
      setAnalyticsData(analytics);
    } catch (err) {
      setNotice({ message: `Could not load saved proposals. ${err.message}`, retry: refresh });
    }
  }, []);

  // Also wakes the backend (free hosting sleeps when idle) before the first generate.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = async (details, content) => {
    try {
      const record = await postJson('/proposals', { ...details, proposal: content });
      setSavedProposalId(record.id);
      refresh();
    } catch (err) {
      setNotice({ message: `The proposal was generated but not saved. ${err.message} Use "Save Proposal" to try again.` });
    }
  };

  const handleGenerate = async (formData) => {
    setIsLoading(true);
    setNotice(null);
    setProposal(null);
    setInputDetails(formData);
    setSavedProposalId(null);
    try {
      const generated = await postJson('/generate', formData);
      setProposal(generated);
      await save(formData, generated);
    } catch (err) {
      setNotice({ message: `The proposal could not be generated. ${err.message}`, retry: () => handleGenerate(formData) });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!proposal || savedProposalId) return;
    setIsSaving(true);
    setNotice(null);
    await save(inputDetails, proposal);
    setIsSaving(false);
  };

  const handleSelectHistoricalProposal = (item) => {
    setProposal(item.proposal);

    setInputDetails({
      coupleNames: item.coupleNames,
      weddingDate: item.weddingDate,
      venue: item.venue,
      city: item.city,
      events: item.events,
      packageType: item.packageType,
      specialRequests: item.specialRequests,
      theme: item.theme || 'dark'
    });

    setSavedProposalId(item.id);
    setActiveView('generator');
  };

  const handleResetGenerator = () => {
    setProposal(null);
    setInputDetails(null);
    setNotice(null);
    setSavedProposalId(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-dark-bg text-zinc-100 selection:bg-gold-400 selection:text-zinc-950">
      <header className="border-b border-gold-400/10 bg-zinc-950/80 sticky top-0 z-50 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full border border-gold-400/30 flex items-center justify-center bg-gold-400/5">
              <Sparkles className="w-5 h-5 text-gold-400" />
            </div>

            <div>
              <h1 className="font-serif text-lg tracking-wider text-white font-semibold uppercase">
                thereelshoot
              </h1>
              <p className="text-3xs tracking-widest text-gold-400 uppercase font-bold -mt-0.5">
                AI Wedding Proposal Studio
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-zinc-900/60 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => {
                setActiveView('generator');
                setNotice(null);
              }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeView === 'generator'
                  ? 'bg-gold-400 text-zinc-950'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generator
            </button>

            <button
              onClick={() => {
                setActiveView('history');
                setNotice(null);
                refresh();
              }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeView === 'history'
                  ? 'bg-gold-400 text-zinc-950'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>

            <button
              onClick={() => {
                setActiveView('analytics');
                setNotice(null);
                refresh();
              }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeView === 'analytics'
                  ? 'bg-gold-400 text-zinc-950'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analytics
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 md:py-12">
        {notice && (
          <div role="alert" className="glass-card-accent rounded-xl p-4 mb-6 border-red-500/30 bg-red-950/15 max-w-3xl mx-auto flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />

            <p className="flex-1 text-sm text-red-200 leading-relaxed">{notice.message}</p>

            {notice.retry && (
              <button
                onClick={() => {
                  setNotice(null);
                  notice.retry();
                }}
                className="text-xs text-gold-300 hover:text-gold-200 font-semibold px-2 cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              onClick={() => setNotice(null)}
              className="text-xs text-red-400 hover:text-red-300 font-semibold px-2 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeView === 'generator' && (
          <div className="space-y-8 animate-fade-in">
            {isLoading ? (
              <Spinner />
            ) : proposal ? (
              <div>
                <div className="max-w-4xl mx-auto mb-4 flex justify-end">
                  <button
                    onClick={handleResetGenerator}
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-gold-400 hover:text-gold-300 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Create New Proposal
                  </button>
                </div>

                <ProposalView
                  {...inputDetails}
                  proposal={proposal}
                  onSave={handleSave}
                  isSaving={isSaving}
                  alreadySaved={!!savedProposalId}
                />
              </div>
            ) : (
              <Form onSubmit={handleGenerate} isLoading={isLoading} initial={inputDetails} />
            )}
          </div>
        )}

        {activeView === 'history' && (
          <div className="animate-fade-in">
            <HistoryView
              proposals={proposalsHistory}
              onSelectProposal={handleSelectHistoricalProposal}
            />
          </div>
        )}

        {activeView === 'analytics' && (
          <div className="animate-fade-in">
            <DashboardView analytics={analyticsData} />
          </div>
        )}
      </main>

      <footer className="border-t border-gold-400/10 py-8 bg-zinc-950/60 text-center text-xs text-gray-500">
        <div className="max-w-6xl mx-auto px-4 space-y-2">
          <p className="font-serif tracking-widest text-gold-400/70 text-sm font-medium uppercase">
            thereelshoot
          </p>
          <p>
            © {new Date().getFullYear()} thereelshoot. Built for speed and visual excellence. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
