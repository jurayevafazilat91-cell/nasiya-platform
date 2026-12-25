---
name: chiqar
description: Release finished work of this repository - check, commit, pull request, CI, merge, deploy, verify the live site. Use when work is done and its checks pass, and when the owner says "chiqar", "push qil", "deploy qil" or "push и deploy".
---

The owner decided on 2026-12-25: when the checks pass, merge and deploy without asking.

**Stop and ask first** when the change deletes or rewrites data (in `db/migrations`: DROP, DELETE, TRUNCATE, a column type change), cannot run next to the previous build, costs money, needs a new secret or access, or changes CI, branch protection or repository settings.

1. **Check.** Run the skill `tekshir` for a push. Anything red: fix it, do not go on.
2. **Commit.** Never on `platform/foundation`: make a branch `claude/<topic>`. Look at `git status` and the diff; no secrets, real names or phone numbers (the repository is public). Conventional Commits, in English.
3. **Pull request** to `platform/foundation` with `gh pr create`: what changed and why, how it was checked.
4. **CI.** `gh pr checks --watch --required`; the Graphify review is advice and is not waited for. Red: read the failing step with `gh run view --log-failed`, fix, push again. Never merge over a red or missing check.
5. **Merge.** `gh pr merge --squash --delete-branch`.
6. **Deploy.** A merge that changes only documents or `.claude/` needs no deploy. Otherwise follow "Release" in docs/DEPLOYMENT_AND_OPERATIONS.md.
7. **Verify the live site**: the changed page answers and shows the change, and there is no error in the log since the deploy. If it is broken, redeploy the previous version first, then look for the cause.
8. **Report in Uzbek**, short: what is live now, the address, what was checked and what was not.
