import { ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import {
  APP_CONFIG,
  type ApiErrorResponse,
  type LedgerEntry,
  type LedgerSummaryResponse,
  type PagedLedgerResponse,
  formatCurrency,
  formatNumber,
  hasControlCharacters,
} from '../lib/ledgerEngine';

interface ExplorerViewProps {
  datasetSize: number;
  seedMs: number;
  categories: string[];
  category: string;
  type: string;
  query: string;
  page: number;
  size: number;
  onCategoryChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onQueryChange: (value: string) => void;
  onPageChange: (value: number) => void;
  onSizeChange: (value: number) => void;
  onReset: () => void;
  onInspectEntry: (entry: LedgerEntry) => void;
  response: PagedLedgerResponse | null;
  error: ApiErrorResponse | null;
  summary: LedgerSummaryResponse | null;
}

export function ExplorerView({
  datasetSize,
  seedMs,
  categories,
  category,
  type,
  query,
  page,
  size,
  onCategoryChange,
  onTypeChange,
  onQueryChange,
  onPageChange,
  onSizeChange,
  onReset,
  onInspectEntry,
  response,
  error,
  summary,
}: ExplorerViewProps) {
  const queryParams = new URLSearchParams();
  if (category) queryParams.set('category', category);
  if (type) queryParams.set('type', type);
  if (query.trim()) queryParams.set('q', query.trim());
  queryParams.set('page', String(page));
  queryParams.set('size', String(size));
  const requestPreview = `GET /api/v1/ledger/entries?${queryParams.toString()}`;

  const queryTooLong = [...query].length > APP_CONFIG.queryMaxLength;
  const controlCharsDetected = hasControlCharacters(query);

  return (
    <div className="space-y-6">
      {/* Unboxed 4-column hairline metric strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Ledger entries</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatNumber(datasetSize)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Seeded deterministically
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Seed time</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {seedMs.toFixed(1)} ms
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Budget {formatNumber(APP_CONFIG.seedBudgetMs)} ms
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Last query</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {response ? `${response.queryMs.toFixed(2)} ms` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Budget {APP_CONFIG.queryBudgetMs} ms
            {response && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className={response.withinBudget ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                  {response.withinBudget ? 'Within budget' : 'Over budget'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Filtered net balance</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              summary && summary.netBalance < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {summary ? formatCurrency(summary.netBalance) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary ? `${formatNumber(summary.entryCount)} matched rows` : 'Active filter view'}
          </div>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search descriptions, categories, or accounts..."
              aria-label="Search ledger entries"
              className={`w-full h-10 pl-9 pr-16 text-sm bg-slate-50 border rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white transition-colors ${
                queryTooLong
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                  : 'border-slate-200 focus:border-slate-900 focus:ring-2 focus:ring-slate-200'
              }`}
            />
            <span
              className={`absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs tabular-nums ${
                queryTooLong ? 'text-red-700 font-semibold' : 'text-slate-400'
              }`}
            >
              {[...query].length}/{APP_CONFIG.queryMaxLength}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="Filter by category"
              className="h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center p-1 bg-slate-100 rounded-md" role="group" aria-label="Filter by type">
              {[
                { label: 'All', value: '' },
                { label: 'Income', value: 'INCOME' },
                { label: 'Expense', value: 'EXPENSE' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onTypeChange(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    type === opt.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              value={size}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              aria-label="Page size"
              className="h-10 px-3 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
            >
              {[10, 25, 50, 100, 200].map((s) => (
                <option key={s} value={s}>
                  {s} / page
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onReset}
              className="h-10 px-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="font-mono text-slate-600 truncate max-w-full">{requestPreview}</div>
          {controlCharsDetected && (
            <div className="text-amber-700 font-medium">
              Control characters detected and stripped by input hygiene rules.
            </div>
          )}
        </div>
      </div>

      {/* Validation error state */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-900">
          <div className="font-semibold">
            HTTP {error.status} {error.error}
          </div>
          <p className="mt-1 text-red-800">{error.message}</p>
        </div>
      )}

      {/* High-density ledger table */}
      {!error && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 w-20">ID</th>
                  <th className="py-2.5 px-4 w-28">Date</th>
                  <th className="py-2.5 px-4 w-36">Category</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4 w-40">Account</th>
                  <th className="py-2.5 px-4 w-24">Type</th>
                  <th className="py-2.5 px-4 w-32 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {response && response.items.length > 0 ? (
                  response.items.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onInspectEntry(row)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {row.id}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {row.occurredOn}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 font-medium whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-md truncate">
                        {row.description}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 text-xs whitespace-nowrap">
                        {row.account}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-xs font-medium whitespace-nowrap ${
                          row.type === 'INCOME' ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {row.type === 'INCOME' ? 'Income' : 'Expense'}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-mono text-xs font-medium text-right tabular-nums whitespace-nowrap ${
                          row.type === 'INCOME' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {row.type === 'INCOME' ? '+' : '-'}
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center">
                      <p className="text-sm font-medium text-slate-900">No matching ledger entries</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Adjust your search query or clear the active category and type filters.
                      </p>
                      <button
                        type="button"
                        onClick={onReset}
                        className="mt-4 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {response && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
              <div className="tabular-nums">
                Page <span className="font-mono font-medium text-slate-900">{response.totalPages === 0 ? 0 : response.page + 1}</span>
                {' '}of <span className="font-mono font-medium text-slate-900">{formatNumber(response.totalPages)}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="font-mono">{formatNumber(response.totalItems)}</span> matching entries
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!response.hasPrevious}
                  onClick={() => onPageChange(Math.max(0, page - 1))}
                  className="px-3 py-1.5 inline-flex items-center gap-1 border border-slate-200 bg-white rounded-md font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={!response.hasNext}
                  onClick={() => onPageChange(page + 1)}
                  className="px-3 py-1.5 inline-flex items-center gap-1 border border-slate-200 bg-white rounded-md font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
