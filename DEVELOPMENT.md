# 🏛️ CineMind Architecture & Engineering Development Guide

> **Authoritative Engineering Standards, Design Patterns, Security Protocols, and Code Quality Directives**

---

## 📑 Table of Contents
1. [Architectural Overview & Core Directives](#1-architectural-overview--core-directives)
2. [SOLID Principles Enforcement](#2-solid-principles-enforcement)
3. [Design Pattern Catalog by Feature](#3-design-pattern-catalog-by-feature)
4. [Config-Driven Architecture & SSOT Boundary](#4-config-driven-architecture--ssot-boundary)
5. [Permission-Set Access Control (PBAC / RBAC)](#5-permission-set-access-control-pbac--rbac)
6. [Zero Hardcoded Data Policy](#6-zero-hardcoded-data-policy)
7. [Concurrency, Transactions & Zero Dual-Write](#7-concurrency-transactions--zero-dual-write)
8. [Automated Quality Verification Gates](#8-automated-quality-verification-gates)

---

## 1. Architectural Overview & Core Directives

CineMind is an AI-native theatrical exhibition, smart reservations, and multi-agent operations platform built on a decoupled full-stack architecture:

- **Backend (`ai-assistant-service`)**: Spring Boot 3.3, Java 21, Spring WebFlux (reactive SSE streams), Spring WebSockets, Spring AI (Gemini 2.0 & Groq Qwen LPUs), Resilience4j Circuit Breakers, HikariCP, and PostgreSQL/Redis.
- **Frontend (`ai-assistant-ui`)**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons.
- **Database (Single Source of Truth)**: PostgreSQL for authoritative transactional persistence; Redis for distributed caching, session tracking, and token revocation.

---

## 2. SOLID Principles Enforcement

Every pull request, commit, and code modification must strictly follow SOLID engineering principles:

### S — Single Responsibility Principle (SRP)
- **Backend Controllers**: Controllers (`AdminController`, `ConcessionsController`, `TicketController`) only handle HTTP request routing, parameter extraction, status codes, and authorization checks. **Zero business calculations or cryptographic operations inside controllers.**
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
- Use Spring `@Autowired` constructor injection targeting interface abstractions.

---

## 3. Design Pattern Catalog by Feature

| Pattern | Target Feature / Component | Implementation Contract |
| :--- | :--- | :--- |
| **Strategy Pattern** | Theatrical Pricing Engine | `PricingStrategy`, `StandardCatalogPricingStrategy`, `ImaxLargeFormatStrategy`, `PricingEngine`. Enforces `supports(format)` and `@Order` priority. |
| **Adapter Pattern** | Polymorphic Payment Gateways | `PaymentGatewayAdapter`, `ResilientCardPaymentAdapter`, `FintechWalletPaymentAdapter`, `PaymentAdapterRegistry`. Unifies diverse third-party APIs into a single execution contract. |
| **Circuit Breaker Pattern** | Remote AI & Fintech Endpoints | Resilience4j circuit breakers wrapping remote LLMs (Google Gemini, Groq) and payment gateways, preventing cascading thread pool exhaustion. |
| **Template Method Pattern** | Transactional Checkout | `OrderProcessor`, `ConcessionOrderProcessor`, `TicketOrderProcessor`. Defines invariant skeleton algorithms while delegating specific steps to subclasses. |
| **Chain of Responsibility** | Defensive Prompt Injection Guard | `PromptSecurityFilter`, `RegexAdversarialFilter`, `LlmSemanticInjectionFilter`, `SecurityFilterChain`. Intercepts adversarial prompts before reaching LLMs. |
| **Specification / Policy** | RBAC / PBAC Policy Engine | `rbacRegistry.ts`, `rbacPolicyEngine.hasPermission()`, `<PermissionGate />`. Evaluates atomic permission sets rather than hardcoded role strings. |
| **Mediator Pattern** | Multi-Agent Swarm Orchestrator | `MultiAgentOrchestratorService`, `CinemaAgent`, `AgentWebSocketHandler`. Coordinates autonomous booking, ticketing, and concierge agents without direct agent-to-agent coupling. |
| **Observer / Pub-Sub** | Real-Time Live Streaming | Spring WebFlux `Flux<ServerSentEvent>`, browser `EventSource`, and WebSockets (`/ws/agents`). Broadcasts live seat locks, kitchen orders, and agent traces. |
| **Memento / Double-Entry Ledger** | Digital Wallet Auditability | `WalletTransaction`. Maintains immutable, historical credit/debit records with balance reconstruction capabilities. |
| **Service Gateway / Facade** | Frontend Network Layer | `ai-assistant-ui/src/services/`. Isolates UI components from raw HTTP details, headers, error unwrapping, and API base URLs. |

---

## 4. Config-Driven Architecture & SSOT Boundary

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
- **Never put Tailwind CSS strings, icon SVGs, or client layout flags in PostgreSQL tables.**

---

## 5. Permission-Set Access Control (PBAC / RBAC)

CineMind uses a **declarative Permission-Set Based Access Control (PBAC)** model. Features and routes are governed by **atomic capabilities (permissions)** rather than coarse, brittle role strings.

### Canonical Permissions
- **Public & Patron**: `VIEW_MOVIES`, `VIEW_SHOWTIMES`, `BOOK_SEATS`, `ORDER_FNB`, `VIEW_TICKETS`, `VIP_RECLINER_ACCESS`, `HEATED_SEATS`, `IN_SEAT_DELIVERY`, `AGENT_ORCHESTRATE`.
- **Floor Staff & Ushers**: `SCAN_GATE_PASS`, `OVERRIDE_TURNSTILE`, `DISPATCH_FNB_ORDER`, `WAYFINDER_GUIDE`.
- **Management & Box Office**: `MANAGE_THEATRE`, `MANAGE_FNB_MENU`, `VIEW_BOX_OFFICE`, `DYNAMIC_YIELD_SURGE`, `CATALOG_MUTATE`, `MANAGE_RBAC`, `ADMIN_ACCESS`.
- **Engineering & APM**: `APM_TRACES`, `LLMOPS_TELEMETRY`, `RAG_INGESTION`.

### Enforcement Directives
- **Backend Controllers**:
  ```java
  authService.requirePermission("ADMIN_ACCESS");
  authService.requirePermission("RAG_INGESTION");
  authService.requirePermission("SCAN_GATE_PASS");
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
2. **Zero Hardcoded Identifiers in SQL Queries**:
   - All SQL queries must be parameterized (`?` or `:namedParam`). Never concatenate literals into query strings (`WHERE id = '...'`).
3. **Zero Inline DDL in Java Application Code**:
   - Never execute DDL statements (`CREATE TABLE`, `ALTER TABLE`) via inline `jdbcTemplate.execute(...)` inside Java services.
   - All schema changes must reside strictly in `schema.sql` or Flyway migration scripts.

---

## 7. Concurrency, Transactions & Zero Dual-Write

1. **Single Source of Truth (SSOT)**:
   - When persistent storage (PostgreSQL, Redis) is enabled, it is the sole authoritative state. All queries must query the database directly.
2. **Zero Dual-Write Anti-Pattern**:
   - **Never dual-write** to both a database (`JdbcTemplate` / JPA) and an ad-hoc local heap collection (`ConcurrentHashMap`, `ArrayList`).
   - Dual-writing causes distributed cache incoherence across multi-instance cloud containers and thread race conditions.
3. **Spring `@Transactional` Demarcation**:
   - All mutating business operations (`create*`, `update*`, `delete*`, and bulk ingestion pipelines) must be explicitly demarcated with `@Transactional`.
4. **Distributed Caching Standards**:
   - If caching is required for performance, use Redis with explicit TTLs and cache invalidation policies (`@Cacheable`, `@CacheEvict`), never uncoordinated local JVM memory.

---

## 8. Automated Quality Verification Gates

Before executing any commit or push, all **7 Pre-Push Quality Gates** must pass with 100% success:

```bash
# Execute Full Pre-Push Verification Suite
./.agents/skills/code-review/scripts/verify-all.sh
```

### Verification Checklist:
1. **Gate 1**: Zero secrets or credentials staged in git diff.
2. **Gate 2A**: Zero `instanceof` downcasts in Strategy/Adapter engines (LSP).
3. **Gate 2B**: Zero raw `fetch()` calls in UI pages (all calls use typed services).
4. **Gate 3**: Concurrency verified (zero dual-write hazards; SSOT enforced).
5. **Gate 4**: Zero hardcoded seed arrays, zero hardcoded SQL literals, zero inline DDL.
6. **Gate 5**: Backend compiles cleanly: `cd ai-assistant-service && mvn test-compile` (0 errors).
7. **Gate 6**: Frontend TypeScript type safety: `cd ai-assistant-ui && tsc --noEmit` (0 errors).
8. **Gate 7**: Automated regression test suite: `./node_bin/node test-suite.mjs` (59/59 tests passing, 100%).

---

### Mandatory Dual Branch Push
Both `master` and `main` branches must remain in exact synchronization:
```bash
git push origin master && git push origin master:main
```
