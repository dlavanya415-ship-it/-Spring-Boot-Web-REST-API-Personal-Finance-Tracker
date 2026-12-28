import {
  type ApiErrorResponse,
  type LedgerSummaryResponse,
  formatCurrency,
  formatNumber,
} from '../lib/ledgerEngine';

interface SummaryViewProps {
  summary: LedgerSummaryResponse | null;
  error: ApiErrorResponse | null;
  type: string;
  query: string;
  onTypeChange: (value: string) => void;
  onQueryChange: (value: string) => void;
  onSelectCategory: (category: string) => void;
}

export function SummaryView({
  summary,
  error,
  type,
  query,
  onTypeChange,
  onQueryChange,
  onSelectCategory,
}: SummaryViewProps) {
  const maxVolume = summary
    ? Math.max(
        1,
        ...summary.categoryBreakdown.map((row) => Math.max(row.income, row.expense)),
      )
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Income, expense, and net aggregation</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Computed across the live dataset using exact integer-cent accumulators. Click any category to drill into matching rows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Filter text..."
            aria-label="Filter summary text"
            className="h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:bg-white w-44"
          />
          <div className="flex items-center p-1 bg-slate-100 rounded-md" role="group" aria-label="Filter summary by type">
            {[
              { label: 'All', value: '' },
              { label: 'Income', value: 'INCOME' },
              { label: 'Expense', value: 'EXPENSE' },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onTypeChange(opt.value)}
                className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  type === opt.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-900">
          <div className="font-semibold">
            HTTP {error.status} {error.error}
          </div>
          <p className="mt-1">{error.message}</p>
        </div>
      )}

      {summary && !error && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 bg-white rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Total income</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(summary.totalIncome)}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {formatNumber(summary.incomeCount)} income entries
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Total expense</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                {formatCurrency(summary.totalExpense)}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {formatNumber(summary.expenseCount)} expense entries
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Net balance</div>
              <div
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  summary.netBalance < 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {formatCurrency(summary.netBalance)}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                Aggregated in {summary.queryMs.toFixed(2)} ms · budget {summary.queryBudgetMs} ms
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Category breakdown</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {summary.categoryBreakdown.length} categories · {formatNumber(summary.entryCount)} rows
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5 w-44">Category</th>
                    <th className="py-2.5 px-4 w-24 text-right">Entries</th>
                    <th className="py-2.5 px-4 min-w-[200px]">Relative volume</th>
                    <th className="py-2.5 px-4 w-36 text-right">Income</th>
                    <th className="py-2.5 px-4 w-36 text-right">Expense</th>
                    <th className="py-2.5 px-5 w-36 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {summary.categoryBreakdown.map((cat) => {
                    const incomePct = Math.round((cat.income / maxVolume) * 100);
                    const expensePct = Math.round((cat.expense / maxVolume) * 100);
                    return (
                      <tr
                        key={cat.category}
                        onClick={() => onSelectCategory(cat.category)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">
                          {cat.category}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 text-right tabular-nums">
                          {formatNumber(cat.count)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden flex">
                            {incomePct > 0 && (
                              <div
                                className="h-full bg-emerald-600"
                                style={{ width: `${Math.max(incomePct, 1)}%` }}
                                title={`Income: ${formatCurrency(cat.income)}`}
                              />
                            )}
                            {expensePct > 0 && (
                              <div
                                className="h-full bg-red-600"
                                style={{ width: `${Math.max(expensePct, 1)}%` }}
                                title={`Expense: ${formatCurrency(cat.expense)}`}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-emerald-700 whitespace-nowrap">
                          {cat.income > 0 ? formatCurrency(cat.income) : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-red-700 whitespace-nowrap">
                          {cat.expense > 0 ? formatCurrency(cat.expense) : '—'}
                        </td>
                        <td
                          className={`py-3 px-5 font-mono text-xs font-semibold text-right tabular-nums whitespace-nowrap ${
                            cat.net < 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatCurrency(cat.net)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
