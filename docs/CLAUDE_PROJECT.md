# Claude Project "Nasiya-platform"

How this repository is used from the owner's Claude Project (claude.ai/code → Projects). A coordinator splits the work into threads; each cloud thread clones the default branch `platform/foundation`, so **what is merged is what the project knows**. Never upload `.env.local` or `.local/` (passwords, database files).

## What a cloud thread loads

| From the repository | In a cloud thread |
|---|---|
| `CLAUDE.md`, skills and agents in `.claude/` | yes |
| Hooks, permissions and `env` in `.claude/settings.json`, `.mcp.json` | no ([docs](https://code.claude.com/docs/en/claude-projects.md)) |

So the hooks in `.claude/hooks/` help on the owner's computer only. For cloud threads the same guarantee comes from CI: `platform/foundation` accepts a pull request only when its checks are green.

## Settings

| Setting | Value |
|---|---|
| General → Coordinator | Sonnet 5.6 |
| General → Threads | Opus 5.6, high. Lighter steps go to the agents in `.claude/agents/` |
| Memory → Initial goal | Nasiya Platform’ni sinov (demo) holatidan haqiqiy doʻkonlar ishlatadigan pilotgacha olib chiqish |
| Environment → Repositories in every thread | `jurayevafazilat91-cell/nasiya-platform` |
| Environment → Cloud environment | Default (no variables, secrets or setup script needed) |
| Environment → Your computer | the local `onlineshop` folder |
| Scheduled task | Monday morning, Sonnet 5.6: site, CI, `npm audit`, database expiry |

## Project instructions

Paste into **Project settings → General → Project instructions**. Rules about the code stay in `CLAUDE.md`.

```text
This project develops Nasiya Platform: installment sales and debt tracking for electronics stores in Uzbekistan. The code is in the nasiya-platform repository.

Owner
- Talk to the owner in Uzbek (Latin), in plain words, briefly. The owner is new to Projects: when a click or a setting is needed, say exactly where it is.
- A big or unclear task: ask 2-4 multiple-choice questions with a recommended answer, then a short plan, then the work. A clear task starts right away.

Coordinator
- Run one thread at a time. One task is one thread; a new task gets a fresh thread, not a follow-up in an old one.
- Answer small questions yourself. Do not start a thread for something that takes one or two steps.
- Match the model to the task. Hard and medium work (money, access, database, new features, unclear bugs): Opus 5.6, high. Light, clearly specified work (text, styling, documents, one test): Sonnet 5.6, high. Lookups and status checks: Haiku 5.5, medium.
- Give a thread the goal, the page or file, and what done looks like. Do not paste documents it can read itself.

Threads
- Start with CLAUDE.md, section "Cloud threads", then docs/CONTEXT.md.
- Finish with the skills tekshir and chiqar: when the checks pass, merge and deploy without asking.
- Always ask first before deleting or rewriting data, anything that costs money, new access or secrets, and changes to CI, branch protection or this project's settings.
- If something you need is missing, say exactly what in your first message and stop. Do not guess.
- Synthetic data only, in tests and screenshots too. The repository is public: no real names, phone numbers, emails or secrets.
- End with what is live now, what was checked, and what was not.

Memory
- Save decisions of the owner and pitfalls that cost time, one line each. Do not save what the repository already says.
```

## Good first messages

What is needed, on which page, and what done looks like:

- "Mijoz kartasida telefon raqami notoʻgʻri koʻrsatilyapti (rasm ilova qilingan). Sababini top, test yoz, tuzat va chiqar."
- "Hisobotlar sahifasiga oylik filtr qoʻsh. Tayyor deganda: oy tanlansa, uchala jadval ham shu oyni koʻrsatadi."
- "Pilotgacha nima qolganini tartib bilan yozib ber. Hech narsani oʻzgartirma."
