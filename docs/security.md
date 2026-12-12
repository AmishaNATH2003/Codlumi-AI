# Security setup

Before merging or deploying, run docs/quota-setup.sql in a staging Supabase SQL editor. It creates a private RLS-enabled usage table and a service-role-only invoker RPC. Verify that anon/authenticated cannot execute the RPC, and that the service role can consume ten requests per user per UTC minute; the eleventh is rejected. This is a fixed-window limit, not a daily budget. Add retention cleanup and global cost limits before public launch.

Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY in local .env.local and Vercel server environment settings. Keep GEMINI_API_KEY server-only. Never prefix secret keys with VITE_. Existing VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY remain public. Enable email confirmation in Supabase Auth and verify an account. Use vercel dev for real API testing. No auth bypass exists for tests.

Run npm run lint, npm run build, node --test tests/security.test.mjs, npx playwright test. Existing standalone test scripts need an Authorization bearer token for real API calls. Test a missing token (401), invalid token (401), unverified email (403), valid token, and quota exhaustion (429). Missing quota configuration fails closed (503). Do not merge until live staging checks pass.

Review existing assessment_progress, interview_attempts and profile table RLS policies separately; this SQL does not change them. Backups, CAPTCHA, account deletion, canonical assessment storage, global AI budget, and full CSP are separate work. No production database changes are made by this PR.

## Test commands

Use `npm test` for security and mocked browser tests, not bare `node --test` (which discovers legacy live scripts). For live checks, start `vercel dev`, set `TEST_BASE_URL` to its localhost URL and set `TEST_ACCESS_TOKEN` in the test terminal to a short-lived access token from a verified staging test user. Never commit or share the token. Run `npm run test:live:assessment`, `npm run test:live:coach`, `npm run test:live:evaluation`, and `npm run test:live:interview` separately. Live calls consume quota and Gemini credits; wait for the next minute if necessary. Remove the token from the shell when finished. Cosmetic AI grading remains advisory, not a deterministic assertion.
