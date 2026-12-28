import { useState } from 'react';
import { Copy, Check, Play } from 'lucide-react';
import { APP_CONFIG, type ApiResult, type LedgerEngine } from '../lib/ledgerEngine';

interface EndpointTesterViewProps {
  engine: LedgerEngine;
  onMutated: () => void;
}

interface PresetScenario {
  id: string;
  label: string;
  method: 'GET' | 'POST' | 'OPTIONS';
  path: string;
  note: string;
  origin?: string;
  body?: string;
}

const PRESETS: PresetScenario[] = [
  {
    id: 'list-ok',
    label: 'List page 0 (size 5)',
    method: 'GET',
    path: '/api/v1/ledger/entries?page=0&size=5',
    note: '200 OK within query budget',
  },
  {
    id: 'hygiene-filter',
    label: 'Filter with control chars',
    method: 'GET',
    path: '/api/v1/ledger/entries?category=%20Groceries%07%20&type=expense&q=%20pantry%00&size=3',
    note: 'Strips control chars and trims whitespace',
  },
  {
    id: 'summary',
    label: 'Summary aggregation',
    method: 'GET',
    path: '/api/v1/ledger/summary',
    note: 'Exact income / expense / net totals',
  },
  {
    id: 'meta',
    label: 'Runtime metadata',
    method: 'GET',
    path: '/api/v1/ledger/meta',
    note: 'Externalized limits and timing budgets',
  },
  {
    id: 'create-ok',
    label: 'Create entry (201)',
    method: 'POST',
    path: '/api/v1/ledger/entries',
    note: 'Sanitizes fields and returns Location header',
    body: JSON.stringify(
      {
        occurredOn: new Date().toISOString().slice(0, 10),
        category: '  Software\u0007  ',
        type: 'EXPENSE',
        amount: 49.99,
        description: '  CI runner\u0000 storage pack  ',
        account: '  Rewards   Credit ',
      },
      null,
      2,
    ),
  },
  {
    id: 'err-query-length',
    label: 'Oversized query (400)',
    method: 'GET',
    path: `/api/v1/ledger/entries?q=${'a'.repeat(APP_CONFIG.queryMaxLength + 5)}`,
    note: 'Enforces app.query-max-length',
  },
  {
    id: 'err-invalid-type',
    label: 'Invalid enum type (400)',
    method: 'GET',
    path: '/api/v1/ledger/entries?type=TRANSFER',
    note: 'Rejects unknown TransactionType values',
  },
  {
    id: 'err-malformed',
    label: 'Malformed JSON (400)',
    method: 'POST',
    path: '/api/v1/ledger/entries',
    note: 'Clean error without stack trace leak',
    body: '{broken-json',
  },
  {
    id: 'err-validation',
    label: 'Blank + negative amount (400)',
    method: 'POST',
    path: '/api/v1/ledger/entries',
    note: 'Returns field-level error map',
    body: JSON.stringify(
      {
        occurredOn: new Date().toISOString().slice(0, 10),
        category: '\u0000\u0007   ',
        type: 'EXPENSE',
        amount: -12.5,
        description: 'Rejected payload',
      },
      null,
      2,
    ),
  },
  {
    id: 'err-not-found',
    label: 'Missing entry ID (404)',
    method: 'GET',
    path: '/api/v1/ledger/entries/999999999',
    note: 'Handled by ApiExceptionHandler',
  },
  {
    id: 'cors-allow',
    label: 'CORS allowed origin (200)',
    method: 'OPTIONS',
    path: '/api/v1/ledger/entries',
    origin: APP_CONFIG.allowedOrigins[0],
    note: 'Explicit Access-Control-Allow-Origin',
  },
  {
    id: 'cors-deny',
    label: 'CORS blocked origin (403)',
    method: 'OPTIONS',
    path: '/api/v1/ledger/entries',
    origin: 'https://untrusted.example',
    note: 'Rejects unlisted origin',
  },
];

export function EndpointTesterView({ engine, onMutated }: EndpointTesterViewProps) {
  const [method, setMethod] = useState<'GET' | 'POST' | 'OPTIONS'>('GET');
  const [path, setPath] = useState('/api/v1/ledger/entries?page=0&size=5');
  const [origin, setOrigin] = useState(APP_CONFIG.allowedOrigins[0]);
  const [requestBody, setRequestBody] = useState(PRESETS[4].body ?? '');
  const [result, setResult] = useState<ApiResult<unknown> | null>(() =>
    engine.listEntries({ page: 0, size: 5 }),
  );
  const [copied, setCopied] = useState(false);

  const execute = (
    reqMethod: 'GET' | 'POST' | 'OPTIONS' = method,
    reqPath: string = path,
    reqBody: string = requestBody,
    reqOrigin: string = origin,
  ) => {
    const [rawPathname, rawSearch = ''] = reqPath.trim().split('?');
    const params = new URLSearchParams(rawSearch);

    if (reqMethod === 'OPTIONS') {
      setResult(engine.checkCorsPreflight(reqOrigin));
      return;
    }

    if (reqMethod === 'GET' && rawPathname === '/api/v1/ledger/entries') {
      setResult(
        engine.listEntries({
          category: params.get('category') ?? undefined,
          type: params.get('type') ?? undefined,
          q: params.get('q') ?? undefined,
          page: params.get('page') ?? undefined,
          size: params.get('size') ?? undefined,
        }),
      );
      return;
    }

    if (reqMethod === 'GET' && rawPathname.startsWith('/api/v1/ledger/entries/')) {
      const id = rawPathname.slice('/api/v1/ledger/entries/'.length);
      setResult(engine.getById(id));
      return;
    }

    if (reqMethod === 'POST' && rawPathname === '/api/v1/ledger/entries') {
      try {
        const parsed = JSON.parse(reqBody);
        const res = engine.createEntry(parsed);
        setResult(res);
        if (res.status === 201) {
          onMutated();
        }
      } catch {
        setResult({
          status: 400,
          headers: { 'Content-Type': 'application/json' },
          durationMs: 0.08,
          data: {
            timestamp: new Date().toISOString(),
            status: 400,
            error: 'Bad Request',
            message: 'Malformed JSON payload or unsupported field value.',
            path: '/api/v1/ledger/entries',
          },
        });
      }
      return;
    }

    if (reqMethod === 'GET' && rawPathname === '/api/v1/ledger/summary') {
      setResult(
        engine.summarize({
          category: params.get('category') ?? undefined,
          type: params.get('type') ?? undefined,
          q: params.get('q') ?? undefined,
        }),
      );
      return;
    }

    if (reqMethod === 'GET' && rawPathname === '/api/v1/ledger/categories') {
      setResult(engine.listCategories());
      return;
    }

    if (reqMethod === 'GET' && rawPathname === '/api/v1/ledger/meta') {
      setResult(engine.getMetadata());
      return;
    }

    setResult({
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      durationMs: 0.04,
      data: {
        timestamp: new Date().toISOString(),
        status: 404,
        error: 'Not Found',
        message: 'Requested endpoint was not found.',
        path: rawPathname || '/',
      },
    });
  };

  const applyPreset = (preset: PresetScenario) => {
    setMethod(preset.method);
    setPath(preset.path);
    const nextOrigin = preset.origin ?? APP_CONFIG.allowedOrigins[0];
    const nextBody = preset.body ?? requestBody;
    setOrigin(nextOrigin);
    if (preset.body !== undefined) {
      setRequestBody(preset.body);
    }
    execute(preset.method, preset.path, nextBody, nextOrigin);
  };

  const handleCopyCurl = () => {
    const base = `http://localhost:8080${path}`;
    const cmd =
      method === 'POST'
        ? `curl -i -X POST "${base}" -H "Content-Type: application/json" -d '${requestBody.replace(/\n/g, ' ')}'`
        : method === 'OPTIONS'
          ? `curl -i -X OPTIONS "${base}" -H "Origin: ${origin}" -H "Access-Control-Request-Method: GET"`
          : `curl -i "${base}"`;
    navigator.clipboard.writeText(cmd).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Preset list */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-sm font-semibold text-slate-900">Verification scenarios</h2>
          <p className="text-xs text-slate-500 mt-0.5">Run requests against the in-browser mirror of LedgerController</p>
        </div>
        <div className="divide-y divide-slate-100">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-slate-500 w-14 shrink-0">
                  {preset.method}
                </span>
                <span className="text-xs font-medium text-slate-900 truncate">{preset.label}</span>
              </div>
              <div className="pl-16 text-[11px] text-slate-500 mt-0.5">{preset.note}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* Builder & Response */}
      <div className="lg:col-span-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'OPTIONS')}
              aria-label="HTTP method"
              className="h-10 px-3 font-mono text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md text-slate-900 shrink-0"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="OPTIONS">OPTIONS</option>
            </select>

            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              aria-label="Endpoint path"
              className="h-10 flex-1 min-w-0 px-3 font-mono text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
            />

            <button
              type="button"
              onClick={() => execute()}
              className="h-10 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Send
            </button>
          </div>

          {method === 'OPTIONS' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Origin header</label>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full h-9 px-3 font-mono text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900"
              />
            </div>
          )}

          {method === 'POST' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">JSON request body</label>
              <textarea
                rows={7}
                value={requestBody}
                onChange={(e) => setRequestBody(e.target.value)}
                spellCheck={false}
                className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
            <span>Target server for cURL: http://localhost:8080</span>
            <button
              type="button"
              onClick={handleCopyCurl}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied cURL' : 'Copy cURL'}
            </button>
          </div>
        </div>

        {result && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono font-semibold ${
                    result.status >= 400 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  HTTP {result.status}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-mono text-slate-600 tabular-nums">{result.durationMs.toFixed(2)} ms</span>
              </div>
              {result.headers.Location && (
                <span className="font-mono text-slate-600">Location: {result.headers.Location}</span>
              )}
            </div>

            {Object.keys(result.headers).length > 0 && (
              <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-mono text-slate-600 space-y-0.5">
                {Object.entries(result.headers).map(([key, value]) => (
                  <div key={key}>
                    <span className="text-slate-400">{key}:</span> {value}
                  </div>
                ))}
              </div>
            )}

            <pre className="p-4 font-mono text-xs text-slate-800 overflow-x-auto max-h-[460px] leading-relaxed">
              {JSON.stringify(result.data, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
