export type TransactionType = 'INCOME' | 'EXPENSE';

export interface LedgerEntry {
  id: number;
  occurredOn: string;
  category: string;
  type: TransactionType;
  amount: number;
  description: string;
  account: string;
}

export interface AppliedFilters {
  category: string | null;
  type: string | null;
  q: string | null;
}

export interface PagedLedgerResponse {
  items: LedgerEntry[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  seedMs: number;
  queryMs: number;
  queryBudgetMs: number;
  withinBudget: boolean;
  appliedFilters: AppliedFilters;
}

export interface CategoryTotal {
  category: string;
  income: number;
  expense: number;
  net: number;
  count: number;
}

export interface LedgerSummaryResponse {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  entryCount: number;
  incomeCount: number;
  expenseCount: number;
  categoryBreakdown: CategoryTotal[];
  seedMs: number;
  queryMs: number;
  queryBudgetMs: number;
  withinBudget: boolean;
  appliedFilters: AppliedFilters;
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

export interface ApiResult<T> {
  status: number;
  headers: Record<string, string>;
  data: T;
  durationMs: number;
}

export interface AppConfig {
  datasetSize: number;
  queryMaxLength: number;
  categoryMaxLength: number;
  descriptionMaxLength: number;
  accountMaxLength: number;
  pageDefaultSize: number;
  pageMaxSize: number;
  maxPageIndex: number;
  maxAmount: number;
  seedBudgetMs: number;
  queryBudgetMs: number;
  allowedOrigins: string[];
  allowedMethods: string[];
  allowedHeaders: string[];
  maxAgeSeconds: number;
}

export const APP_CONFIG: AppConfig = {
  datasetSize: 70_000,
  queryMaxLength: 80,
  categoryMaxLength: 48,
  descriptionMaxLength: 140,
  accountMaxLength: 48,
  pageDefaultSize: 25,
  pageMaxSize: 200,
  maxPageIndex: 10_000,
  maxAmount: 100_000_000,
  seedBudgetMs: 2_000,
  queryBudgetMs: 120,
  allowedOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173'],
  allowedMethods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Accept', 'X-Request-Id'],
  maxAgeSeconds: 3600,
};

const INCOME_CATEGORIES = ['Salary', 'Consulting', 'Dividends', 'Rental Income', 'Tax Refund'] as const;
const EXPENSE_CATEGORIES = [
  'Housing',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Healthcare',
  'Software',
  'Insurance',
  'Travel',
  'Education',
] as const;

const ACCOUNTS = [
  'Primary Checking',
  'High-Yield Savings',
  'Rewards Credit',
  'Joint Checking',
  'Brokerage Cash',
] as const;

const DESCRIPTIONS: Record<string, readonly string[]> = {
  Salary: ['Bi-weekly payroll deposit', 'Quarterly bonus payout', 'Base salary settlement'],
  Consulting: ['Architecture review retainer', 'Advisory milestone invoice', 'Backend audit fee'],
  Dividends: ['Index ETF quarterly dividend', 'Treasury fund distribution', 'Dividend reinvestment credit'],
  'Rental Income': ['Unit 2B monthly rent', 'Parking space lease', 'Property escrow distribution'],
  'Tax Refund': ['Federal refund direct deposit', 'State adjustment credit', 'Estimated tax overpayment'],
  Housing: ['Monthly apartment rent', 'HOA maintenance dues', 'Home repair hardware'],
  Groceries: ['Fresh market produce', 'Weekly pantry restock', 'Neighborhood grocer basket'],
  Dining: ['Weekday lunch cafe', 'Weekend dinner bistro', 'Morning espresso & pastry'],
  Transport: ['Monthly transit pass', 'Commuter rail ticket', 'EV fast charging session'],
  Utilities: ['Electric & gas bill', 'Fiber internet service', 'Municipal water utility'],
  Healthcare: ['Pharmacy prescription fill', 'Annual dental checkup', 'Vision clinic copay'],
  Software: ['Cloud backup renewal', 'Developer IDE license', 'Domain & DNS annual fee'],
  Insurance: ['Renters insurance policy', 'Auto liability premium', 'Term life installment'],
  Travel: ['Regional train round-trip', 'Boutique hotel booking', 'Airport shuttle transfer'],
  Education: ['Technical book purchase', 'Certification exam fee', 'Online systems course'],
};

function isUnsafeControlOrBidi(cp: number): boolean {
  if (cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f)) return true;
  return (
    cp === 0x200b ||
    cp === 0x200c ||
    cp === 0x200d ||
    cp === 0xfeff ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

export function cleanText(raw: string | undefined | null, maxLength: number): string {
  if (!raw || maxLength <= 0) return '';
  let out = '';
  let prevSpace = true;
  let count = 0;

  for (const ch of raw) {
    if (count >= maxLength) break;
    const cp = ch.codePointAt(0);
    if (cp === undefined || isUnsafeControlOrBidi(cp)) continue;
    if (/\s/u.test(ch)) {
      if (!prevSpace) {
        out += ' ';
        prevSpace = true;
        count++;
      }
      continue;
    }
    out += ch;
    prevSpace = false;
    count++;
  }
  return out.endsWith(' ') ? out.slice(0, -1) : out;
}

export function stripUnsafeAndCollapse(raw: string | undefined | null): string {
  if (!raw) return '';
  let out = '';
  let prevSpace = true;
  for (const ch of raw) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || isUnsafeControlOrBidi(cp)) continue;
    if (/\s/u.test(ch)) {
      if (!prevSpace) {
        out += ' ';
        prevSpace = true;
      }
      continue;
    }
    out += ch;
    prevSpace = false;
  }
  return out.endsWith(' ') ? out.slice(0, -1) : out;
}

export function hasControlCharacters(raw: string): boolean {
  for (const ch of raw) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && isUnsafeControlOrBidi(cp)) return true;
  }
  return false;
}

interface IndexedEntry {
  entry: LedgerEntry;
  amountCents: number;
  categoryLower: string;
  searchText: string;
}

// Fast deterministic PRNG (Mulberry32) mirroring Java's deterministic seed behavior
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundMs(ms: number): number {
  return Math.round(ms * 100) / 100;
}

function formatIsoDateFromOffset(dayOffset: number): string {
  const baseMs = Date.UTC(2024, 0, 1) + dayOffset * 86_400_000;
  const d = new Date(baseMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export class LedgerEngine {
  private readonly entries: IndexedEntry[] = [];
  private readonly idToIndex = new Map<number, number>();
  private readonly categorySet = new Set<string>();
  public readonly seedMs: number;
  private nextId = 1;

  constructor(config: AppConfig = APP_CONFIG) {
    const start = performance.now();
    this.seedDeterministic(config.datasetSize, 20260426);
    this.seedMs = roundMs(performance.now() - start);
  }

  private seedDeterministic(count: number, seed: number): void {
    const rng = createRng(seed);
    const nextInt = (max: number) => Math.floor(rng() * max);

    for (let i = 0; i < count; i++) {
      const id = i + 1;
      const dayOffset = Math.floor((i * 730) / Math.max(count, 1));
      const occurredOn = formatIsoDateFromOffset(dayOffset);
      const isIncome = nextInt(100) < 18;
      const type: TransactionType = isIncome ? 'INCOME' : 'EXPENSE';
      const category = isIncome
        ? INCOME_CATEGORIES[nextInt(INCOME_CATEGORIES.length)]
        : EXPENSE_CATEGORIES[nextInt(EXPENSE_CATEGORIES.length)];

      let cents: number;
      if (isIncome) {
        if (category === 'Salary') cents = 220_000 + nextInt(260_000);
        else if (category === 'Consulting') cents = 80_000 + nextInt(320_000);
        else if (category === 'Rental Income') cents = 120_000 + nextInt(140_000);
        else cents = 12_000 + nextInt(85_000);
      } else {
        if (category === 'Housing') cents = 110_000 + nextInt(150_000);
        else if (category === 'Travel') cents = 18_000 + nextInt(95_000);
        else if (category === 'Insurance' || category === 'Education') cents = 8_500 + nextInt(38_000);
        else if (category === 'Groceries' || category === 'Utilities' || category === 'Healthcare') {
          cents = 2_800 + nextInt(19_500);
        } else {
          cents = 650 + nextInt(8_400);
        }
      }

      const opts = DESCRIPTIONS[category];
      const description = `${opts[nextInt(opts.length)]} #${1000 + (i % 9000)}`;
      const account = ACCOUNTS[nextInt(ACCOUNTS.length)];

      const entry: LedgerEntry = {
        id,
        occurredOn,
        category,
        type,
        amount: cents / 100,
        description,
        account,
      };
      const catLower = category.toLowerCase();
      this.idToIndex.set(id, i);
      this.categorySet.add(category);
      this.entries.push({
        entry,
        amountCents: cents,
        categoryLower: catLower,
        searchText: `${catLower} ${description.toLowerCase()} ${account.toLowerCase()}`,
      });
    }
    this.nextId = count + 1;
  }

  private error(
    status: number,
    error: string,
    message: string,
    path: string,
    startedAt: number,
    fieldErrors?: Record<string, string>,
  ): ApiResult<ApiErrorResponse> {
    return {
      status,
      headers: { 'Content-Type': 'application/json' },
      data: {
        timestamp: new Date().toISOString(),
        status,
        error,
        message,
        path,
        ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
      },
      durationMs: roundMs(performance.now() - startedAt),
    };
  }

  private parseTypeStrict(rawType: string | undefined): { value: TransactionType | null; error?: string } {
    const cleaned = cleanText(rawType, 16);
    if (!cleaned) return { value: null };
    const upper = cleaned.toUpperCase();
    if (upper === 'INCOME' || upper === 'EXPENSE') return { value: upper };
    return { value: null, error: `Invalid transaction type '${cleaned}'. Allowed values: INCOME, EXPENSE.` };
  }

  public listEntries(params: {
    category?: string;
    type?: string;
    q?: string;
    page?: number | string;
    size?: number | string;
  }): ApiResult<PagedLedgerResponse | ApiErrorResponse> {
    const start = performance.now();
    const path = '/api/v1/ledger/entries';

    const category = stripUnsafeAndCollapse(params.category);
    if ([...category].length > APP_CONFIG.categoryMaxLength) {
      return this.error(
        400,
        'Bad Request',
        `category exceeds maximum length of ${APP_CONFIG.categoryMaxLength} characters.`,
        path,
        start,
      );
    }

    const typeResult = this.parseTypeStrict(params.type);
    if (typeResult.error) {
      return this.error(400, 'Bad Request', typeResult.error, path, start);
    }

    const q = stripUnsafeAndCollapse(params.q);
    if ([...q].length > APP_CONFIG.queryMaxLength) {
      return this.error(
        400,
        'Bad Request',
        `q exceeds maximum length of ${APP_CONFIG.queryMaxLength} characters.`,
        path,
        start,
      );
    }

    const page = params.page === undefined || params.page === '' ? 0 : Number(params.page);
    const size = params.size === undefined || params.size === '' ? APP_CONFIG.pageDefaultSize : Number(params.size);

    if (!Number.isInteger(page)) {
      return this.error(400, 'Bad Request', "Invalid value format for parameter 'page'.", path, start);
    }
    if (!Number.isInteger(size)) {
      return this.error(400, 'Bad Request', "Invalid value format for parameter 'size'.", path, start);
    }
    if (page < 0) {
      return this.error(400, 'Bad Request', 'page must be zero or greater.', path, start);
    }
    if (page > APP_CONFIG.maxPageIndex) {
      return this.error(
        400,
        'Bad Request',
        `page exceeds maximum allowed index of ${APP_CONFIG.maxPageIndex}.`,
        path,
        start,
      );
    }
    if (size < 1 || size > APP_CONFIG.pageMaxSize) {
      return this.error(
        400,
        'Bad Request',
        `size must be between 1 and ${APP_CONFIG.pageMaxSize}.`,
        path,
        start,
      );
    }

    const catNorm = category.toLowerCase();
    const qNorm = q.toLowerCase();
    const typeFilter = typeResult.value;
    const offset = page * size;

    const items: LedgerEntry[] = [];
    let totalMatches = 0;

    for (let i = this.entries.length - 1; i >= 0; i--) {
      const item = this.entries[i];
      if (typeFilter && item.entry.type !== typeFilter) continue;
      if (catNorm && item.categoryLower !== catNorm) continue;
      if (qNorm && !item.searchText.includes(qNorm)) continue;

      if (totalMatches >= offset && items.length < size) {
        items.push(item.entry);
      }
      totalMatches++;
    }

    const totalPages = totalMatches === 0 ? 0 : Math.ceil(totalMatches / size);
    const queryMs = roundMs(performance.now() - start);

    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
      },
      data: {
        items,
        page,
        size,
        totalItems: totalMatches,
        totalPages,
        hasNext: page + 1 < totalPages,
        hasPrevious: page > 0 && totalPages > 0,
        seedMs: this.seedMs,
        queryMs,
        queryBudgetMs: APP_CONFIG.queryBudgetMs,
        withinBudget: queryMs <= APP_CONFIG.queryBudgetMs,
        appliedFilters: {
          category: category || null,
          type: typeFilter,
          q: q || null,
        },
      },
      durationMs: queryMs,
    };
  }

  public getById(rawId: number | string): ApiResult<LedgerEntry | ApiErrorResponse> {
    const start = performance.now();
    const id = Number(rawId);
    const path = `/api/v1/ledger/entries/${cleanText(String(rawId), 32)}`;

    if (!Number.isInteger(id)) {
      return this.error(400, 'Bad Request', "Invalid value format for parameter 'id'.", path, start);
    }
    if (id <= 0) {
      return this.error(400, 'Bad Request', 'Entry id must be a positive integer.', path, start);
    }

    const idx = this.idToIndex.get(id);
    if (idx === undefined) {
      return this.error(404, 'Not Found', `Ledger entry not found for id ${id}.`, path, start);
    }

    const durationMs = roundMs(performance.now() - start);
    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
      },
      data: this.entries[idx].entry,
      durationMs,
    };
  }

  public createEntry(rawPayload: unknown): ApiResult<LedgerEntry | ApiErrorResponse> {
    const start = performance.now();
    const path = '/api/v1/ledger/entries';

    if (typeof rawPayload !== 'object' || rawPayload === null || Array.isArray(rawPayload)) {
      return this.error(400, 'Bad Request', 'Malformed JSON payload or unsupported field value.', path, start);
    }

    const body = rawPayload as Record<string, unknown>;
    const allowedKeys = new Set(['occurredOn', 'category', 'type', 'amount', 'description', 'account']);
    for (const key of Object.keys(body)) {
      if (!allowedKeys.has(key)) {
        return this.error(
          400,
          'Bad Request',
          'Malformed JSON payload or unsupported field value.',
          path,
          start,
        );
      }
    }

    const fieldErrors: Record<string, string> = {};
    const today = new Date().toISOString().slice(0, 10);

    const occurredOn = typeof body.occurredOn === 'string' ? body.occurredOn.trim() : '';
    if (!occurredOn) {
      fieldErrors.occurredOn = 'occurredOn is required';
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
      fieldErrors.occurredOn = 'occurredOn must be YYYY-MM-DD';
    } else if (occurredOn > today) {
      fieldErrors.occurredOn = 'occurredOn cannot be in the future';
    } else if (occurredOn < '2000-01-01') {
      fieldErrors.occurredOn = 'occurredOn must be on or after 2000-01-01';
    }

    const category = cleanText(typeof body.category === 'string' ? body.category : '', APP_CONFIG.categoryMaxLength);
    if (!category) {
      fieldErrors.category = 'category must not be blank';
    }

    const rawType = typeof body.type === 'string' ? cleanText(body.type, 16).toUpperCase() : '';
    let type: TransactionType | null = null;
    if (rawType === 'INCOME' || rawType === 'EXPENSE') {
      type = rawType;
    } else {
      fieldErrors.type = 'type is required (INCOME or EXPENSE)';
    }

    const rawAmount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
    if (!Number.isFinite(rawAmount) || body.amount === '' || body.amount === null || body.amount === undefined) {
      fieldErrors.amount = 'amount must be a finite number';
    } else if (rawAmount <= 0) {
      fieldErrors.amount = 'amount must be at least 0.01';
    } else if (rawAmount > APP_CONFIG.maxAmount) {
      fieldErrors.amount = `amount exceeds maximum allowed value of ${APP_CONFIG.maxAmount.toFixed(2)}`;
    } else if (Math.abs(rawAmount * 100 - Math.round(rawAmount * 100)) > 1e-6) {
      fieldErrors.amount = 'amount must have at most 2 decimal places';
    }

    const description = cleanText(
      typeof body.description === 'string' ? body.description : '',
      APP_CONFIG.descriptionMaxLength,
    );
    if (!description) {
      fieldErrors.description = 'description must not be blank';
    }

    const cleanedAccount = cleanText(
      typeof body.account === 'string' ? body.account : '',
      APP_CONFIG.accountMaxLength,
    );
    const account = cleanedAccount || 'Primary Checking';

    if (Object.keys(fieldErrors).length > 0 || !type) {
      return this.error(400, 'Bad Request', 'Request validation failed.', path, start, fieldErrors);
    }

    const cents = Math.round(rawAmount * 100);
    const id = this.nextId++;
    const entry: LedgerEntry = {
      id,
      occurredOn,
      category,
      type,
      amount: cents / 100,
      description,
      account,
    };

    const catLower = category.toLowerCase();
    this.idToIndex.set(id, this.entries.length);
    this.categorySet.add(category);
    this.entries.push({
      entry,
      amountCents: cents,
      categoryLower: catLower,
      searchText: `${catLower} ${description.toLowerCase()} ${account.toLowerCase()}`,
    });

    return {
      status: 201,
      headers: {
        'Content-Type': 'application/json',
        Location: `/api/v1/ledger/entries/${id}`,
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
        'Access-Control-Expose-Headers': 'Location, X-Request-Id',
      },
      data: entry,
      durationMs: roundMs(performance.now() - start),
    };
  }

  public summarize(params: {
    category?: string;
    type?: string;
    q?: string;
  }): ApiResult<LedgerSummaryResponse | ApiErrorResponse> {
    const start = performance.now();
    const path = '/api/v1/ledger/summary';

    const category = stripUnsafeAndCollapse(params.category);
    if ([...category].length > APP_CONFIG.categoryMaxLength) {
      return this.error(
        400,
        'Bad Request',
        `category exceeds maximum length of ${APP_CONFIG.categoryMaxLength} characters.`,
        path,
        start,
      );
    }

    const typeResult = this.parseTypeStrict(params.type);
    if (typeResult.error) {
      return this.error(400, 'Bad Request', typeResult.error, path, start);
    }

    const q = stripUnsafeAndCollapse(params.q);
    if ([...q].length > APP_CONFIG.queryMaxLength) {
      return this.error(
        400,
        'Bad Request',
        `q exceeds maximum length of ${APP_CONFIG.queryMaxLength} characters.`,
        path,
        start,
      );
    }

    const catNorm = category.toLowerCase();
    const qNorm = q.toLowerCase();
    const typeFilter = typeResult.value;

    let totalIncomeCents = 0;
    let totalExpenseCents = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    const accMap = new Map<string, { category: string; incomeCents: number; expenseCents: number; count: number }>();

    for (let i = 0; i < this.entries.length; i++) {
      const item = this.entries[i];
      if (typeFilter && item.entry.type !== typeFilter) continue;
      if (catNorm && item.categoryLower !== catNorm) continue;
      if (qNorm && !item.searchText.includes(qNorm)) continue;

      let acc = accMap.get(item.entry.category);
      if (!acc) {
        acc = { category: item.entry.category, incomeCents: 0, expenseCents: 0, count: 0 };
        accMap.set(item.entry.category, acc);
      }

      if (item.entry.type === 'INCOME') {
        totalIncomeCents += item.amountCents;
        incomeCount++;
        acc.incomeCents += item.amountCents;
      } else {
        totalExpenseCents += item.amountCents;
        expenseCount++;
        acc.expenseCents += item.amountCents;
      }
      acc.count++;
    }

    const categoryBreakdown: CategoryTotal[] = Array.from(accMap.values())
      .map((acc) => ({
        category: acc.category,
        income: acc.incomeCents / 100,
        expense: acc.expenseCents / 100,
        net: (acc.incomeCents - acc.expenseCents) / 100,
        count: acc.count,
      }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

    const queryMs = roundMs(performance.now() - start);

    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
      },
      data: {
        totalIncome: totalIncomeCents / 100,
        totalExpense: totalExpenseCents / 100,
        netBalance: (totalIncomeCents - totalExpenseCents) / 100,
        entryCount: incomeCount + expenseCount,
        incomeCount,
        expenseCount,
        categoryBreakdown,
        seedMs: this.seedMs,
        queryMs,
        queryBudgetMs: APP_CONFIG.queryBudgetMs,
        withinBudget: queryMs <= APP_CONFIG.queryBudgetMs,
        appliedFilters: {
          category: category || null,
          type: typeFilter,
          q: q || null,
        },
      },
      durationMs: queryMs,
    };
  }

  public checkCorsPreflight(origin: string): ApiResult<{ allowed: boolean; origin: string; message: string }> {
    const start = performance.now();
    const cleanedOrigin = cleanText(origin, 128);
    const allowed = APP_CONFIG.allowedOrigins.includes(cleanedOrigin);
    return {
      status: allowed ? 200 : 403,
      headers: allowed
        ? {
            'Access-Control-Allow-Origin': cleanedOrigin,
            'Access-Control-Allow-Methods': APP_CONFIG.allowedMethods.join(', '),
            'Access-Control-Allow-Headers': APP_CONFIG.allowedHeaders.join(', '),
            'Access-Control-Max-Age': String(APP_CONFIG.maxAgeSeconds),
          }
        : { 'Content-Type': 'application/json' },
      data: {
        allowed,
        origin: cleanedOrigin,
        message: allowed
          ? 'Origin matches explicit app.cors.allowed-origins allowlist.'
          : 'Invalid CORS request: origin is not in app.cors.allowed-origins.',
      },
      durationMs: roundMs(performance.now() - start),
    };
  }

  public listCategories(): ApiResult<string[]> {
    const start = performance.now();
    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
      },
      data: Array.from(this.categorySet).sort(),
      durationMs: roundMs(performance.now() - start),
    };
  }

  public getMetadata(): ApiResult<Record<string, unknown>> {
    const start = performance.now();
    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': APP_CONFIG.allowedOrigins[0],
      },
      data: {
        datasetSize: this.entries.length,
        configuredSeedSize: APP_CONFIG.datasetSize,
        seedMs: this.seedMs,
        seedBudgetMs: APP_CONFIG.seedBudgetMs,
        seedWithinBudget: this.seedMs <= APP_CONFIG.seedBudgetMs,
        queryBudgetMs: APP_CONFIG.queryBudgetMs,
        queryMaxLength: APP_CONFIG.queryMaxLength,
        pageDefaultSize: APP_CONFIG.pageDefaultSize,
        pageMaxSize: APP_CONFIG.pageMaxSize,
        maxAmount: APP_CONFIG.maxAmount,
      },
      durationMs: roundMs(performance.now() - start),
    };
  }
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}
