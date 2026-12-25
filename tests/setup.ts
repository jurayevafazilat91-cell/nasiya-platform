import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
// The app code under test connects as nasiya_app to the test database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
// Turns sign-in with Google on; the tests answer in Google's place.
process.env.GOOGLE_CLIENT_ID = "test-client";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
