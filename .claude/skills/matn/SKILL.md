---
name: matn
description: Add, change, find or remove interface text in Uzbek and Russian together. Use for any text the user sees in this site, for a new key in messages/uz.json and messages/ru.json, and when the owner asks to change a word or label.
---

Never open `messages/uz.json` or `messages/ru.json` whole: together they are 70 KB.

```sh
npm run -s i18n -- get "mijoz"                    # finds by key or by text in either language
npm run -s i18n -- set customers.note "Izoh" "Примечание"   # several: key uz ru key uz ru
npm run -s i18n -- rm customers.note
```

- Look for an existing text first; reuse it when the meaning is the same.
- The key is `<page group>.<name>`, like its neighbours. Refusals from services live in `errors`.
- Uzbek is Latin with ʻ in oʻ and gʻ and ʼ elsewhere (the script refuses `'`). Plain words a shop seller uses; address the reader as "siz". Russian: "вы", equally plain.
- Placeholders such as `{count}` must be the same in both languages.
- Before removing a key search the code for it: `rg '"note"' app components`.
- A label that got longer can break the phone layout: check it with the skill `korinish`.
