package com.ledgerflow.finance.dto;

import com.ledgerflow.finance.model.LedgerEntry;

import java.util.List;

/**
 * Paginated response envelope including System.nanoTime()-derived timing telemetry.
 */
public record PagedLedgerResponse(
        List<LedgerEntry> items,
        int page,
        int size,
        long totalItems,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious,
        double seedMs,
        double queryMs,
        long queryBudgetMs,
        boolean withinBudget,
        AppliedFilters appliedFilters
) {
    public record AppliedFilters(
            String category,
            String type,
            String q
    ) {
    }
}
