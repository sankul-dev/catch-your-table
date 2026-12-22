export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://cyt:cyt@localhost:5432/cyt_test?schema=public";

export function applyTestEnv() {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
  process.env.APP_URL = "http://localhost:5173";
  process.env.LISTINGS_URL = "http://127.0.0.1:9/listings"; // nothing listens here; tests use the saved copy
  delete process.env.RESEND_API_KEY;
  delete process.env.GOOGLE_CLIENT_ID;
}
