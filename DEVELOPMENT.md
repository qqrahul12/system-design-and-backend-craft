# 🏛️ CineMind Architecture & Engineering Development Guide

> **Authoritative Engineering Standards, Design Patterns, Security Protocols, and Code Quality Directives**

---

This is the only rulebook. `GEMINI.md` and the `code-review` skill point here and must not restate the rules,
because copies drift apart. A rule that a script can check belongs in `verify-all.sh` as well.

## 📑 Table of Contents
1. [Architectural Overview & Core Directives](#1-architectural-overview--core-directives)
2. [SOLID Principles Enforcement](#2-solid-principles-enforcement)
3. [Design Pattern Catalog by Feature](#3-design-pattern-catalog-by-feature)
   - [3.1 Backend Design Patterns](#31-backend-design-patterns)
   - [3.2 Frontend UI Design Patterns](#32-frontend-ui-design-patterns)
4. [Config-Driven Architecture & The Remote Config Pattern](#4-config-driven-architecture--the-remote-config-pattern)
   - [4.1 SSOT vs Presentation Boundary](#41-ssot-vs-presentation-boundary)
   - [4.2 The Best-Practice Bridge: The Remote Config Pattern](#42-the-best-practice-bridge-the-remote-config-pattern)
5. [Permission-Set Access Control (PBAC / RBAC)](#5-permission-set-access-control-pbac--rbac)
6. [Zero Hardcoded Data Policy](#6-zero-hardcoded-data-policy)
7. [Concurrency, Transactions & Zero Dual-Write](#7-concurrency-transactions--zero-dual-write)
8. [Security](#8-security)
9. [Money, Checkout & API Contracts](#9-money-checkout--api-contracts)
10. [Honest Output](#10-honest-output)
11. [Testing, Migrations & Scripts](#11-testing-migrations--scripts)
12. [Quality Gates & UI Checklist](#12-quality-gates--ui-checklist)

---

## 1. Architectural Overview & Core Directives

CineMind is an AI-native theatrical exhibition, smart reservations, and multi-agent operations platform built on a decoupled full-stack architecture:

- **Backend (`ai-assistant-service`)**: Spring Boot 3.3, Java 21, Spring MVC with Reactor `Flux` for SSE streams, Spring WebSockets, Spring Security, Flyway, Spring AI (Gemini & Groq), Resilience4j Circuit Breakers, HikariCP, and PostgreSQL/Redis.
- **Frontend (`ai-assistant-ui`)**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons.
- **Database (Single Source of Truth)**: PostgreSQL for authoritative transactional persistence; Redis for caching, sign-in sessions, and passing live events between servers.

---

## 2. SOLID Principles Enforcement

Every pull request, commit, and code modification must strictly follow SOLID engineering principles:

### S — Single Responsibility Principle (SRP)
- **Backend Controllers**: Controllers (`AdminController`, `ConcessionsController`, `TicketController`) only handle HTTP request routing, parameter extraction, status codes, and authorization checks. **Zero business calculations or cryptographic operations inside controllers.**
- **AI & Prompt Engineering Segregation**: Domain services (`AdminAnalyticsService`, `MovieCatalogService`) must never construct raw inline prompt strings or directly invoke `ChatClient`. All prompts reside in external template files (`src/main/resources/prompts/*.st`), rendered via Spring AI `PromptTemplate`, and AI execution is isolated behind dedicated agent abstractions (`YieldIntelligenceService`).
- **Cryptographic Segregation**: Cryptographic hashing, token generation, and HMAC signatures are isolated in dedicated services (`TicketSignatureService`, `HmacTicketSignatureService`), decoupled from domain persistence.
- **Frontend Presentation**: React UI pages in `ai-assistant-ui/src/app` must never invoke raw `fetch(...)` directly. All network operations must delegate to strongly-typed domain services in `src/services/` (`movieService`, `ticketService`, `walletService`, `concessionsService`, `authService`).

### O — Open/Closed Principle (OCP)
- **Extensible Strategy Engines**: Adding a new theatrical format (e.g. `FOUR_DX`, `SCREEN_X`) or payment gateway (e.g. `PAYPAL`, `CRYPTO`) must be accomplished by implementing the respective strategy interface (`PricingStrategy` or `PaymentGatewayAdapter`), without modifying core engine logic (`PricingEngine`, `PaymentAdapterRegistry`).
- **Support Predicates**: Use `supports(format)` and `@Order` priority chains rather than modifying existing switch statements.

### L — Liskov Substitution Principle (LSP)
- **Zero `instanceof` Downcasting**: Downcasting an interface to a concrete implementation via `instanceof` is **strictly prohibited** in strategy engines, payment registries, or controllers.
- Subtypes must be completely interchangeable with their abstractions without altering program correctness.

### I — Interface Segregation Principle (ISP)
- Create lean, cohesive, domain-specific interfaces:
  - `MovieCatalogService`
  - `TicketService`
  - `WalletService`
  - `ConcessionsService`
  - `SplitMoneyService`
- Clients must never be forced to depend on methods they do not use.

### D — Dependency Inversion Principle (DIP)
- High-level classes and controllers must depend exclusively on **interface abstractions**, never concrete implementation classes (`MovieCatalogServiceImpl`, `WalletServiceImpl`).
- Use constructor injection.

### When not to apply a pattern
An interface needs a second implementation, a test double, or an outside system behind it. A single internal class
(`SeatPlan`, `SalesMetrics`) does not need one. Prefer the simplest code that meets the requirement.

---

## 3. Design Pattern Catalog by Feature

### 3.1 Backend Design Patterns

| Pattern | Target Feature / Component | Implementation Contract |
| :--- | :--- | :--- |
| **Strategy Pattern** | Theatrical Pricing Engine | `PricingStrategy`, `StandardCatalogPricingStrategy`, `ImaxLargeFormatStrategy`, `DolbyCinemaStrategy`, `PricingEngine`. Enforces `supports(format)` and `@Order` priority. |
| **Adapter Pattern** | Polymorphic Payment Gateways | `PaymentGatewayAdapter`, `ResilientCardPaymentAdapter`, `FintechWalletPaymentAdapter`, `CashPaymentAdapter`, `PaymentAdapterRegistry`. An unknown method is an error, never a fallback to another adapter. Unifies diverse third-party APIs into a single execution contract. |
| **Circuit Breaker Pattern** | Remote AI & Fintech Endpoints | Resilience4j circuit breakers wrapping remote LLMs (Google Gemini, Groq) and payment gateways, preventing cascading thread pool exhaustion. |
| **Template Method Pattern** | Transactional Checkout | `OrderProcessingTemplate`, `ConcessionOrderProcessor`, `TicketOrderProcessor`. Reserve → price → charge → record in one transaction; an external charge is refunded when it rolls back. |
| **Chain of Responsibility** | Defensive Prompt Injection Guard | `PromptSecurityFilter`, `RegexAdversarialFilter`, `LlmSemanticInjectionFilter`, `SecurityFilterChain`. Intercepts adversarial prompts before reaching LLMs. |
| **Specification / Policy** | RBAC / PBAC Policy Engine | `rbacRegistry.ts`, `rbacPolicyEngine.hasPermission()`, `<PermissionGate />`. Evaluates atomic permission sets rather than hardcoded role strings. |
| **Mediator Pattern** | Multi-Agent Swarm Orchestrator | `MultiAgentOrchestratorService`, `BookingIntent`, `McpToolRegistry`, `AgentWebSocketHandler`. Code decides what is bought, as the signed-in user; the model only writes the summary. |
| **Observer / Pub-Sub** | Real-Time Live Streaming | `LiveStreams`, `EventBroadcaster`, `EventSource`, WebSockets (`/ws/agents`). Events go out after commit, reach every server through Redis, and carry only what the subscriber may see. |
| **Append-only ledger** | Digital Wallet Auditability | `WalletTransaction`. Every balance change and its record are written in one transaction. |
| **Transactional Outbox** | Notifications | `OutboxService`, `OutboxRelayWorker`. Delivery is at least once, so every channel must ignore an event id it has already handled. |
| **Externalized Prompt Template** | AI Agents & Swarm Personas | `src/main/resources/prompts/*.st`, Spring AI `PromptTemplate`, `Resource`. Isolates prompt engineering from Java bytecode; zero raw prompt strings in services. |

### 3.2 Frontend UI Design Patterns

| UI Design Pattern | Target Feature / UI Component | Implementation Contract & Rules |
| :--- | :--- | :--- |
| **Service Gateway / Facade** | Network Layer (`src/services/`) | **Zero raw `fetch(...)` in components.** All HTTP calls, API base URLs, auth headers, and response typing are strictly encapsulated in domain services (`movieService`, `ticketService`, `walletService`, `concessionsService`, `authService`). |
| **Remote Config Bridge** | Dynamic UI & Parameter Engine (`src/config/` + `remoteConfigService`) | **The Best-Practice Bridge**: Compile-time static registries in `src/config/` act as zero-latency local fallbacks; backend `GET /api/v1/config` layers dynamic business overrides (feature flags, multipliers, limits) at runtime without rebuilding UI. |
| **Container vs. Presentational** | Smart Pages vs. Dumb Widgets (`src/app/` vs `src/components/`) | **Separation of Concerns**: Page containers manage data fetching, URL query params, and domain service calls; dumb presentational components receive pure typed props and emit events with zero side-effects. |
| **Policy Guard / Access Shield** | PBAC Security Layer (`RbacAccessShield`, `PermissionGate`) | **Declarative Capability Gating**: Views and action buttons are gated by atomic permissions (`Permissions.BOOK_SEATS`, `Permissions.ADMIN_ACCESS`) via `rbacPolicyEngine.hasPermission()`, never hardcoded role string conditionals (`role === 'ADMIN'`). |
| **Compound Component** | Modals, Dropdowns & Tab Suites | Components like `<Modal>`, `<SegmentedControl>`, and `<TheatricalCard>` use composable subcomponents (`Modal.Header`, `Modal.Body`, `Modal.Footer`) to prevent monolithic 50-prop components. |
| **Headless State Machine / Custom Hooks** | Business State (`useConcessionsCart`, `useSeatLock`, `useTicketQuote`, `useCheckoutKey`, `useRemoteConfig`) | Complex multi-step flows (seat locking timers, cart calculations, audio chimes) are extracted into pure custom hooks, keeping JSX lean and focused on rendering. |
| **Observer & Teardown** | Reactive Pub-Sub (`EventSource`, WebSockets) | **Clean Unmount Hygiene**: Every SSE connection (`/stream`) and WebSocket listener must register an explicit teardown inside `useEffect(() => { ... return () => eventSource.close(); }, [])` to prevent connection leaks across page transitions. |

---

## 4. Config-Driven Architecture & The Remote Config Pattern

### 4.1 SSOT vs Presentation Boundary

To minimize future code changes, clearly separate **Business Rules (Backend/DB SSOT)** from **Presentation Tokens (Frontend Client)**:

```
┌────────────────────────────────────────────────────────┐
│     BACKEND & DATABASE (PostgreSQL / Redis SSOT)       │
│  - User permissions & active roles                     │
│  - Base pricing, yield multipliers, format uplifts     │
│  - Seat numbers, rows, and physical tiers              │
│  - F&B menu catalog, prices, and live inStock flags    │
│  - Order statuses & digital ticket HMAC signatures     │
│  - Feature flags & circuit breaker simulation modes    │
└──────────────────────────┬─────────────────────────────┘
                           │ Served via REST & SSE APIs
┌──────────────────────────▼─────────────────────────────┐
│           FRONTEND CLIENT (src/config/)                │
│  - Page route metadata, titles, subtitles, breadcrumbs │
│  - Visual design tokens (Tailwind classes, glow, text) │
│  - Lucide icon mappings and emoji avatars              │
│  - Form validation masks & currency symbol placements  │
│  - Client-side PBAC visibility filters                 │
└────────────────────────────────────────────────────────┘
```

### Golden Rule:
- **Never put money, permissions, pricing calculations, or seat numbers in frontend hardcoded arrays.**
- **Example: seats.** The `seats` and `seat_tiers` tables decide which seats exist, their tier, price and view rank. Java reads them through `SeatPlan`, and the UI draws what `/api/v1/tickets/seats` returns. The UI owns only the tier colours.
- **Never put Tailwind CSS strings, icon SVGs, or client layout flags in PostgreSQL tables.**

### 4.2 The Best-Practice Bridge: The Remote Config Pattern

CineMind implements the **Remote Config Pattern** as the authoritative runtime bridge connecting backend database SSOT with frontend config registries:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   POSTGRESQL SSOT (system_configs)                     │
│  config_key          config_value           category     data_type     │
│  features.in_seat    "true"                 FEATURE      BOOLEAN       │
│  pricing.surge_mult  "1.15"                 PRICING      NUMBER        │
│  wallet.presets      "[25, 50, 100, 250]"   FINTECH      JSON          │
│  concessions.tenders "[20, 50, 100]"        FNB          JSON          │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Cached in Redis (cinemind:config:all)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│             BACKEND: GET /api/v1/config (RemoteConfigService)          │
│  - Consolidates dynamic parameters into a typed dictionary             │
│  - PUT /api/v1/config/{key} allows Admins to tune circuit parameters   │
│    live with zero server restarts or redeployments                     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Cache-Control: public, max-age=60, SWR=300
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│            FRONTEND: RemoteConfigBridge (src/services/remoteConfig)    │
│  1. Instant Boot: Initialized with local src/config/ static fallbacks  │
│  2. Background Hydration: Fetches GET /api/v1/config on mount (SWR)    │
│  3. Seamless Override: Overwrites local defaults with live DB configs   │
│  4. Reactive Access: useRemoteConfig() hook & typed helper accessors   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Permission-Set Access Control (PBAC / RBAC)

CineMind uses a **declarative Permission-Set Based Access Control (PBAC)** model. Features and routes are governed by **atomic capabilities (permissions)** rather than coarse, brittle role strings.

### Canonical Permissions
- **Public & Patron**: `VIEW_MOVIES`, `VIEW_SHOWTIMES`, `BOOK_SEATS`, `ORDER_FNB`, `VIEW_TICKETS`, `VIP_RECLINER_ACCESS`, `HEATED_SEATS`, `IN_SEAT_DELIVERY`, `AGENT_ORCHESTRATE`.
- **Floor Staff & Ushers**: `SCAN_GATE_PASS`, `OVERRIDE_TURNSTILE`, `DISPATCH_FNB_ORDER`, `WAYFINDER_GUIDE`.
- **Management & Box Office**: `MANAGE_THEATRE`, `MANAGE_FNB_MENU`, `VIEW_BOX_OFFICE`, `DYNAMIC_YIELD_SURGE`, `CATALOG_MUTATE`, `MANAGE_RBAC`, `ADMIN_ACCESS`.
- **Engineering & APM**: `APM_TRACES`, `LLMOPS_TELEMETRY`, `RAG_INGESTION`.

### Policy
- **Check permissions, not roles.** A role is only a named set of permissions. `requireRole` is for the few rules about the role itself.
- Identity comes from the server-side session and nothing else: see [Security](#8-security).
- Hiding a button is a convenience. The server check is the protection, and both are required.
- A person's own records need an ownership check too. Answer 404, not 403, for someone else's ticket, so ids cannot be probed.

### Enforcement Directives
- **Backend Controllers**:
  ```java
  UserProfile caller = authService.requireAuthenticated();
  UserProfile staff = authService.requirePermission("SCAN_GATE_PASS");
  ticketService.cancel(caller, ticketId); // services take the caller and check ownership
  ```
- **Frontend Components**:
  ```tsx
  // Conditional UI Rendering
  <PermissionGate permission={Permissions.MANAGE_FNB_MENU}>
    <StockToggleModal />
  </PermissionGate>

  // Route & Component Protection
  if (!rbacPolicyEngine.hasPermission(currentUser, Permissions.ADMIN_ACCESS)) {
    return <RbacAccessShield requiredPermissions={[Permissions.ADMIN_ACCESS]} />;
  }
  ```

---

## 6. Zero Hardcoded Data Policy

1. **Zero Mock / Seed Arrays in Code**:
   - Never embed hardcoded seed fixtures, mock collections, or dummy data arrays in Java service classes, controllers, or React UI pages (`List.of(...)`, `seedInitial...`).
   - Catalog items, movies, menus, and user profiles must reside strictly in PostgreSQL or be ingested dynamically via documented REST endpoints.
2. **Parameterized SQL**:
   - Values from outside the query are always parameters (`?` or `:namedParam`), never concatenated. Fixed states such as `status = 'PENDING'` may be written out.
3. **Zero Inline DDL in Java Application Code**:
   - Never execute DDL statements (`CREATE TABLE`, `ALTER TABLE`) via inline `jdbcTemplate.execute(...)` inside Java services.
   - All schema changes are new Flyway migrations: see [section 11](#11-testing-migrations--scripts).

---

## 7. Concurrency, Transactions & Zero Dual-Write

1. **Single Source of Truth (SSOT)**:
   - When persistent storage (PostgreSQL, Redis) is enabled, it is the sole authoritative state. Caches are copies: they may be empty or stale without causing a wrong charge, seat, or permission.
2. **Zero Dual-Write Anti-Pattern**:
   - **Never dual-write** to both a database (`JdbcTemplate` / JPA) and an ad-hoc local heap collection (`ConcurrentHashMap`, `ArrayList`).
   - Dual-writing causes distributed cache incoherence across multi-instance cloud containers and thread race conditions.
3. **Spring `@Transactional` Demarcation**:
   - All mutating business operations (`create*`, `update*`, `delete*`, and bulk ingestion pipelines) must be explicitly demarcated with `@Transactional`. Evict caches and publish events with `AfterCommit`, or others will see data that is then rolled back.
4. **Distributed Caching Standards**:
   - If caching is required for performance, use Redis with explicit TTLs and cache invalidation policies (`@Cacheable`, `@CacheEvict`), never uncoordinated local JVM memory. Small, bounded, per-server copies are fine where staleness is harmless (`LlmOpsCacheManager`).
5. **Let the database decide races**:
   - Seats are protected by a primary key, balances by a row lock or a conditional `UPDATE`. "Check, then write" in Java is a bug even inside a transaction.

---

## 8. Security

1. **Default deny.** `SecurityConfig` refuses every path that is not on its public list. Adding to that list needs a reason in the review.
2. **Identity lives on the server.** Sign-in sets an HttpOnly cookie. Never trust a role, user id, or permission from a header, query parameter, body, WebSocket message, or `localStorage`. Roles are read again on every request.
3. **Demo persona switching** exists only when `DEMO_PERSONAS_ENABLED=true`, and never on a hosted deployment.
4. **Secrets come from the environment.** No working default in code or YAML: a missing secret stops the start. Add new ones to `.env.example` without a value.
5. **A leaked secret is rotated, not deleted.** Git keeps history, so removing the line does not undo the leak.
6. **Do not put credentials in URLs** or logs. Error responses never contain exception text or SQL.
7. **Text sent to a model** is the version returned by `PromptGuardService`, with card numbers removed. Model output is untrusted: it never decides a price, a permission, or a purchase.

## 9. Money, Checkout & API Contracts

1. **The server sets every price.** Requests carry ids and quantities. An amount sent by a client is ignored, or rejected.
2. **`BigDecimal` in Java, `NUMERIC(12,2)` in PostgreSQL.** Never `double`. Round each line to cents, then add.
3. **Everything that moves money requires an `Idempotency-Key`.** The same key and body return the first result; the same key with another body is an error. Clients keep one key per checkout and reuse it on retry.
4. **Charge and deliver in one server call.** Two calls (pay, then issue) lose money when the second fails.
5. **Refund to the original payment method**, and only the amount that was paid.
6. **GET never changes anything.** Browsers repeat GETs and reconnect event streams on their own.
7. **Typed requests.** Use records with validation instead of `Map<String, Object>`.
8. **One error shape**, from `ApiErrorHandler`: `{status, error, message}`. Throw `ApiException` for expected failures. Do not catch an exception to return an empty list: "no data" and "the database is down" are different answers.

## 10. Honest Output

- Never invent a number, score, quote, or trend. What cannot be measured is `null`, and the UI hides it.
- Never report success for work that was not done. Simulated parts (card payments, email) say so in the code and the README.
- When a model or provider is down, say that it is unavailable. Do not show a canned answer as if it were real, and do not cache the outage message.
- The README lists what the code does today. Plans go into an issue.

## 11. Testing, Migrations & Scripts

1. **Write the failing test first**, see it fail for the expected reason, then fix the code. Every bug fix gets a test.
2. **Test through HTTP with real PostgreSQL and Redis** (`IntegrationTest`, Testcontainers). Mock only what is outside the system. `assertTrue(true)` and tests of mocks are not tests.
3. **Cover the unhappy path** of anything that touches money or access: not signed in, wrong person, repeated, at the same time, and rolled back.
4. **Migrations are append-only.** Add `V<n>__<what>.sql` in `db/migration`; never edit one that has been pushed.
5. **Scripts that change data** use `scripts/lib/db.cjs`: a dry run unless `--apply --confirm-host=<host>` names the database to change.
6. **A fresh clone must build** with `mvn test`, with nothing preinstalled in `~/.m2`.

## 12. Quality Gates & UI Checklist

```bash
./.agents/skills/code-review/scripts/verify-all.sh
```

| Check | How |
| :--- | :--- |
| Secrets | `scan-secrets.sh` reads every tracked and new file |
| Source rules | no `instanceof` in strategies, raw `fetch` in pages, DDL or seeds in Java, identity headers, or `double` money |
| Released migrations | unchanged since `origin/master` |
| Backend | `mvn test` for every module |
| Frontend | type check, lint, unit tests |
| End to end | `scripts/run-e2e.sh` starts the API on throwaway databases and runs `test-suite.mjs` |

GitHub Actions (`.github/workflows/ci.yml`) runs the tests and the secret scan on every push and pull request, and builds the UI.
Do not write test counts into documents: they are out of date with the next commit.

### Frontend checklist

Every frontend change across `ai-assistant-ui/src/app` and `ai-assistant-ui/src/components` must pass this verification:

- [ ] **1. Zero Inline `fetch()`**: All network calls import strongly-typed domain services from `@/services` (`apiClient`, `authService`, `ticketService`, `walletService`, `concessionsService`).
- [ ] **2. Zero Hardcoded Business Data**: Money calculations, seat numbers, auditoriums, and user personas must originate from database APIs or `RemoteConfigBridge`, not inline array constants.
- [ ] **3. Strict Config-Driven Presentation**: Page metadata, breadcrumbs, icons, badge colors, and category filters must consume `src/config/` registries.
- [ ] **4. Zero Button Sprawl (Responsive Layouts)**: Multi-item selectors (e.g., active passes, category chips) must use compact dropdowns, segmented controls, or pagination—never wrap dozens of pill buttons across 6 rows.
- [ ] **5. PBAC Capability Gating**: All restricted buttons and tabs use `rbacPolicyEngine.hasPermission()` or `<PermissionGate />`.
- [ ] **6. Strict TypeScript Verification**: No arbitrary `any` casting for domain entities. `cd ai-assistant-ui && ./node_modules/.bin/tsc --noEmit` must pass with 0 errors.
- [ ] **7. Reactive Teardown**: All `setInterval`, `EventSource`, and `WebSocket` instances are closed on unmount (`return () => eventSource.close()`).
- [ ] **8. Failures look like failures**: A success message appears only after the server confirmed it. On an error, keep the previous state and show why.
- [ ] **9. Money from the server**: The UI shows quotes and receipts returned by the API and never adds up a price itself.
- [ ] **10. Accessible**: Dialogs use the shared `Modal`, inputs have labels, icon-only buttons have `aria-label`, and everything works from the keyboard.
- [ ] **11. Small pages**: Move state into hooks and sections into components before a page passes about 500 lines.

---

### Mandatory Dual Branch Push
Both `master` and `main` branches must remain in exact synchronization:
```bash
git push origin master && git push origin master:main
```
