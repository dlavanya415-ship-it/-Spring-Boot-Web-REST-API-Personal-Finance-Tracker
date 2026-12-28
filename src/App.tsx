import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { CreateEntryModal } from './components/CreateEntryModal';
import { EndpointTesterView } from './components/EndpointTesterView';
import { ExplorerView } from './components/ExplorerView';
import { SourceBrowserView } from './components/SourceBrowserView';
import { SummaryView } from './components/SummaryView';
import {
  type ApiErrorResponse,
  type LedgerEntry,
  LedgerEngine,
  type LedgerSummaryResponse,
  type PagedLedgerResponse,
  formatCurrency,
} from './lib/ledgerEngine';

type ActiveTab = 'explorer' | 'summary' | 'tester' | 'source';

export default function App() {
  const engine = useMemo(() => new LedgerEngine(), []);

  const [tab, setTab] = useState<ActiveTab>('explorer');
  const [category, setCategory] = useState('');
  const [type, setType] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [revision, setRevision] = useState(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const categories = useMemo(() => {
    void revision;
    return engine.listCategories().data;
  }, [engine, revision]);

  const datasetSize = useMemo(() => {
    void revision;
    return Number(engine.getMetadata().data.datasetSize ?? 0);
  }, [engine, revision]);

  const listResult = useMemo(() => {
    void revision;
    return engine.listEntries({ category, type, q: query, page, size });
  }, [engine, category, type, query, page, size, revision]);

  const summaryResult = useMemo(() => {
    void revision;
    return engine.summarize({ category, type, q: query });
  }, [engine, category, type, query, revision]);

  const listResponse = listResult.status === 200 ? (listResult.data as PagedLedgerResponse) : null;
  const listError = listResult.status >= 400 ? (listResult.data as ApiErrorResponse) : null;
  const summaryResponse = summaryResult.status === 200 ? (summaryResult.data as LedgerSummaryResponse) : null;
  const summaryError = summaryResult.status >= 400 ? (summaryResult.data as ApiErrorResponse) : null;

  const flashNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const resetFilters = () => {
    setCategory('');
    setType('');
    setQuery('');
    setPage(0);
  };

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    setPage(0);
  };

  const handleTypeChange = (value: string) => {
    setType(value);
    setPage(0);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setPage(0);
  };

  const handleSizeChange = (value: number) => {
    setSize(value);
    setPage(0);
  };

  const handleCreated = (entry: LedgerEntry) => {
    setShowCreateModal(false);
    setRevision((r) => r + 1);
    setPage(0);
    setTab('explorer');
    flashNotice(`Created entry #${entry.id} (${entry.category} · ${formatCurrency(entry.amount)}).`);
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'explorer', label: 'Explorer' },
    { id: 'summary', label: 'Summary' },
    { id: 'tester', label: 'API Tester' },
    { id: 'source', label: 'Source Files' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#explorer"
            onClick={(e) => {
              e.preventDefault();
              setTab('explorer');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LedgerFlow
          </a>

          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  tab === item.id
                    ? 'text-slate-900 border-b-2 border-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Entry
          </button>
        </div>

        {/* Compact mobile navigation row */}
        <nav
          className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 pb-0.5 cursor-pointer ${
                tab === item.id ? 'text-slate-900 border-b-2 border-slate-900' : 'text-slate-500'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-6 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
              Personal Finance Tracker REST API
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Java 21 · Spring Boot 3.4.3 · 70,000-entry deterministic ledger · Explicit CORS &amp; input hygiene
            </p>
          </div>
          {notice && (
            <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-md">
              {notice}
            </div>
          )}
        </div>

        {tab === 'explorer' && (
          <ExplorerView
            datasetSize={datasetSize}
            seedMs={engine.seedMs}
            categories={categories}
            category={category}
            type={type}
            query={query}
            page={page}
            size={size}
            onCategoryChange={handleCategoryChange}
            onTypeChange={handleTypeChange}
            onQueryChange={handleQueryChange}
            onPageChange={setPage}
            onSizeChange={handleSizeChange}
            onReset={resetFilters}
            onInspectEntry={setSelectedEntry}
            response={listResponse}
            error={listError}
            summary={summaryResponse}
          />
        )}

        {tab === 'summary' && (
          <SummaryView
            summary={summaryResponse}
            error={summaryError}
            type={type}
            query={query}
            onTypeChange={handleTypeChange}
            onQueryChange={handleQueryChange}
            onSelectCategory={(cat) => {
              setCategory(cat);
              setPage(0);
              setTab('explorer');
            }}
          />
        )}

        {tab === 'tester' && (
          <EndpointTesterView
            engine={engine}
            onMutated={() => setRevision((r) => r + 1)}
          />
        )}

        {tab === 'source' && <SourceBrowserView />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1320px] mx-auto px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>LedgerFlow Personal Finance API · Interactive browser workbench mirrors Spring Boot endpoints</span>
          <span className="font-mono">./run.sh</span>
        </div>
      </footer>

      {showCreateModal && (
        <CreateEntryModal
          engine={engine}
          categories={categories}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}

      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ledger entry details"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 font-mono">
                GET /api/v1/ledger/entries/{selectedEntry.id}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Close entry detail"
                className="p-1 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-5 font-mono text-xs text-slate-800 overflow-x-auto leading-relaxed">
              {JSON.stringify(selectedEntry, null, 2)}
            </pre>
            <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
