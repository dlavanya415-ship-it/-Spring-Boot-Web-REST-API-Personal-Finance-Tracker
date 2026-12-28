package com.ledgerflow.finance.service;

import com.ledgerflow.finance.config.AppProperties;
import com.ledgerflow.finance.dto.CreateLedgerEntryRequest;
import com.ledgerflow.finance.dto.LedgerSummaryResponse;
import com.ledgerflow.finance.dto.PagedLedgerResponse;
import com.ledgerflow.finance.exception.InvalidInputException;
import com.ledgerflow.finance.exception.LedgerNotFoundException;
import com.ledgerflow.finance.model.LedgerEntry;
import com.ledgerflow.finance.model.TransactionType;
import com.ledgerflow.finance.util.InputHygiene;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.locks.ReentrantReadWriteLock;

/**
 * In-memory ledger store seeded deterministically with {@link AppProperties#datasetSize()} records.
 * Uses pre-normalized search strings and exact integer-cent accumulators for fast, drift-free
 * filtering, pagination, and aggregation guarded by a read/write lock.
 */
@Service
public class LedgerService {

    private static final String[] INCOME_CATEGORIES = {
            "Salary", "Consulting", "Dividends", "Rental Income", "Tax Refund"
    };

    private static final String[] EXPENSE_CATEGORIES = {
            "Housing", "Groceries", "Dining", "Transport", "Utilities",
            "Healthcare", "Software", "Insurance", "Travel", "Education"
    };

    private static final String[] ACCOUNTS = {
            "Primary Checking", "High-Yield Savings", "Rewards Credit", "Joint Checking", "Brokerage Cash"
    };

    private static final Map<String, String[]> DESCRIPTIONS = Map.ofEntries(
            Map.entry("Salary", new String[]{"Bi-weekly payroll deposit", "Quarterly bonus payout", "Base salary settlement"}),
            Map.entry("Consulting", new String[]{"Architecture review retainer", "Advisory milestone invoice", "Backend audit fee"}),
            Map.entry("Dividends", new String[]{"Index ETF quarterly dividend", "Treasury fund distribution", "Dividend reinvestment credit"}),
            Map.entry("Rental Income", new String[]{"Unit 2B monthly rent", "Parking space lease", "Property escrow distribution"}),
            Map.entry("Tax Refund", new String[]{"Federal refund direct deposit", "State adjustment credit", "Estimated tax overpayment"}),
            Map.entry("Housing", new String[]{"Monthly apartment rent", "HOA maintenance dues", "Home repair hardware"}),
            Map.entry("Groceries", new String[]{"Fresh market produce", "Weekly pantry restock", "Neighborhood grocer basket"}),
            Map.entry("Dining", new String[]{"Weekday lunch cafe", "Weekend dinner bistro", "Morning espresso & pastry"}),
            Map.entry("Transport", new String[]{"Monthly transit pass", "Commuter rail ticket", "EV fast charging session"}),
            Map.entry("Utilities", new String[]{"Electric & gas bill", "Fiber internet service", "Municipal water utility"}),
            Map.entry("Healthcare", new String[]{"Pharmacy prescription fill", "Annual dental checkup", "Vision clinic copay"}),
            Map.entry("Software", new String[]{"Cloud backup renewal", "Developer IDE license", "Domain & DNS annual fee"}),
            Map.entry("Insurance", new String[]{"Renters insurance policy", "Auto liability premium", "Term life installment"}),
            Map.entry("Travel", new String[]{"Regional train round-trip", "Boutique hotel booking", "Airport shuttle transfer"}),
            Map.entry("Education", new String[]{"Technical book purchase", "Certification exam fee", "Online systems course"})
    );

    private static final double NANOS_PER_MS = 1_000_000.0;

    private final AppProperties props;
    private final ReentrantReadWriteLock rwLock = new ReentrantReadWriteLock();
    private final List<IndexedEntry> entries;
    private final Map<Long, Integer> idToIndex;
    private final double seedMs;
    private long nextId;

    public LedgerService(AppProperties props) {
        this.props = props;
        int targetSize = props.datasetSize();
        this.entries = new ArrayList<>(targetSize + 64);
        this.idToIndex = new HashMap<>((int) (targetSize / 0.75f) + 128);

        long startNanos = System.nanoTime();
        seedDeterministic(targetSize, props.seedRandomSeed());
        this.seedMs = roundMillis(System.nanoTime() - startNanos);
    }

    public PagedLedgerResponse listEntries(String rawCategory, String rawType, String rawQuery, Integer rawPage, Integer rawSize) {
        long startNanos = System.nanoTime();

        String category = InputHygiene.cleanQueryOrReject(rawCategory, props.categoryMaxLength(), "category");
        TransactionType type = TransactionType.parseStrict(rawType);
        String query = InputHygiene.cleanQueryOrReject(rawQuery, props.queryMaxLength(), "q");

        int page = (rawPage == null) ? 0 : rawPage;
        int size = (rawSize == null) ? props.pageDefaultSize() : rawSize;
        validatePagination(page, size);

        String categoryNorm = InputHygiene.normalizeForSearch(category);
        String queryNorm = InputHygiene.normalizeForSearch(query);
        int offset = Math.multiplyExact(page, size);

        List<LedgerEntry> pageItems = new ArrayList<>(size);
        long totalMatches = 0;

        rwLock.readLock().lock();
        try {
            // Iterate newest-first without copying or sorting the 70,000-element backing list.
            for (int i = entries.size() - 1; i >= 0; i--) {
                IndexedEntry candidate = entries.get(i);
                if (!matches(candidate, categoryNorm, type, queryNorm)) {
                    continue;
                }
                if (totalMatches >= offset && pageItems.size() < size) {
                    pageItems.add(candidate.entry());
                }
                totalMatches++;
            }
        } finally {
            rwLock.readLock().unlock();
        }

        int totalPages = totalMatches == 0 ? 0 : (int) ((totalMatches + size - 1) / size);
        boolean hasNext = page + 1 < totalPages;
        boolean hasPrevious = page > 0 && totalPages > 0;
        double queryMs = roundMillis(System.nanoTime() - startNanos);
        long budgetMs = props.timing().queryBudgetMs();

        return new PagedLedgerResponse(
                pageItems,
                page,
                size,
                totalMatches,
                totalPages,
                hasNext,
                hasPrevious,
                seedMs,
                queryMs,
                budgetMs,
                queryMs <= budgetMs,
                new PagedLedgerResponse.AppliedFilters(
                        category.isEmpty() ? null : category,
                        type == null ? null : type.name(),
                        query.isEmpty() ? null : query
                )
        );
    }

    public LedgerEntry getById(long id) {
        if (id <= 0) {
            throw new InvalidInputException("Entry id must be a positive integer.");
        }
        rwLock.readLock().lock();
        try {
            Integer idx = idToIndex.get(id);
            if (idx == null) {
                throw new LedgerNotFoundException(id);
            }
            return entries.get(idx).entry();
        } finally {
            rwLock.readLock().unlock();
        }
    }

    public LedgerEntry create(CreateLedgerEntryRequest request) {
        String category = InputHygiene.requireCleanText(
                request.category(), props.categoryMaxLength(), "category"
        );
        String description = InputHygiene.requireCleanText(
                request.description(), props.descriptionMaxLength(), "description"
        );
        String account = InputHygiene.cleanText(request.account(), props.accountMaxLength());
        if (account.isEmpty()) {
            account = "Primary Checking";
        }
        if (request.type() == null) {
            throw new InvalidInputException("type is required.");
        }
        if (request.occurredOn() == null) {
            throw new InvalidInputException("occurredOn is required.");
        }
        if (request.occurredOn().isAfter(LocalDate.now())) {
            throw new InvalidInputException("occurredOn cannot be in the future.");
        }
        if (request.occurredOn().isBefore(LocalDate.of(2000, 1, 1))) {
            throw new InvalidInputException("occurredOn must be on or after 2000-01-01.");
        }

        BigDecimal validatedAmount = InputHygiene.requireFinitePositiveAmount(
                request.amount(), props.maxAmount(), "amount"
        );
        long cents = validatedAmount.movePointRight(2).longValueExact();

        rwLock.writeLock().lock();
        try {
            long id = nextId++;
            LedgerEntry created = new LedgerEntry(
                    id,
                    request.occurredOn(),
                    category,
                    request.type(),
                    validatedAmount,
                    description,
                    account
            );
            idToIndex.put(id, entries.size());
            entries.add(IndexedEntry.from(created, cents));
            return created;
        } finally {
            rwLock.writeLock().unlock();
        }
    }

    public LedgerSummaryResponse summarize(String rawCategory, String rawType, String rawQuery) {
        long startNanos = System.nanoTime();

        String category = InputHygiene.cleanQueryOrReject(rawCategory, props.categoryMaxLength(), "category");
        TransactionType type = TransactionType.parseStrict(rawType);
        String query = InputHygiene.cleanQueryOrReject(rawQuery, props.queryMaxLength(), "q");

        String categoryNorm = InputHygiene.normalizeForSearch(category);
        String queryNorm = InputHygiene.normalizeForSearch(query);

        long totalIncomeCents = 0L;
        long totalExpenseCents = 0L;
        long incomeCount = 0L;
        long expenseCount = 0L;
        Map<String, CategoryAccumulator> breakdown = new HashMap<>(24);

        rwLock.readLock().lock();
        try {
            for (int i = 0, n = entries.size(); i < n; i++) {
                IndexedEntry candidate = entries.get(i);
                if (!matches(candidate, categoryNorm, type, queryNorm)) {
                    continue;
                }
                LedgerEntry e = candidate.entry();
                CategoryAccumulator acc = breakdown.computeIfAbsent(
                        e.category(), k -> new CategoryAccumulator(e.category())
                );
                if (e.type() == TransactionType.INCOME) {
                    totalIncomeCents += candidate.amountCents();
                    incomeCount++;
                    acc.incomeCents += candidate.amountCents();
                } else {
                    totalExpenseCents += candidate.amountCents();
                    expenseCount++;
                    acc.expenseCents += candidate.amountCents();
                }
                acc.count++;
            }
        } finally {
            rwLock.readLock().unlock();
        }

        List<LedgerSummaryResponse.CategoryTotal> sortedCategories = breakdown.values().stream()
                .map(acc -> new LedgerSummaryResponse.CategoryTotal(
                        acc.category,
                        centsToDecimal(acc.incomeCents),
                        centsToDecimal(acc.expenseCents),
                        centsToDecimal(acc.incomeCents - acc.expenseCents),
                        acc.count
                ))
                .sorted(Comparator.comparingLong(LedgerSummaryResponse.CategoryTotal::count).reversed()
                        .thenComparing(LedgerSummaryResponse.CategoryTotal::category))
                .toList();

        double queryMs = roundMillis(System.nanoTime() - startNanos);
        long budgetMs = props.timing().queryBudgetMs();

        return new LedgerSummaryResponse(
                centsToDecimal(totalIncomeCents),
                centsToDecimal(totalExpenseCents),
                centsToDecimal(totalIncomeCents - totalExpenseCents),
                incomeCount + expenseCount,
                incomeCount,
                expenseCount,
                sortedCategories,
                seedMs,
                queryMs,
                budgetMs,
                queryMs <= budgetMs,
                new PagedLedgerResponse.AppliedFilters(
                        category.isEmpty() ? null : category,
                        type == null ? null : type.name(),
                        query.isEmpty() ? null : query
                )
        );
    }

    public List<String> listCategories() {
        rwLock.readLock().lock();
        try {
            return entries.stream()
                    .map(e -> e.entry().category())
                    .distinct()
                    .sorted()
                    .toList();
        } finally {
            rwLock.readLock().unlock();
        }
    }

    public Map<String, Object> metadata() {
        rwLock.readLock().lock();
        int totalEntries;
        try {
            totalEntries = entries.size();
        } finally {
            rwLock.readLock().unlock();
        }
        Map<String, Object> meta = new HashMap<>();
        meta.put("datasetSize", totalEntries);
        meta.put("configuredSeedSize", props.datasetSize());
        meta.put("seedMs", seedMs);
        meta.put("seedBudgetMs", props.timing().seedBudgetMs());
        meta.put("seedWithinBudget", seedMs <= props.timing().seedBudgetMs());
        meta.put("queryBudgetMs", props.timing().queryBudgetMs());
        meta.put("queryMaxLength", props.queryMaxLength());
        meta.put("pageDefaultSize", props.pageDefaultSize());
        meta.put("pageMaxSize", props.pageMaxSize());
        meta.put("maxAmount", props.maxAmount());
        return meta;
    }

    public double getSeedMs() {
        return seedMs;
    }

    public int size() {
        rwLock.readLock().lock();
        try {
            return entries.size();
        } finally {
            rwLock.readLock().unlock();
        }
    }

    private void validatePagination(int page, int size) {
        if (page < 0) {
            throw new InvalidInputException("page must be zero or greater.");
        }
        if (page > props.maxPageIndex()) {
            throw new InvalidInputException("page exceeds maximum allowed index of " + props.maxPageIndex() + ".");
        }
        if (size < 1 || size > props.pageMaxSize()) {
            throw new InvalidInputException("size must be between 1 and " + props.pageMaxSize() + ".");
        }
    }

    private boolean matches(IndexedEntry item, String categoryNorm, TransactionType type, String queryNorm) {
        if (type != null && item.entry().type() != type) {
            return false;
        }
        if (!categoryNorm.isEmpty() && !item.categoryLower().equals(categoryNorm)) {
            return false;
        }
        if (!queryNorm.isEmpty() && !item.searchText().contains(queryNorm)) {
            return false;
        }
        return true;
    }

    private void seedDeterministic(int count, long randomSeed) {
        Random rng = new Random(randomSeed);
        LocalDate baseDate = LocalDate.of(2024, 1, 1);

        for (int i = 0; i < count; i++) {
            long id = i + 1L;
            // Spread deterministically over 730 days in chronological order so reverse scan is newest-first.
            int dayOffset = (int) (((long) i * 730L) / Math.max(count, 1));
            LocalDate date = baseDate.plusDays(dayOffset);

            boolean isIncome = rng.nextInt(100) < 18;
            TransactionType type = isIncome ? TransactionType.INCOME : TransactionType.EXPENSE;
            String category = isIncome
                    ? INCOME_CATEGORIES[rng.nextInt(INCOME_CATEGORIES.length)]
                    : EXPENSE_CATEGORIES[rng.nextInt(EXPENSE_CATEGORIES.length)];

            long cents;
            if (isIncome) {
                cents = switch (category) {
                    case "Salary" -> 220_000L + rng.nextInt(260_000);
                    case "Consulting" -> 80_000L + rng.nextInt(320_000);
                    case "Rental Income" -> 120_000L + rng.nextInt(140_000);
                    default -> 12_000L + rng.nextInt(85_000);
                };
            } else {
                cents = switch (category) {
                    case "Housing" -> 110_000L + rng.nextInt(150_000);
                    case "Travel" -> 18_000L + rng.nextInt(95_000);
                    case "Insurance", "Education" -> 8_500L + rng.nextInt(38_000);
                    case "Groceries", "Utilities", "Healthcare" -> 2_800L + rng.nextInt(19_500);
                    default -> 650L + rng.nextInt(8_400);
                };
            }

            String[] options = DESCRIPTIONS.get(category);
            String desc = options[rng.nextInt(options.length)] + " #" + (1000 + (i % 9000));
            String account = ACCOUNTS[rng.nextInt(ACCOUNTS.length)];

            LedgerEntry entry = new LedgerEntry(
                    id,
                    date,
                    category,
                    type,
                    centsToDecimal(cents),
                    desc,
                    account
            );
            idToIndex.put(id, i);
            entries.add(IndexedEntry.from(entry, cents));
        }
        this.nextId = count + 1L;
    }

    private static BigDecimal centsToDecimal(long cents) {
        return BigDecimal.valueOf(cents, 2);
    }

    private static double roundMillis(long elapsedNanos) {
        return Math.round((elapsedNanos / NANOS_PER_MS) * 100.0) / 100.0;
    }

    private record IndexedEntry(
            LedgerEntry entry,
            long amountCents,
            String categoryLower,
            String searchText
    ) {
        static IndexedEntry from(LedgerEntry entry, long cents) {
            String catLower = entry.category().toLowerCase(Locale.ROOT);
            String search = catLower + " "
                    + entry.description().toLowerCase(Locale.ROOT) + " "
                    + entry.account().toLowerCase(Locale.ROOT);
            return new IndexedEntry(entry, cents, catLower, search);
        }
    }

    private static final class CategoryAccumulator {
        final String category;
        long incomeCents;
        long expenseCents;
        long count;

        CategoryAccumulator(String category) {
            this.category = category;
        }
    }
}
