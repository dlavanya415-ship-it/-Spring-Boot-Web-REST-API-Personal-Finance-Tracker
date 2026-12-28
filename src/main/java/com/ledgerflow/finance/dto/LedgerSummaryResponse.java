package com.ledgerflow.finance.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Aggregated income, expense, and net-balance summary with timing measurements.
 */
public record LedgerSummaryResponse(
        BigDecimal totalIncome,
        BigDecimal totalExpense,
        BigDecimal netBalance,
        long entryCount,
        long incomeCount,
        long expenseCount,
        List<CategoryTotal> categoryBreakdown,
        double seedMs,
        double queryMs,
        long queryBudgetMs,
        boolean withinBudget,
        PagedLedgerResponse.AppliedFilters appliedFilters
) {
    public record CategoryTotal(
            String category,
            BigDecimal income,
            BigDecimal expense,
            BigDecimal net,
            long count
    ) {
    }
}
