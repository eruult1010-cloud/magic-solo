# Magic Solo · Stage C · Хувийн демо

Дэлгүүрийн туршилтыг хөтөч дээр хийхэд суулгалт шаардахгүй. docs/MagicSolo-StageC.md дотор Монгол заавар, эх сурвалж, шалгалт болон дутуу мэдээллийн жагсаалт орсон. Үйлдвэрлэлийн төлбөр болон бодит захиалга идэвхгүй.

## Developer setup

Node 24, npm, Vinext, React 19, TypeScript, Cloudflare Workers, D1/Drizzle and R2. Use the locked package set. The ZIP contains source and migrations only. Run in a clean, private workspace.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_deep_mattie_franklin.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_stale_scarlet_witch.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_shocking_whirlwind.sql
npm run dev
```

Open the loopback URL printed by the dev server. Apply each pending migration exactly once. After schema edits use `npm run db:generate`, inspect generated SQL, then build and migrate. For bulk editing the test seed, change lib/store.ts before initializing a fresh database. No customer or session data is included. The first Stage B catalog request inserts missing sample IDs once, preserving all existing rows, including tombstones.

- / opens the store. /#catalog, /#cart, /#checkout and /#track are the main customer routes. The basket and favorites are browser local. The order retry token is session local. Orders and catalog changes use the server.
- /#admin checks the site-scoped identity against the server-configured STORE_ADMIN_ID or the previously provisioned D1 owner record. No enrollment action exists. A fresh database without a configured administrator is closed to admin requests. No default password. Development uses a local test identity if no sign-in header is present. Do not expose the development server to a network. The built Worker excludes that fallback.
- app/page.tsx contains storefront and routing. app/admin.tsx shares the initial bundle to avoid an extra private dynamic chunk request. Admin data is requested only after authorization. app/client.ts contains shared display and request helpers. lib/store.ts defines product types, settings, currency, demo seed and Mongolian status labels. To add locales, extract remaining JSX strings into keyed dictionaries and extend the locale formatters. Only Mongolian is implemented.
- app/api/shop/route.ts validates API payloads with Zod, enforces ownership, handles uploads and uses transactional D1 batches. app/api/media serves UUID-named WebP images and MP4 video with byte-range support. R2 binding BUCKET holds uploaded files. Allow only trusted editors. Remove orphaned objects after checking references.
- products holds a JSON document with variant-level price and stock, creation order and a version counter. Deletes replace the data with a tombstone. orders stores an immutable line snapshot, customer details, user ID, unique owner/nonce, total, status, payment and version. config stores the singleton owner, initialization flag and settings. See db/schema.ts and drizzle/*.sql. Stale writes violate a version constraint, rolling back the batch. Cancellation restores inventory. A payment label is a manual ledger field. No processor is called.
- Review docs/catalog.json and docs/originals for sources. All demo pricing, featured positions, stock and technical examples must be replaced before launch.

## Verification

```sh
npx tsc --noEmit
node tests/assets.mjs
node tests/commerce.mjs
npm run build
```

For viewport checks, temporarily copy tests/viewports.html to public/check.html during local development only. Remove it before building. Local auth tests use mocks and the actual SQL migration. They do not exercise live authentication.

## Deployment and go-live

1. Keep the current Site private. On the same Site use its managed build and deployment flow. Retain the hosting manifest with DB and BUCKET. Deploy the tracked migration before directing traffic to the Worker. For an independent environment register a new private project and replace the project identity. Provision a new D1 database, R2 bucket and a trusted identity gateway. A static host alone cannot run this checkout. Generic Workers must not accept identity headers directly from untrusted clients.
2. Verify the saved owner is the intended account before any audience change. Set the server-only STORE_ADMIN_ID to the approved site-scoped ID if re-provisioning. Check that trusted infrastructure strips spoofed identity headers. Implement customer sign-in for any new audience. Test a second shopper, admin and anonymous access. Consider additional staff roles only after the owner defines their scope.
3. Use a clean production database. Remove seed initialization, static demo fallback in app/page.tsx and sample-only copy. Import approved inventory and images. Confirm rights, privacy/retention rules, refunds, fulfillment and payment process. Recheck address and hours. Set rate limits, upload quotas, backups, audit logs, pagination and monitoring before public traffic. Verify iOS Safari and Android devices, reconciling order edits and customer notifications. Never push credentials or local development state.
4. Stage C supports manual reconciliation only. Demo mode requires a DEMO- reference for the sample account. No payment gateway is included. Do not enter real credentials, customer details or banking data. Any real rollout requires a separately approved and verified receiving account, a privacy review, a test of the manual reconciliation process, and removal of the sample-only form in a separate production configuration. Keep uploads for receipts disabled until a private store with access checks and retention controls exists.
5. Run the verification suite, private staging smoke tests and restore rehearsal. Obtain owner approval before any public launch. Roll back to the previous verified build on a regression, keeping database compatibility and a pre-migration backup.

## Stage C data lifecycle

- Existing installations apply only pending migrations. 0002 adds events and a unique bank transaction reference index. No SQL reset is required. Order JSON contains a snapshot of payment instructions, delivery quote, customer selection, expiry and line prices. Historical rows without a deadline are not expired. Audit entries record actors, times and actions.
- Guest checkout uses a server-issued Secure HttpOnly cookie. A signed-in identity takes priority. Private hosting independently requires the owner's login. Do not expose the development identity or the local QA harness.
- Reservations expire on request. There is no scheduled job. For unattended cleanup, provision a separately approved periodic worker using the same version-guarded transaction. Review the limits and release rules in docs/MagicSolo-StageC.md and docs/StageC-rollback.md.
