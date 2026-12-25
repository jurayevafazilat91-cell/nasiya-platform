import { randomUUID } from "node:crypto";
import type { Duplex } from "node:stream";
import { connect } from "node:tls";

export type Email = { to: string; subject: string; text: string; html?: string };

const base64 = (s: string) => Buffer.from(s).toString("base64");
const part = (type: string, content: string) => [`Content-Type: text/${type}; charset=utf-8`, "Content-Transfer-Encoding: base64", "", ...(base64(content).match(/.{1,76}/g) ?? [])];

// Subject and body travel as base64: any alphabet, no line too long, no line that starts with a dot.
export function mimeMessage(from: string, { to, subject, text, html }: Email) {
  // An encoded word may have 75 characters: 11 letters of up to 4 bytes fit.
  const words = (subject.match(/.{1,11}/gsu) ?? []).map((piece) => `=?UTF-8?B?${base64(piece)}?=`);
  // Not a base64 letter, so it cannot appear inside a part.
  const line = `--_${randomUUID()}`;
  return [
    `From: Nasiya Platform <${from}>`,
    `To: <${to}>`,
    `Subject: ${words.join("\r\n ")}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${randomUUID()}@${from.split("@")[1]}>`,
    "Auto-Submitted: auto-generated",
    "MIME-Version: 1.0",
    ...(html ? [`Content-Type: multipart/alternative;\r\n boundary="${line.slice(2)}"`, "", line, ...part("plain", text), line, ...part("html", html), `${line}--`] : part("plain", text)),
  ].join("\r\n");
}

// One message over a connection that is already encrypted (port 465). Errors carry the server's code
// only: its text may repeat the address.
export async function sendSmtp(socket: Duplex, login: { user: string; password: string }, email: Email) {
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(email.to)) throw new Error("Invalid recipient");
  const incoming = socket[Symbol.asyncIterator]();
  const expect = async (code: string, step: string) => {
    let reply = "";
    // "250-SIZE" continues, "250 OK" is the last line of a reply.
    while (!/^\d{3} .*\r\n/m.test(reply)) {
      const { value, done } = await incoming.next();
      if (done) throw new Error(`SMTP ${step}: connection closed`);
      reply += value.toString();
    }
    if (!reply.startsWith(code)) throw new Error(`SMTP ${step}: ${reply.slice(0, 3)}`);
  };
  const say = (line: string, code: string, step: string) => {
    socket.write(`${line}\r\n`);
    return expect(code, step);
  };
  await expect("220", "greeting");
  await say("EHLO nasiya-platform", "250", "hello");
  await say(`AUTH PLAIN ${base64(`\0${login.user}\0${login.password}`)}`, "235", "sign-in");
  await say(`MAIL FROM:<${login.user}>`, "250", "sender");
  await say(`RCPT TO:<${email.to}>`, "250", "recipient");
  await say("DATA", "354", "data");
  await say(`${mimeMessage(login.user, email)}\r\n.`, "250", "message");
  socket.end("QUIT\r\n");
}

// smtps://user:password@host. The user is also the sender.
// shortcut: true for a mailbox like Gmail; a provider with its own domain (Resend) needs a separate sender.
export async function deliver(address: string, email: Email) {
  const { hostname: host, port, username, password } = new URL(address);
  const socket = connect({ host, port: Number(port) || 465, servername: host });
  socket.setTimeout(20_000, () => socket.destroy(new Error("SMTP: no answer")));
  try {
    await sendSmtp(socket, { user: decodeURIComponent(username), password: decodeURIComponent(password) }, email);
  } finally {
    socket.destroySoon();
  }
}
