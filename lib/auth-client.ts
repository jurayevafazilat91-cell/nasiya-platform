import { createAuthClient } from "better-auth/react";

// Browser calls to /api/auth/*: these pass Better Auth's rate limiter and origin check.
export const authClient = createAuthClient();
