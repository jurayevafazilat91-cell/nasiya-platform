type Words = { title: string; lead: string; button: string };

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// A letter with one thing to do: a big button in Uzbek and Russian. The plain text is for programs that show no HTML.
// Mail programs drop style sheets, so every style is on its element.
export function buttonLetter({ uz, ru, url }: { uz: Words; ru: Words; url: string }) {
  const p = (text: string, style: string) => `<p style="margin:0 0 8px;${style}">${escape(text)}</p>`;
  return {
    text: `${uz.title}\n${uz.lead}\n\n${ru.title}\n${ru.lead}\n\n${url}\n`,
    html: `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:24px 12px;background:#f3f1f8;font-family:Arial,sans-serif;color:#1c1b22">
<div style="max-width:480px;margin:0 auto;padding:32px 24px;background:#ffffff;border-radius:16px;text-align:center">
${p("Nasiya Platform", "font-size:14px;font-weight:bold;color:#6d40d2")}
${p(uz.title, "font-size:24px;line-height:1.3;font-weight:bold")}
${p(uz.lead, "font-size:16px;line-height:1.5")}
<a href="${escape(url)}" style="display:block;margin:24px 0;padding:16px 20px;background:#6d40d2;border-radius:12px;color:#ffffff;font-size:18px;line-height:1.4;font-weight:bold;text-decoration:none">${escape(uz.button)}<br><span lang="ru" style="font-size:14px;font-weight:normal">${escape(ru.button)}</span></a>
<div lang="ru">${p(ru.title, "font-size:16px;font-weight:bold")}
${p(ru.lead, "font-size:14px;line-height:1.5;color:#55535e")}</div>
</div>
</body></html>
`,
  };
}
