import { useState } from 'react';
import { X } from 'lucide-react';
import {
  APP_CONFIG,
  type ApiErrorResponse,
  type LedgerEntry,
  type LedgerEngine,
  type TransactionType,
} from '../lib/ledgerEngine';

interface CreateEntryModalProps {
  engine: LedgerEngine;
  categories: string[];
  onClose: () => void;
  onCreated: (entry: LedgerEntry) => void;
}

export function CreateEntryModal({ engine, categories, onClose, onCreated }: CreateEntryModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [occurredOn, setOccurredOn] = useState(today);
  const [category, setCategory] = useState('Software');
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState('49.99');
  const [description, setDescription] = useState('');
  const [account, setAccount] = useState('Primary Checking');
  const [error, setError] = useState<ApiErrorResponse | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.createEntry({
      occurredOn,
      category,
      type,
      amount: amount.trim() === '' ? null : Number(amount),
      description,
      account,
    });

    if (res.status === 201) {
      setError(null);
      onCreated(res.data as LedgerEntry);
      return;
    }

    setError(res.data as ApiErrorResponse);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-entry-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="create-entry-title" className="text-base font-semibold text-slate-900">
              Create ledger entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              POST /api/v1/ledger/entries · validates bounds and strips control characters
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-900">
              <div className="font-semibold">
                HTTP {error.status}: {error.message}
              </div>
              {error.fieldErrors && (
                <ul className="mt-1.5 space-y-0.5 list-disc list-inside text-red-800">
                  {Object.entries(error.fieldErrors).map(([field, msg]) => (
                    <li key={field}>
                      <span className="font-mono">{field}</span>: {msg}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={occurredOn}
                max={today}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TransactionType)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
              >
                <option value="EXPENSE">EXPENSE</option>
                <option value="INCOME">INCOME</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input
                type="text"
                list="ledger-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Software"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
              />
              <datalist id="ledger-categories">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (USD)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description <span className="text-slate-400 font-normal">(max {APP_CONFIG.descriptionMaxLength} chars)</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Annual domain renewal"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Account</label>
            <input
              type="text"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="Primary Checking"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-slate-900"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              Save entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
