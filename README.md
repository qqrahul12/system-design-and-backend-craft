# 🏛️ System Design & Backend Craft

[![Java](https://img.shields.io/badge/Java-21-orange.svg)](https://www.oracle.com/java/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3.4-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![Resilience4j](https://img.shields.io/badge/Resilience4j-2.2.0-blue.svg)](https://resilience4j.readme.io/)
[![CI](https://github.com/qqrahul12/system-design-and-backend-craft/actions/workflows/ci.yml/badge.svg)](https://github.com/qqrahul12/system-design-and-backend-craft/actions/workflows/ci.yml)

Welcome to **System Design & Backend Craft** by **Rahul Jain** ([@qqrahul12](https://github.com/qqrahul12)).

This repository is a learning project: **system design** guides, **low-level design** implementations, and Java 21 / Spring Boot 3 services. The main one is CineMind, a cinema platform with booking, payments, and AI assistants. Card payments and emails are simulated.

---

## 🎯 Featured Microservices & System Components

| Module | What it does today |
| :--- | :--- |
| 🧠 **`ai-assistant-service`** & 💻 **`ai-assistant-ui`** | **CineMind** (Spring Boot, Spring AI, PostgreSQL, Redis, Next.js 14): seat booking with holds and idempotent checkout, wallet, food orders, bill splitting, promo rules, and staff dashboards. AI chat on Gemini with Groq as fallback, RAG with citations, an MCP tool endpoint, a booking agent, a prompt firewall, and response caching. |
| 🎬 **`movie-booking-service`** | Seat holds with expiry (optimistic, pessimistic, or optional Redisson locking), idempotent checkout through `payment-service` with a circuit breaker, and a per-IP token-bucket rate limiter. No booking REST API yet. |
| 💳 **`payment-service`** | A charge endpoint with idempotency keys (in memory) and a circuit breaker over a simulated gateway. |
| 🏷️ **`promo-service`** | Multi-tenant promotions: JSON rule trees, a stacking resolver, and in-memory reserve/commit/release with expiring holds. No authentication. |
| ⚡ **`cache`** | A hand-written LRU cache with optional expiry, a Caffeine adapter, and decorators. |
| 💸 **`SplitMoney`** | Group expense splitting with sign-in and cent-exact shares (Spring Boot, PostgreSQL, Next.js). |
| 💬 **`Chat`** | A single chat room over STOMP/WebSocket, without history. |
| 🛵 **`food-chain-service`** | An order endpoint with row-locked stock and server-side pricing, on in-memory H2. |
| 🌤️ **`weather-service`** | An OpenWeather forecast client. Needs `OPENWEATHER_API_KEY`. |
| 📁 **`file-manager`** | A console tool that lists, creates, and deletes directories. |
| 👔 **`employee-manager`** | JPA entities for companies, employees, and salaries. No API. |
| 🎲 **`dice`** | A console dice roller. |
| 📝 **`learn`** | Practice code: trees, strings, sudoku, and a small JPA model. |

---

## 📚 System Design Learning Hub (`.learn/.docs/`)

This repository includes a library of 21 architectural reference guides:

| # | Architectural Guide | Key Concepts Covered | Link |
| :- | :--- | :--- | :--- |
| **01** | **Distributed Caching & Decorator Pattern** | Hand-crafted LRU, Sentinel Nodes, Caffeine Adapter, Decorator Pattern | [`01_concurrency_and_lru_cache.md`](.learn/.docs/01_concurrency_and_lru_cache.md) |
| **02** | **High Concurrency & Flash Sales** | Redis Lua, Pessimistic (`FOR UPDATE`), `@Version`, Redisson Locks | [`02_high_concurrency_and_flash_sales.md`](.learn/.docs/02_high_concurrency_and_flash_sales.md) |
| **03** | **Multi-Threading & Async Architecture** | ThreadPoolExecutor, Virtual Threads (Loom), `CompletableFuture` | [`03_multithreading_and_async_architecture.md`](.learn/.docs/03_multithreading_and_async_architecture.md) |
| **04** | **API Rate Limiting & Throttling** | Token Bucket Algorithm, Spring `OncePerRequestFilter`, HTTP `429` | [`04_api_rate_limiting_and_throttling.md`](.learn/.docs/04_api_rate_limiting_and_throttling.md) |
| **05** | **DropBox & Cloud File Storage** | 4MB Chunking, SHA-256 Deduplication, Delta Sync Engine | [`05_dropbox_and_cloud_storage_design.md`](.learn/.docs/05_dropbox_and_cloud_storage_design.md) |
| **06** | **Real-Time Driver Tracking** | Geohash vs QuadTree vs Uber H3, Kafka Ingestion, Map Matching | [`06_delivery_tracking_system_design.md`](.learn/.docs/06_delivery_tracking_system_design.md) |
| **07** | **Resiliency & Fault Tolerance** | Resilience4j Circuit Breakers (`CLOSED`, `OPEN`, `HALF_OPEN`), Fallbacks | [`07_resiliency_and_circuit_breakers.md`](.learn/.docs/07_resiliency_and_circuit_breakers.md) |
| **08** | **Event-Driven Architecture & Pub-Sub** | Point-to-Point Message Queues (SQS) vs Pub-Sub Fan-Out (Kafka) | [`08_event_driven_architecture_and_sagas.md`](.learn/.docs/08_event_driven_architecture_and_sagas.md) |
| **09** | **Consistent Hashing & DHT** | Virtual Nodes, 128-bit Ring Partitioning, Minimized Re-sharding | [`09_consistent_hashing_and_dht.md`](.learn/.docs/09_consistent_hashing_and_dht.md) |
| **10** | **Database Sharding & Storage Engines** | InnoDB B+ Trees vs Cassandra LSM Trees (MemTable $\rightarrow$ SSTable) | [`10_database_sharding_and_storage_engines.md`](.learn/.docs/10_database_sharding_and_storage_engines.md) |
| **11** | **Load Balancing & Edge Caching** | L4 (TCP/UDP) vs L7 (HTTP) Load Balancing, NGINX, Envoy | [`11_load_balancing_proxies_and_cdn.md`](.learn/.docs/11_load_balancing_proxies_and_cdn.md) |
| **12** | **CAP Theorem & PACELC Theorem** | Strong vs Eventual Consistency, Latency vs Consistency Tradeoffs | [`12_cap_and_pacelc_theorems.md`](.learn/.docs/12_cap_and_pacelc_theorems.md) |
| **13** | **Bit Manipulation & Math Problems** | Bitwise Addition (`a ^ b`, `(a & b) << 1`), Digit Product Divisibility | [`13_dsa_bit_manipulation_and_math_problems.md`](.learn/.docs/13_dsa_bit_manipulation_and_math_problems.md) |
| **14** | **Audit Logging & S3 Glacier Archival** | Logback Async, Vector Sidecar, OpenObserve, S3 Glacier Lifecycle | [`14_audit_logging_openobserve_and_s3_glacier_archival.md`](.learn/.docs/14_audit_logging_openobserve_and_s3_glacier_archival.md) |
| **15** | **Payment Atomicity & Idempotency** | `Idempotency-Key` Header, Pre-Auth Hold & Capture, Transactional Outbox | [`15_payment_transaction_atomicity_and_idempotency.md`](.learn/.docs/15_payment_transaction_atomicity_and_idempotency.md) |
| **16** | **Real-World System Architectures** | Facebook Haystack/TAO, Amazon Dynamo, Twitter Snowflake/Fan-out, WhatsApp | [`16_real_world_system_architectures_case_studies.md`](.learn/.docs/16_real_world_system_architectures_case_studies.md) |
| **17** | **Back-of-the-Envelope Estimation** | Jeff Dean Latency Numbers, Powers of 2, SLA Availability Nines | [`17_back_of_the_envelope_estimation_and_latency_numbers.md`](.learn/.docs/17_back_of_the_envelope_estimation_and_latency_numbers.md) |
| **18** | **The 4-Step System Design Framework** | Scope Clarification, Blueprint, Architectural Deep Dive, Bottlenecks | [`18_system_design_interview_4_step_framework.md`](.learn/.docs/18_system_design_interview_4_step_framework.md) |
| **19** | **Structured Logging & Context Tracing (MDC)** | SLF4J, Logback, Thread-Local MDC, JSON Aggregation, Distributed Tracing | [`19_structured_application_logging_and_mdc.md`](.learn/.docs/19_structured_application_logging_and_mdc.md) |
| **20** | **Rate Limiter Design** | Token Bucket Algorithm, Leaky Bucket, Sliding Window Counter | [`20_design_a_rate_limiter_deep_dive.md`](.learn/.docs/20_design_a_rate_limiter_deep_dive.md) |
| **21** | **Enterprise Generative AI, RAG, MCP & LLMOps** | Vector Embeddings, Cosine Similarity, Model Context Protocol (MCP), Prompt Guard Firewall, SHA-256 Response Caching | [`21_enterprise_generative_ai_rag_mcp_and_llmops.md`](.learn/.docs/21_enterprise_generative_ai_rag_mcp_and_llmops.md) |

---

## ⚡ Getting Started

You need **Java 21**, **Maven 3.8+**, and **Docker** (the tests start PostgreSQL and Redis themselves). The UI needs **Node 20** and **pnpm**.

```bash
git clone https://github.com/qqrahul12/system-design-and-backend-craft.git
cd system-design-and-backend-craft
mvn test
```

### Run CineMind

```bash
cp .env.example .env      # set TICKET_HMAC_SECRET: openssl rand -hex 32
./start-ai.sh             # API on :8080, with local PostgreSQL and Redis in Docker
```

```bash
cd ai-assistant-ui && pnpm install && pnpm dev   # UI on :3000
```

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` to create an administrator, or `DEMO_PERSONAS_ENABLED=true` to try each role with one click.
AI answers need `GEMINI_API_KEY` or `GROQ_API_KEY`; everything else works without them. A new database has no films: add them as the administrator.

### Put it online

[deploy/README.md](deploy/README.md) runs the whole site on one small server, with HTTPS and daily backups.

### Contribute

Read [DEVELOPMENT.md](DEVELOPMENT.md), and run `./.agents/skills/code-review/scripts/verify-all.sh` before you push.

---

## 👤 Author

**Rahul Jain**
- **GitHub**: [@qqrahul12](https://github.com/qqrahul12)
- **Specialization**: Backend Engineering, Distributed Systems, High Concurrency, Java 21 / Spring Boot
