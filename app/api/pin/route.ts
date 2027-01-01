import { lockSession } from "@/server/auth/pin";
import { getPinState, getSession } from "@/server/auth/session";

// Asked by components/idle-lock.tsx. The session cookie is SameSite=Lax, so another site cannot send these.

// The seller is at work: getPinState notes it. 401: the cabinet is closed already.
export async function POST() {
  const open = (await getSession()) && (await getPinState()) === "open";
  return new Response(null, { status: open ? 204 : 401 });
}

export async function DELETE() {
  const session = await getSession();
  if (session) await lockSession(session.session.id);
  return new Response(null, { status: 204 });
}
