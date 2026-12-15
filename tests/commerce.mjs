// Exercise the actual route with an isolated SQLite database, an identity stub and
// a small D1 adapter. No HTTP connections or live orders.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const sqlite = new DatabaseSync(":memory:");
for (const file of readdirSync("drizzle")
  .filter((x) => x.endsWith(".sql"))
  .sort())
  sqlite.exec(readFileSync("drizzle/" + file, "utf8"));
const DB = {
  prepare(sql) {
    const query = sqlite.prepare(sql);
    let params = [];
    return {
      bind(...x) {
        params = x;
        return this;
      },
      first(k) {
        const v = query.get(...params);
        return k ? v?.[k] : v;
      },
      all() {
        return { results: query.all(...params) };
      },
      run() {
        return query.run(...params);
      },
    };
  },
  batch(rows) {
    sqlite.exec("BEGIN");
    try {
      const out = rows.map((r) => r.run());
      sqlite.exec("COMMIT");
      return out;
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  },
};
let user = null;
function load(path, mocks) {
  const js = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const exports = {};
  new Function("exports", "require", "process", js)(
    exports,
    (n) => mocks[n] ?? require(n),
    { env: { NODE_ENV: "production" } },
  );
  return exports;
}
const model = load("lib/store.ts", {});
const objects = new Map();
const BUCKET = {
  put: async (key, bytes, meta) =>
    objects.set(key, { bytes, ...meta, size: bytes.length }),
  head: async (key) => objects.get(key),
  get: async (key, { range: r }) => ({
    body: objects.get(key).bytes.slice(r.offset, r.offset + r.length),
  }),
};
const { GET, POST } = load("app/api/shop/route.ts", {
  "cloudflare:workers": { env: { DB, BUCKET } },
  "../../chatgpt-auth": { getChatGPTUser: async () => ({ userId: user }) },
  "../../../lib/store": model,
});
const read = async () => await (await GET()).json();
async function call(action, body = {}, code = 200, header = true) {
  const response = await POST(
    new Request("https://demo.invalid/api/shop", {
      method: "POST",
      headers: header ? { "X-Magic-Store": "1" } : {},
      body: JSON.stringify({ action, ...body }),
    }),
  );
  const res = await response.json();
  assert.equal(response.status, code, JSON.stringify({ action, res }));
  return res;
}
assert.equal((await read()).access, "guest");
await call("claim", {}, 401);
await call("overview", {}, 401);
user = "owner";
await call("claim", {}, 403, false);
await call("claim", {}, 403);
assert.equal((await read()).access, "customer");
sqlite.prepare("INSERT INTO config(name,data) VALUES('owner',?)").run(user);
assert.equal((await read()).access, "admin");
const item = model.seed[0],
  initial = item.variants[0];
const stock = async () =>
  (await read()).products.find((p) => p.id === item.id).variants[0].stock;
const base = {
  name: "Demo",
  phone: "00000000",
  note: "",
  address: "",
  method: "pickup",
  nonce: crypto.randomUUID(),
};
const line = {
  id: item.id,
  label: initial.label,
  qty: 1,
  price: initial.price,
};
const basket = { ...base, items: [line] };
user = "shopper";
await call("overview", {}, 403);
await call("claim", {}, 403);
await call("save", { product: item }, 403);
await call("order", { ...basket, phone: "123" }, 400);
await call("order", { ...basket, method: "delivery" }, 400);
await call("order", { ...base, items: [{ ...line, price: 1 }] }, 409);
await call(
  "order",
  { ...base, items: [{ ...line, qty: initial.stock + 1 }] },
  409,
);
assert.equal(await stock(), initial.stock);
const results = await Promise.all([
  call("order", basket),
  call("order", basket),
]);
assert.equal(results[0].id, results[1].id);
assert.equal(await stock(), initial.stock - 1);
const { id } = results[0];
assert.equal((await call("track", { id })).total, initial.price);
user = "stranger";
await call("track", { id }, 404);
assert.deepEqual(await call("mine"), []);
user = "owner";
await call("save", { product: item }, 409);
const current = (await read()).products.find((p) => p.id === item.id);
await call("delete", { product: current }, 400);
await call("status", { id, version: 1, payment: "unpaid", status: 1 });
await call("status", { id, version: 2, payment: "unpaid", status: 5 });
await call("status", { id, version: 2, payment: "unpaid", status: 5 }, 409);
assert.equal(await stock(), initial.stock);
const product = { ...item, id: "qa", version: 0 };
await call("save", { product });
await call("save", { product: { ...product, version: 1, archived: true } });
assert.ok(!(await read()).products.some((p) => p.id === "qa"));
await call("delete", { product: { ...product, version: 2 } });
assert.ok(!(await call("overview")).products.some((p) => p.id === "qa"));
await call("settings", { settings: { ...model.defaults, promo: "test" } });
assert.equal((await read()).settings.promo, "test");
const scarce = model.seed[8],
  v = scarce.variants[0];
const buyLast = () =>
  POST(
    new Request("https://demo.invalid/api/shop", {
      method: "POST",
      headers: { "X-Magic-Store": "1" },
      body: JSON.stringify({
        ...base,
        action: "order",
        nonce: crypto.randomUUID(),
        items: [{ id: scarce.id, label: v.label, price: v.price, qty: 1 }],
      }),
    }),
  );
const attempts = await Promise.all([buyLast(), buyLast()]);
assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 409]);
assert.equal((await call("overview")).orders.length, 2);
console.log(
  "PASS: role boundaries, basket validation, duplicate prevention, concurrent last item, order visibility, cancellation/restock, CRUD, configuration",
);

await call("order", { ...basket, phone: "11111111" }, 400);
assert.equal((await read()).products.length, 24);
assert.equal(
  (await read()).products.find((p) => p.id === "sample-0").variants[1].photo,
  "/img/a0.webp",
);
user = "throttle";
for (let i = 0; i < 100; i++) await call("mine");
await call("mine", {}, 429);
console.log(
  "PASS: pre-provisioning, demo-only checkout, expanded catalog, variant photography, action throttling",
);

const media = load("app/api/media/[id]/route.ts", {
  "cloudflare:workers": { env: { BUCKET } },
});
const upload = (body, mime) =>
  POST(
    new Request("https://demo.invalid/api/shop", {
      method: "POST",
      body,
      headers: { "Content-Type": mime, "X-Magic-Store": "1" },
    }),
  );
const poster = readFileSync("public/img/solo.webp"),
  clip = readFileSync("public/film/phone.mp4");
assert.equal((await upload(poster, "image/webp")).status, 403);
user = "owner";
assert.equal((await upload(poster, "video/mp4")).status, 400);
assert.equal((await upload(clip, "image/webp")).status, 400);
assert.equal((await upload(new Uint8Array(12000001), "video/mp4")).status, 413);
assert.equal((await upload(new Uint8Array(4000001), "image/webp")).status, 413);
const img = await (await upload(poster, "image/webp")).json();
const video = await (await upload(clip, "video/mp4")).json();
await call("settings", {
  settings: { ...model.defaults, film: video.url, image: img.url },
});
assert.equal((await read()).settings.film, video.url);
const partial = (range) =>
  media.GET(
    new Request("https://demo.invalid" + video.url, { headers: { range } }),
  );
const res = await partial("bytes=1-100");
assert.equal(res.status, 206);
assert.equal(res.headers.get("content-type"), "video/mp4");
assert.equal(
  Buffer.compare(Buffer.from(await res.arrayBuffer()), clip.subarray(1, 101)),
  0,
);
assert.equal((await partial("bytes=999999999-")).status, 416);
console.log(
  "PASS: upload permissions, limits, type mismatch, poster, film and streaming with R2 mock",
);
const legacy = {
  ...model.seed[0],
  images: ["/img/p0.webp", "/img/c0.webp"],
  variants: [
    { ...initial, price: 777000, stock: 19 },
    { label: "Black", price: 450000, stock: 8 },
  ],
};
sqlite.exec(
  "DELETE FROM config WHERE name='stage-b';DELETE FROM products WHERE id LIKE 'edition-%';",
);
sqlite
  .prepare("UPDATE products SET data=? WHERE id='sample-0'")
  .run(JSON.stringify(legacy));
const migrated = await read(),
  preserved = migrated.products.find((p) => p.id === "sample-0");
assert.equal(migrated.products.length, 24);
assert.equal(preserved.variants[0].stock, 19);
assert.equal(preserved.variants[0].price, 777000);
assert.equal(preserved.variants[1].photo, "/img/a0.webp");
assert.equal(preserved.images.length, 1);
assert.equal((await call("overview")).orders.length, 2);
console.log(
  "PASS: Stage A migration preserves edited products and prior orders",
);

// Stage C · isolated fulfillment, payment and reservation scenarios.
const fresh = (options = {}) => ({
  ...base,
  nonce: crypto.randomUUID(),
  items: [{ ...line, price: 777000 }],
  ...options,
});
const delivery = {
  method: "delivery",
  city: "Улаанбаатар",
  district: "Баянзүрх",
  address: model.addresses[0],
};
const manage = (o, op, extra = {}, status = 200) =>
  call("manage", { id: o.id, version: o.version, op, ...extra }, status);
const fetchOrder = async (id) =>
  (await call("overview")).orders.find((x) => x.id === id);
user = "buyer";
const ordinary = await read();
await call("settings", { settings: ordinary.settings }, 403);
await call(
  "order",
  fresh({ ...delivery, district: "none", expected: 777000 }),
  400,
);
await call("order", fresh({ ...delivery, address: "test info" }), 400);
await call("order", fresh({ ...delivery, expected: 777000 }), 409);
await call("order", fresh({ receipt: "not allowed" }), 415);
await call("receipt", { file: "abc" }, 415);
assert.equal((await call("quote", fresh(delivery))).fee, 8000);
assert.equal(
  (
    await call(
      "quote",
      fresh({ ...delivery, items: [{ ...line, price: 777000, qty: 3 }] }),
    )
  ).fee,
  0,
);
assert.equal((await call("quote", fresh())).fee, 0);
const testOrder = await call(
  "order",
  fresh({ ...delivery, expected: 785000, fee: 0, total: 1, payment: "paid" }),
);
const checkCustomer = () => call("track", testOrder);
const open = await checkCustomer();
assert.equal(open.total, 785000);
assert.equal(open.payment, "unpaid");
await manage(
  open,
  "pay",
  { actual: 785000, confirm: true, ref: "TEST-ONE" },
  403,
);
user = "unknown";
await call("report", { ...testOrder, version: 1 }, 404);
user = "buyer";
await call("report", { ...testOrder, version: 1 });
await call("report", { ...testOrder, version: 1 });
const rep = await checkCustomer();
assert.equal(rep.version, 2);
assert.equal(rep.payment, "reported");
user = "owner";
await manage(rep, "advance", { next: 2 }, 409);
await manage(rep, "review");
const review = await fetchOrder(rep.id);
await manage(review, "pay", { confirm: true, ref: "UT-1", actual: 1 }, 409);
await manage(review, "mismatch", {
  actual: 1,
  confirm: true,
  ref: "UT-2",
  memo: "under",
});
user = "buyer";
const mismatch = await checkCustomer();
assert.equal(mismatch.payment, "mismatch");
assert.ok(!("memo" in mismatch));
await call("report", { ...testOrder, version: mismatch.version });
user = "owner";
await manage(await fetchOrder(rep.id), "review");
const verified = {
  actual: 785000,
  ref: "UT-3",
  confirm: true,
  memo: "checked",
};
const reviewed = await fetchOrder(rep.id);
await manage(reviewed, "pay", verified);
await manage(reviewed, "pay", verified, 409);
const paid = await fetchOrder(rep.id);
assert.equal(paid.payment, "paid");
await manage(paid, "cancel", { confirm: true }, 409);
await manage(paid, "advance", { next: 6 }, 409);
for (const next of [2, 3, 7, 4]) {
  await manage(await fetchOrder(rep.id), "advance", { next });
  user = "buyer";
  assert.equal((await checkCustomer()).status, next);
  user = "owner";
}
const before = await stock();
const pick = await call("order", fresh());
const po = await fetchOrder(pick.id);
assert.equal(po.fee, 0);
assert.equal(po.address, "");
await call("report", { ...pick, version: 1 });
await manage(await fetchOrder(pick.id), "review");
const checked = await fetchOrder(pick.id);
await manage(checked, "pay", { ...verified, actual: 777000 }, 409);
assert.equal((await fetchOrder(pick.id)).payment, "review");
await manage(checked, "pay", { ...verified, actual: 777000, ref: "UT-4" });
for (const next of [2, 6, 4])
  await manage(await fetchOrder(pick.id), "advance", { next });
await manage(await fetchOrder(pick.id), "refund", {
  confirm: true,
  memo: "Refunded",
});
assert.equal(await stock(), before - 1);
const exp = await call("order", fresh());
const originalNow = Date.now;
Date.now = () => originalNow() + 7200000;
assert.equal((await fetchOrder(exp.id)).payment, "expired");
await call("report", { ...exp, version: 1 }, 409);
await manage(await fetchOrder(exp.id), "pay", verified, 409);
await read();
await read();
assert.equal(await stock(), before - 1);
Date.now = originalNow;
const cfg = {
  ...ordinary.settings,
  rules: { ...ordinary.settings.rules, minutes: 30, account: "DEMO-1234" },
};
await call("settings", { settings: cfg }, 409);
await call("settings", { settings: cfg, confirm: true });
assert.notEqual((await fetchOrder(pick.id)).bank.account, cfg.rules.account);
const log = (await call("overview")).events;
assert.equal(log.filter((x) => x.kind === "rules").length, 1);
assert.equal(log.filter((x) => x.kind === "pay").length, 2);
assert.equal(
  log.filter((x) => x.kind === "expire" && x.target === exp.id).length,
  1,
);
console.log(
  "PASS: delivery, pickup, quotes, promo threshold, fees, stock, state machine, mismatch, duplicate transaction, expiry, audit and historical values",
);
user = null;
async function anon(body, cookie) {
  return POST(
    new Request("https://demo.invalid/api/shop", {
      method: "POST",
      headers: {
        "X-Magic-Store": "1",
        ...(!cookie ? { "X-MS-Guest": "start" } : { cookie }),
      },
      body: JSON.stringify(body),
    }),
  );
}
const guest = async () => {
  const header = (await anon({ action: "session" })).headers.get("set-cookie");
  assert.match(header, /HttpOnly; Secure;/);
  return header.split(";")[0];
};
const a = await guest(),
  b = await guest();
const created = await (await anon({ ...fresh(), action: "order" }, a)).json();
assert.ok(created.id);
assert.equal((await anon({ action: "track", ...created }, b)).status, 404);
assert.equal((await anon({ action: "track", ...created }, a)).status, 200);
assert.equal((await anon({ action: "overview" }, a)).status, 403);
assert.equal(
  (await anon({ action: "report", ...created, version: 1 }, a)).status,
  200,
);
console.log(
  "PASS: guest cookie, isolated order lookup, guest report, admin denial",
);

user = "owner";
const inventoryBefore = await stock();
const demoOrder = await call("order", fresh());
await call("report", { ...demoOrder, version: 1 });
await manage(await fetchOrder(demoOrder.id), "review");
await manage(await fetchOrder(demoOrder.id), "pay", {
  ...verified,
  actual: 777000,
  ref: "TEST-PROTECTED",
});
Date.now = () => originalNow() + 7200000;
assert.equal((await fetchOrder(demoOrder.id)).payment, "paid");
assert.equal((await fetchOrder(created.id)).payment, "expired");
assert.equal(await stock(), inventoryBefore);
Date.now = originalNow;
await manage(await fetchOrder(demoOrder.id), "advance", { next: 2 });
await call(
  "settings",
  {
    settings: {
      ...cfg,
      rules: { ...cfg.rules, account: "not-a-demo-account" },
    },
    confirm: true,
  },
  400,
);
const extra = await call("order", fresh());
const pending = await fetchOrder(extra.id);
await manage(pending, "cancel", {}, 409);
await manage(pending, "cancel", { confirm: true });
await manage(pending, "cancel", { confirm: true }, 409);
assert.equal(await stock(), inventoryBefore);
user = "limited";
for (let i = 0; i < 8; i++)
  await call("order", fresh({ items: [{ ...line, price: 1 }] }), 409);
await call("order", fresh(), 429);
console.log(
  "PASS: protected paid stock, reported expiry, invalid bank settings, duplicate cancellation and rate limit",
);
