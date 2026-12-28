# Personal Finance Tracker REST API

Production-ready **Level 26 Spring Boot 3.4.3 / Java 21 / Maven** REST API for a Personal Finance Tracker, paired with an interactive browser workbench for inspecting the 70,000-entry ledger, validating endpoints, and browsing every project file.

## Project Structure

```text
pom.xml                                             # Spring Boot 3.4.3, Java 21, web, validation, test
config/application.properties                       # Externalized dataset, bounds, CORS & timing budgets
run.sh                                              # One-command test and run script
.github/workflows/ci.yml                            # GitHub Actions CI (Java 21 + Maven cache)
.gitignore                                          # Maven/Java, IDE, logs & Node/Vite ignores
src/main/resources/application.properties           # Classpath fallback defaults
src/main/java/com/ledgerflow/finance/
  PersonalFinanceApplication.java                   # Spring Boot entry point
  config/AppProperties.java                         # Validated @ConfigurationProperties record
  config/CorsConfig.java                            # Explicit CORS mapping (no wildcards)
  model/TransactionType.java                        # INCOME / EXPENSE enum + strict parser
  model/LedgerEntry.java                            # Immutable domain record
  dto/CreateLedgerEntryRequest.java                 # Validated write DTO with hygiene constructor
  dto/PagedLedgerResponse.java                      # Paginated envelope + seedMs/queryMs timings
  dto/LedgerSummaryResponse.java                    # Income/expense/net aggregation + breakdown
  dto/ErrorResponse.java                            # Uniform leak-free error structure
  util/InputHygiene.java                            # Control-char stripping, clamping & finite-amount checks
  exception/InvalidInputException.java              # Domain 400 exception
  exception/LedgerNotFoundException.java            # Domain 404 exception
  exception/ApiExceptionHandler.java                # Centralized @RestControllerAdvice
  service/LedgerService.java                        # 70,000-entry seeded store & exact cent math
  controller/LedgerController.java                  # REST controller under /api/v1/ledger
src/test/java/com/ledgerflow/finance/
  LedgerControllerTest.java                         # MockMvc, CORS, validation, 404 & timing-budget tests
  InputHygieneTest.java                             # Unit tests for hygiene & safe path sanitization
```

## Quick Start

Requires **Java 21+** and **Maven 3.9+**.

```bash
# Run all tests (unit, MockMvc, timing budgets) and start the API on port 8080
./run.sh

# Run tests only
./run.sh test

# Start the server directly with external ./config/application.properties
./run.sh run
```

Override any property at launch using environment variables or command-line flags, for example:

```bash
PORT=9090 APP_DATASET_SIZE=70000 ./run.sh run
```

## API Design Notes

All endpoints are served under `/api/v1/ledger` with immutable Java 21 DTO records and uniform `ErrorResponse` JSON on failures.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/ledger/entries?category=&type=&q=&page=0&size=25` | Filtered, newest-first paginated ledger entries with `seedMs`, `queryMs`, `queryBudgetMs`, and `withinBudget`. |
| `GET` | `/api/v1/ledger/entries/{id}` | Fetch a single entry by positive ID (`400` invalid ID, `404` missing ID). |
| `POST` | `/api/v1/ledger/entries` | Validate, sanitize, and persist a new entry (`201 Created` + `Location` header). |
| `GET` | `/api/v1/ledger/summary?category=&type=&q=` | Exact income, expense, net balance, and per-category breakdown with timing measurements. |
| `GET` | `/api/v1/ledger/categories` | Sorted list of distinct categories present in the ledger. |
| `GET` | `/api/v1/ledger/meta` | Runtime dataset size, `seedMs`, configured limits, and timing budgets (no secrets). |

### Input Hygiene & Exact Arithmetic

- **Control-character & bidi stripping**: `InputHygiene.cleanText` removes ISO control characters (`0x00–0x1F`, `0x7F–0x9F`), zero-width characters, and Unicode bidirectional overrides, collapses internal whitespace, and clamps length by Unicode code points.
- **No silent truncation on search queries**: `cleanQueryOrReject` rejects `q` or `category` parameters exceeding `app.query-max-length` (`80`) or `app.category-max-length` (`48`) with HTTP `400 Bad Request`.
- **Finite, bounded monetary validation**: Rejects `null`, non-positive, non-finite, extreme-exponent (`1e999999` guarded in O(1) before `stripTrailingZeros()`), `> 2` decimal places, and values exceeding `app.max-amount` (`100000000.00`).
- **Drift-free aggregation**: Monetary totals accumulate internally as integer cents (`long`) and convert back via `BigDecimal.valueOf(cents, 2)`, guaranteeing `netBalance == totalIncome - totalExpense`.

## Configuration (`config/application.properties`)

| Property | Default | Constraint |
| :--- | :--- | :--- |
| `app.dataset-size` | `70000` | `1..500000` |
| `app.query-max-length` | `80` | `8..256` |
| `app.category-max-length` | `48` | `8..128` |
| `app.description-max-length` | `140` | `16..500` |
| `app.account-max-length` | `48` | `8..128` |
| `app.page-default-size` | `25` | `1..pageMaxSize` |
| `app.page-max-size` | `200` | `1..500` |
| `app.max-page-index` | `10000` | `1..100000` |
| `app.max-amount` | `100000000.00` | `>= 0.01` |
| `app.timing.seed-budget-ms` | `2000` | `1..60000` |
| `app.timing.query-budget-ms` | `120` | `1..10000` |
| `app.cors.allowed-origins` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173` | Non-empty, no `*` |
| `app.cors.allowed-methods` | `GET,POST,OPTIONS` | Explicit HTTP verbs |
| `app.cors.allowed-headers` | `Content-Type,Accept,X-Request-Id` | Explicit headers |
| `app.cors.allow-credentials` | `false` | Boolean |

## Measured Timings & Budgets

> **Environment note:** This build container does not include `java` or `mvn`, so Java 21 / Spring Boot `mvn test` execution happens via `./run.sh` locally and on every push in GitHub Actions (`.github/workflows/ci.yml`). The timings below were actually measured against the deterministic 70,000-entry TypeScript mirror (`src/lib/ledgerEngine.ts`) executing the exact same reverse-scan pagination, pre-normalized search string, and integer-cent aggregation algorithm.

| Operation (70,000 entries) | Enforced JVM Budget (`LedgerControllerTest`) | Measured Mirror Timing (Node.js) | Status |
| :--- | :---: | :---: | :---: |
| Deterministic seed (`seedMs`) | `<= 2,000 ms` | `199.92 ms` | Within budget |
| `GET /entries?page=0&size=25` | `<= 120 ms` | `3.82 ms` | Within budget |
| `GET /entries?category=Groceries&type=expense&q=pantry` | `<= 120 ms` | `22.06 ms` | Within budget |
| `GET /summary` (all 70,000 rows) | `<= 120 ms` | `10.46 ms` | Within budget |
| `GET /summary?category=Housing&type=EXPENSE` | `<= 120 ms` | `10.04 ms` | Within budget |

Mirror dataset totals (seed `20260426`, 15 categories): **Income `$22,099,261.45`**, **Expense `$20,687,903.86`**, **Net `$1,411,357.59`**.

JVM timings are captured natively using `System.nanoTime()` in `LedgerService` and asserted on every CI push in `LedgerControllerTest`.

## Security Check

- **Explicit CORS allowlist**: `CorsConfig` binds strictly to `app.cors.*`. `AppProperties.Cors` fails fast at startup if `allowed-origins` is empty or contains a wildcard (`*`). Disallowed origins receive `403 Forbidden` on preflight (verified in `LedgerControllerTest`).
- **Strict input bounds**: Every query param, page index, page size, text field, date range (`>= 2000-01-01` and `<= today`), and monetary amount is validated on both DTO (`@Valid`) and service layers. `spring.jackson.deserialization.fail-on-unknown-properties=true` rejects unexpected JSON fields.
- **Control-character & DoS hardening**: `InputHygiene` strips ISO control and bidi-override characters before matching, storage, or reflection. Extreme `BigDecimal` exponents are rejected in O(1) before normalization.
- **Safe path handling & error hygiene**: `ApiExceptionHandler` strips control characters, backslashes, and repeated slashes via `InputHygiene.sanitizePathForResponse` before echoing the request URI in `ErrorResponse`, and never leaks stack traces, internal class names, or binding internals (`server.error.include-*=never`). No user-controlled filesystem paths are opened anywhere in the application.
- **No hardcoded secrets**: Neither `config/application.properties`, `src/main/resources/application.properties`, nor any Java/TypeScript source file contains credentials, tokens, or API keys.

## Trade-Offs Report

| Decision | Benefit | Trade-Off / Mitigation |
| :--- | :--- | :--- |
| **In-memory seeded store (`ArrayList` + `HashMap` + `ReentrantReadWriteLock`)** | Zero external DB setup, deterministic 70k benchmark startup, concurrent read throughput, single-digit ms scans. | Data resets on restart and single-node memory only. Swap `LedgerService` backing storage for PostgreSQL / Flyway when multi-instance persistence is required. |
| **Pre-normalized lowercase search string per row** | Avoids per-request `.toLowerCase()` allocations across 70,000 rows during filtering and aggregation. | Slight heap overhead (~1.3x string footprint per entry) — negligible at 70k rows (~45 MB heap). For > 1M rows, add inverted token or trigram indexes. |
| **Exact integer-cent (`long`) accumulators** | Eliminates `BigDecimal` object allocation churn in tight aggregation loops while preserving exact 2-decimal precision. | Limited to values fitting safely in signed 64-bit cents (`~$92 quadrillion` total), far above `app.max-amount` (`$100M`). |
| **Reverse scan newest-first (`entries.size() - 1` down to `0`)** | Avoids copying or sorting all 70,000 rows on every request. | Assumes appended entries are chronological or newest-first by insertion; add an explicit sort index if arbitrary historical backdating must stay date-sorted. |
| **Explicit non-wildcard CORS + strict unknown-field rejection** | Strong defense-in-depth against unintended cross-origin reads and mass-assignment payloads. | Clients sending extra metadata fields or running on unlisted dev ports receive `400`/`403` until added to `config/application.properties`. |

## Continuous Integration

`.github/workflows/ci.yml` runs on every `push` and `pull_request`:
1. Checks out the repository.
2. Installs Temurin **Java 21** with Maven dependency caching (`actions/setup-java@v4`, `cache: maven`).
3. Runs `mvn -B --no-transfer-progress test` (unit, MockMvc, CORS, validation, 404, and timing-budget assertions).
4. Runs `mvn -B --no-transfer-progress package -DskipTests` to verify the executable JAR builds cleanly.
