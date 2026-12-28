package com.ledgerflow.finance.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Immutable domain record representing one personal finance ledger entry.
 */
public record LedgerEntry(
        long id,
        LocalDate occurredOn,
        String category,
        TransactionType type,
        BigDecimal amount,
        String description,
        String account
) {
}
