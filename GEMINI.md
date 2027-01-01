# CineMind Project Rules

Read [DEVELOPMENT.md](DEVELOPMENT.md) before changing code. It is the only rulebook; do not copy its rules into this file.

The rules broken most often:

1. **Identity comes from the server session.** Never from a header, a request field, or `localStorage`. New endpoints are private by default.
2. **The server sets prices.** Money is `BigDecimal` and `NUMERIC`, and every payment requires an `Idempotency-Key`.
3. **Never invent data or report success for work that was not done.**
4. **Test first**, against real PostgreSQL and Redis.
5. **No secrets in git.** If one gets in, rotate it.

Before every commit or push, use the `code-review` skill and run:

```bash
./.agents/skills/code-review/scripts/verify-all.sh
```

Push both branches together: `git push origin master && git push origin master:main`
