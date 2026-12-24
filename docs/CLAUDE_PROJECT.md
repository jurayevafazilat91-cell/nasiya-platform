# Claude Project "Nasiya-platform"

How this repository is used from a Claude Project (claude.ai/code → Projects). Threads clone the default branch `platform/foundation` from GitHub, so **what is pushed is what the project knows**; nothing has to be uploaded by hand. Never upload `.env.local` or `.local/` (passwords, database files). `node_modules`, `.next` and `graphify-out` are rebuilt by `scripts/cloud-setup.sh`.

## Settings

| Setting | Value |
|---|---|
| Repositories in every thread | `jurayevafazilat91-cell/nasiya-platform` |
| Cloud environment | Default (no variables, secrets or setup script needed) |
| Your computer | the local `onlineshop` folder, for tasks that need the local database |
| Initial goal | Nasiya Platform’ni sinov (demo) holatidan haqiqiy doʻkonlar ishlatadigan pilotgacha olib chiqish |

## Project instructions

Paste into **Project settings → General → Project instructions**. Rules about the code stay in `CLAUDE.md`.

```text
This project develops Nasiya Platform: installment sales and debt tracking for electronics stores in Uzbekistan. One store has one seller who can do everything. The code is in the nasiya-platform repository.

Language
- Talk to the owner in Uzbek (Latin), in plain words. Code, identifiers, commits and technical docs are in English. Interface text goes to both messages/uz.json and messages/ru.json.

Start
- Follow CLAUDE.md; in a cloud thread begin with its "Cloud threads" section.
- Before changing behaviour read docs/DECISIONS.md (start at D-029, the latest model) and the matching section of docs/USER_FLOWS.md. docs/DATA_MODEL.md describes the tables, docs/SECURITY.md the tenant isolation.

Work
- Branch from platform/foundation. One task, one pull request to platform/foundation. Keep the change as small as the task allows and add no dependency without asking.
- Money is bigint soʻm and is computed on the server only. Tenant data is read only through withContext()/inTenant(). Payments and the audit log are corrected with new records, never edited or deleted.
- A new table needs forced RLS and grants for nasiya_app in the same migration.
- Synthetic data only, in tests and screenshots too. The repository is public: no real names, phone numbers, e-mails or secrets.

Before calling work done
- Run npm run lint, npm run typecheck, npm test and npm run build, and paste the summary lines.
- For a visible change open the page in a browser at desktop and phone width, in uz and ru, and attach a screenshot.
- Say what was not checked.

Ask the owner first
- Merging, deploying to Render, changing CI, deleting data or files, a migration the previous build cannot run on, anything that costs money.
- If something you need is missing (access, a secret, a decision), say exactly what in your first message and stop. Do not guess.
```

## Good first messages

- "docs/RISKS_AND_OPEN_QUESTIONS.md dagi ochiq savollarni oʻqib, pilotgacha nima qolganini tartib bilan yozib ber. Hech narsani oʻzgartirma."
- "Mijoz kartasida … xatosi bor (rasm ilova qilingan). Sababini top, test yoz va tuzat."
- "Har dushanba npm audit va CI holatini tekshirib, qisqa hisobot ber." (scheduled task)
