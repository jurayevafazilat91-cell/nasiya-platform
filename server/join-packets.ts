type Stream = { write: (data: Uint8Array, ...rest: never[]) => unknown; cork?: () => void; uncork?: () => void };

// pg sends one query as five small packets. A Node socket joins them (cork); the one for Cloudflare Workers
// cannot, so every query waited some 45 ms for the network. Delete this once node-postgres #3850 is fixed.
export function joinPackets(stream: Stream) {
  if (stream.cork) return;
  const write = stream.write.bind(stream);
  let held: Uint8Array[] | null = null;
  stream.cork = () => {
    held ??= [];
  };
  stream.uncork = () => {
    const packets = held;
    held = null;
    if (packets?.length) write(Buffer.concat(packets));
  };
  stream.write = (data, ...rest) => (held ? held.push(Buffer.from(data)) > 0 : write(data, ...rest));
}
