---
name: korinish
description: Look at pages of this site - desktop and phone, Uzbek and Russian - in one picture, with console errors and overflow reported as text. Use after any visible change and when the owner says "korinishini tekshir", "sahifani ko'rsat" or "покажи страницу".
argument-hint: "[pages]"
---

```sh
npm run -s shots -- home app app/pos app/customers/{customer} app/agreements/{agreement}
```

- Name only the pages the change touches. `home` is the landing page, `app` the start page of a synthetic store the script creates and keeps in the development database. Records: `{agreement}`, `{customer}`, `{product}`, `{sale}`. No leading slash.
- It starts the development server if none runs. The local database must be up (`npm run db:local -- start`; in the cloud, `scripts/cloud-setup.sh`).
- Read the printed lines first. `!` marks a console error or a page wider than the screen: fix those before looking at pictures.
- Open a picture (`.local/shots/<page>.png`: desktop uz, desktop ru, phone uz, phone ru) once per change, not after every edit. Look for cut text, wrapped buttons, unreadable contrast and untranslated words.
- It shows a page at rest. A dialog, an open form or an animation needs a real browser.
- Attach the picture to the report when the owner should see the change.
