import { type AddressInfo, connect, createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { buttonLetter } from "@/server/adapters/letter";
import { sendSmtp } from "@/server/adapters/smtp";

// A mail server that answers like Gmail and records what it was told. `refuse` answers one command with an error.
async function mailServer(refuse?: { command: string; reply: string }) {
  const said: string[] = [];
  const server = createServer((socket) => {
    let data = false;
    let held = "";
    socket.write("220 mx.example ready\r\n");
    socket.on("data", (chunk) => {
      held += chunk;
      while (held.includes("\r\n")) {
        const end = data ? held.indexOf("\r\n.\r\n") : held.indexOf("\r\n");
        if (end < 0) return;
        const line = held.slice(0, end);
        held = held.slice(end + (data ? 5 : 2));
        said.push(line);
        if (refuse && line.startsWith(refuse.command)) socket.write(`${refuse.reply}\r\n`);
        else if (data) socket.write("250 2.0.0 OK\r\n");
        else if (line.startsWith("EHLO")) {
          // A reply of several lines may arrive in pieces.
          socket.write("250-mx.example at your service\r\n250-SIZE 35882577\r\n25");
          setTimeout(() => socket.write("0 AUTH PLAIN\r\n"), 5);
        } else if (line.startsWith("AUTH")) socket.write("235 2.7.0 Accepted\r\n");
        else if (line === "DATA") socket.write("354 Go ahead\r\n");
        else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 2.1.0 OK\r\n");
        data = line === "DATA" && !refuse;
      }
    });
    socket.on("error", () => {});
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const socket = connect((server.address() as AddressInfo).port, "127.0.0.1");
  return { said, socket, close: () => (socket.destroy(), server.close()) };
}

const login = { user: "sender@example.test", password: "abcd efgh" };
const email = { to: "owner@example.test", subject: "Parolni tiklash / Восстановление пароля", text: `Havola:\n.\nСсылка: https://example.test/${"x".repeat(200)}\n` };
const decode = (s: string) => Buffer.from(s, "base64").toString();

describe("SMTP", () => {
  it("signs in and delivers a message in Uzbek and Russian unchanged", async () => {
    const server = await mailServer();
    await sendSmtp(server.socket, login, email);
    server.close();
    const [hello, auth, from, to, data, message] = server.said;
    expect(hello).toMatch(/^EHLO /);
    expect(decode(auth.replace("AUTH PLAIN ", ""))).toBe("\0sender@example.test\0abcd efgh");
    expect([from, to, data]).toEqual(["MAIL FROM:<sender@example.test>", "RCPT TO:<owner@example.test>", "DATA"]);
    const [head, body] = message.split("\r\n\r\n");
    expect(message.split("\r\n").every((line) => line.length <= 78)).toBe(true);
    const words = [...head.matchAll(/=\?UTF-8\?B\?(.*?)\?=/g)];
    expect(words.every(([word]) => word.length <= 75)).toBe(true);
    expect(words.map(([, word]) => decode(word)).join("")).toBe(email.subject);
    expect(decode(body)).toBe(email.text);
  });

  it("sends the plain text first and the button after it", async () => {
    const server = await mailServer();
    const url = "https://example.test/verify?token=a.b-c&callbackURL=%2Fapp";
    const words = { title: "Tasdiqlang", lead: "1 soat", button: 'Bosing "<b>"' };
    const letter = buttonLetter({ uz: words, ru: { ...words, title: "Подтвердите" }, url });
    await sendSmtp(server.socket, login, { ...email, ...letter });
    server.close();
    const message = server.said[5];
    const boundary = /multipart\/alternative;\r\n boundary="(.+)"/.exec(message)![1];
    const [, plain, html, end] = message.split(`--${boundary}`);
    expect(plain).toContain("Content-Type: text/plain");
    expect(html).toContain("Content-Type: text/html");
    expect(end).toBe("--");
    const body = (piece: string) => decode(piece.split("\r\n\r\n")[1]);
    expect(body(plain)).toBe(letter.text);
    expect(body(plain)).toContain(`\n${url}\n`);
    expect(body(html)).toBe(letter.html);
    expect(body(html)).toContain('href="https://example.test/verify?token=a.b-c&amp;callbackURL=%2Fapp"');
    expect(body(html)).not.toContain("<b>");
    expect(message.split("\r\n").every((line) => line.length <= 78)).toBe(true);
  });

  it("reports a refusal by its code, without the address or the password", async () => {
    const server = await mailServer({ command: "RCPT", reply: "550 5.1.1 no such user owner@example.test" });
    await expect(sendSmtp(server.socket, login, email)).rejects.toThrow(/^SMTP recipient: 550$/);
    server.close();
  });

  it("refuses an address that would add commands or headers", async () => {
    const server = await mailServer();
    await expect(sendSmtp(server.socket, login, { ...email, to: "a@example.test>\r\nBcc: <b@example.test" })).rejects.toThrow("Invalid recipient");
    server.close();
    expect(server.said).toEqual([]);
  });
});
