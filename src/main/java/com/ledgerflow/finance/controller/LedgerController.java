package com.ledgerflow.finance.controller;

import com.ledgerflow.finance.dto.CreateLedgerEntryRequest;
import com.ledgerflow.finance.dto.LedgerSummaryResponse;
import com.ledgerflow.finance.dto.PagedLedgerResponse;
import com.ledgerflow.finance.model.LedgerEntry;
import com.ledgerflow.finance.service.LedgerService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.Map;

/**
 * REST endpoints for querying, creating, and aggregating personal finance ledger entries.
 * All bounds (query length, page max size, amount limits) are enforced dynamically from
 * {@code config/application.properties} inside {@link LedgerService}.
 */
@RestController
@RequestMapping("/api/v1/ledger")
public class LedgerController {

    private final LedgerService ledgerService;

    public LedgerController(LedgerService ledgerService) {
        this.ledgerService = ledgerService;
    }

    @GetMapping("/entries")
    public ResponseEntity<PagedLedgerResponse> listEntries(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size
    ) {
        return ResponseEntity.ok(ledgerService.listEntries(category, type, q, page, size));
    }

    @GetMapping("/entries/{id}")
    public ResponseEntity<LedgerEntry> getEntry(@PathVariable long id) {
        return ResponseEntity.ok(ledgerService.getById(id));
    }

    @PostMapping("/entries")
    public ResponseEntity<LedgerEntry> createEntry(@Valid @RequestBody CreateLedgerEntryRequest request) {
        LedgerEntry created = ledgerService.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @GetMapping("/summary")
    public ResponseEntity<LedgerSummaryResponse> getSummary(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q
    ) {
        return ResponseEntity.ok(ledgerService.summarize(category, type, q));
    }

    @GetMapping("/categories")
    public ResponseEntity<List<String>> listCategories() {
        return ResponseEntity.ok(ledgerService.listCategories());
    }

    @GetMapping("/meta")
    public ResponseEntity<Map<String, Object>> getMetadata() {
        return ResponseEntity.ok(ledgerService.metadata());
    }
}
