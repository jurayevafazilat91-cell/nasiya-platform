import { answerApp } from "@/server/app-api";

// The mobile app (mobile/, DECISIONS D-057). The code of the cabinet and the store are checked in answerApp.
export async function POST(request: Request, { params }: { params: Promise<{ op: string }> }) {
  return answerApp((await params).op, request);
}
