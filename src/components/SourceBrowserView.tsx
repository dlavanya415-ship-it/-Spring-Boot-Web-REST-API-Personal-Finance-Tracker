import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, FileText } from 'lucide-react';

// Single source of truth: load the actual Spring Boot Maven project files from disk via Vite raw imports.
const RAW_PROJECT_FILES = import.meta.glob(
  [
    '/pom.xml',
    '/run.sh',
    '/.gitignore',
    '/README.md',
    '/config/application.properties',
    '/.github/workflows/ci.yml',
    '/src/main/resources/application.properties',
    '/src/main/java/**/*.java',
    '/src/test/java/**/*.java',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const FILE_GROUPS = [
  {
    title: 'Build, config & CI',
    paths: [
      '/pom.xml',
      '/config/application.properties',
      '/src/main/resources/application.properties',
      '/.github/workflows/ci.yml',
      '/run.sh',
      '/.gitignore',
      '/README.md',
    ],
  },
  {
    title: 'Application source',
    match: (p: string) => p.startsWith('/src/main/java/'),
  },
  {
    title: 'Tests',
    match: (p: string) => p.startsWith('/src/test/java/'),
  },
];

function shortLabel(path: string): string {
  const clean = path.replace(/^\//, '');
  if (clean.startsWith('src/main/java/com/ledgerflow/finance/')) {
    return clean.slice('src/main/java/com/ledgerflow/finance/'.length);
  }
  if (clean.startsWith('src/test/java/com/ledgerflow/finance/')) {
    return clean.slice('src/test/java/com/ledgerflow/finance/'.length);
  }
  return clean;
}

export function SourceBrowserView() {
  const allPaths = useMemo(() => Object.keys(RAW_PROJECT_FILES).sort(), []);
  const [selectedPath, setSelectedPath] = useState<string>(() =>
    allPaths.includes('/src/main/java/com/ledgerflow/finance/service/LedgerService.java')
      ? '/src/main/java/com/ledgerflow/finance/service/LedgerService.java'
      : allPaths[0] ?? '',
  );
  const [copied, setCopied] = useState(false);

  const grouped = useMemo(() => {
    return FILE_GROUPS.map((group) => {
      const files = group.paths
        ? group.paths.filter((p) => RAW_PROJECT_FILES[p] !== undefined)
        : allPaths.filter((p) => group.match?.(p));
      return { title: group.title, files };
    }).filter((g) => g.files.length > 0);
  }, [allPaths]);

  const activeContent = selectedPath ? RAW_PROJECT_FILES[selectedPath] ?? '' : '';
  const lineCount = activeContent ? activeContent.split('\n').length : 0;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeContent).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Spring Boot project files</h2>
          <span className="text-xs text-slate-500 tabular-nums">{allPaths.length} files</span>
        </div>

        <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
          {grouped.map((group) => (
            <div key={group.title} className="py-2">
              <div className="px-4 py-1.5 text-xs font-medium text-slate-500">{group.title}</div>
              {group.files.map((path) => {
                const isSelected = path === selectedPath;
                const isJava = path.endsWith('.java');
                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => setSelectedPath(path)}
                    className={`w-full px-4 py-2 text-left flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isJava ? (
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    )}
                    <span className="font-mono truncate">{shortLabel(path)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </aside>

      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="font-mono text-xs font-semibold text-slate-900 truncate">
              {selectedPath.replace(/^\//, '')}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">{lineCount} lines</div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 bg-white rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy file'}
          </button>
        </div>

        <pre className="p-4 font-mono text-xs text-slate-800 overflow-x-auto max-h-[600px] leading-relaxed">
          {activeContent}
        </pre>
      </div>
    </div>
  );
}
