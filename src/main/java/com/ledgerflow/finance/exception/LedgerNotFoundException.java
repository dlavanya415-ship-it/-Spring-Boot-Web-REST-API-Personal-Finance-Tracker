package com.ledgerflow.finance.exception;

public class LedgerNotFoundException extends RuntimeException {
    public LedgerNotFoundException(long id) {
        super("Ledger entry not found for id " + id + ".");
    }
}
