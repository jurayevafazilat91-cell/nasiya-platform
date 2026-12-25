---
name: tekshir
description: Check the code of this repository (lint, typecheck, tests, build) with a short result. Use before calling any work done, before a push, and when the owner says "tekshir", "testlarni ishlat" or "проверь".
argument-hint: "[quick]"
---

1. Pick the depth by the change:
   - Only documents: nothing to run; check that links point to existing files.
   - Code, while still working: `npm run check -- --quick` (lint, typecheck, tests).
   - Before a push: `npm run check` (adds the build). In a cloud thread prefix `PATH=/opt/node24/bin:$PATH`.
   - A visible change: also `npm run shots -- <pages>` (skill `korinish`).
   - Money, access rules or the database: also read the matching invariants in docs/TEST_PLAN.md and make sure a test covers the change.
2. It prints one line per step and details only for a failure. Fix the cause and run again. Never skip, weaken or delete a test to make it pass.
3. Report the printed lines as they are, and say what was not checked.
