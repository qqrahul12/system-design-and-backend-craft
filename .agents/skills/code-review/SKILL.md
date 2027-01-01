---
name: code-review
description: >-
  Pre-push review for CineMind. Checks the diff against DEVELOPMENT.md (access control, money and
  checkout, concurrency, honest output, tests, migrations) and runs the automated gates.
  Always run this skill before pushing code.
---

# CineMind Code Review

The rules are in [DEVELOPMENT.md](../../../DEVELOPMENT.md). This skill is the procedure for checking them.

## 1. Run the gates

```bash
./.agents/skills/code-review/scripts/verify-all.sh
```

A failure stops the push. Do not skip, weaken, or comment out a check to get past it.

## 2. Review what a script cannot judge

Read the whole diff and answer each question with a file and line.

| Ask | Section |
| :--- | :--- |
| Who can call this endpoint? Which line checks it, and whose records can they reach? | 5, 8 |
| Does any id, role, price, or total come from the client and get trusted? | 8, 9 |
| What happens if this runs twice, or twice at the same moment? | 7, 9 |
| If step 3 of 4 fails, is anything charged, sent, or cached that should not be? | 7, 9 |
| Can it show a number, a success message, or an answer that is not true? | 10 |
| Which test fails if this change is reverted? | 11 |
| Does a schema change work on a database that already has data? | 11 |
| Is there a simpler way to do this? | 2 |

## 3. Report

List problems by severity, each with the file, the line, and what goes wrong. Say what you did not check.

## 4. Push

Only when the user asks. Keep both branches the same:

```bash
git push origin master && git push origin master:main
```
