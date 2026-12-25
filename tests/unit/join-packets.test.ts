import { expect, test } from "vitest";
import { joinPackets } from "@/server/join-packets";

function socket() {
  const sent: string[] = [];
  return { sent, stream: { write: (data: Uint8Array) => (sent.push(Buffer.from(data).toString()), true) } as Parameters<typeof joinPackets>[0] };
}

test("packets written between cork and uncork leave as one, in order", () => {
  const { sent, stream } = socket();
  joinPackets(stream);
  stream.write(Buffer.from("begin"));
  stream.cork!();
  for (const part of ["parse ", "bind ", "sync"]) stream.write(Buffer.from(part));
  expect(sent).toEqual(["begin"]);
  stream.uncork!();
  stream.uncork!();
  stream.write(Buffer.from("commit"));
  expect(sent).toEqual(["begin", "parse bind sync", "commit"]);
});

test("a socket that can already join packets is left alone", () => {
  const { stream } = socket();
  const cork = (stream.cork = () => {});
  const { write } = stream;
  joinPackets(stream);
  expect(stream.cork).toBe(cork);
  expect(stream.write).toBe(write);
});
