import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import {
  defaults,
  addresses,
  estimate,
  pathFor,
  gallery,
  seed,
  Product,
  Settings,
  Order,
  Line,
} from "../../../lib/store";
import { z } from "zod";

const str = z.string().trim().min(1).max(100);
const image = z
  .string()
  .regex(/^\/(img\/[a-z0-9-]+\.webp|api\/media\/[a-f0-9-]{36})$/);
const amount = z.number().int().positive().max(9999999999);
const variant = z.object({
  label: str,
  photo: image.optional(),
  price: amount,
  stock: z.number().int().min(0).max(99999),
});
const product = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  version: z.number().int().nonnegative(),
  name: str,
  brand: str,
  category: str,
  description: z.string().max(2000),
  spec: z.string().max(1000),
  images: z.array(image).min(1).max(12),
  variants: z.array(variant).min(1).max(30),
  featured: z.boolean(),
  fresh: z.boolean(),
  archived: z.boolean(),
});
const labels = z.array(str).min(1).max(80);
async function current(): Promise<Settings> {
  const raw = await config("settings");
  return { ...defaults, ...(raw ? JSON.parse(raw) : {}) };
}
const audit = (
  target: string,
  actor: string,
  kind: string,
  detail: object = {},
  transaction = "",
) =>
  stmt(
    "INSERT INTO events (id,target,actor,kind,created,detail,transaction_ref) VALUES(?,?,?,?,?,?,NULLIF(?,''))",
    crypto.randomUUID(),
    target,
    actor,
    kind,
    Date.now(),
    encode(detail),
    transaction,
  );
async function commit(
  o: Order,
  actor: string,
  kind: string,
  detail: object = {},
  transaction = "",
  release = false,
) {
  const { id, status, payment, version, total, created, ...payload } = o;
  const ops = [
    stmt(
      "UPDATE orders SET status=?,payment=?,data=?,version=CASE WHEN version=? THEN version+1 ELSE 0 END WHERE id=?",
      String(status),
      payment,
      encode(payload),
      version,
      id,
    ),
    audit(id, actor, kind, { ...detail, status, payment }, transaction),
  ];
  if (release) {
    const all = await catalog(),
      changes = new Set<Product>();
    for (const item of o.items) {
      const p = all.find((x) => x.id === item.id),
        v = p?.variants.find((v) => v.label === item.label);
      if (!v || !p) throw Error("constraint");
      v.stock += item.qty;
      changes.add(p);
    }
    for (const p of changes) ops.push(updateProduct(p));
  }
  await db().batch(ops);
}
// Release on demand, including the order being accessed, using the same atomic version guard.
async function sweep(id = "") {
  const now = Date.now();
  const rows = await stmt(
    "SELECT * FROM orders WHERE payment IN ('unpaid','mismatch','reported','review') AND status NOT IN ('4','5') AND json_extract(data,'$.expires')<=? ORDER BY (id=?) DESC,created LIMIT 12",
    now,
    id,
  ).all();
  for (const row of rows.results) {
    const o = orderFrom(row);
    try {
      await commit(
        { ...o, status: 5, payment: "expired" },
        "system",
        "expire",
        { previous: o.payment },
        "",
        true,
      );
    } catch (e) {
      if (!String(e).includes("constraint")) throw e;
    }
  }
}
const rules = z
  .object({
    bank: str,
    holder: str,
    account: z.string().regex(/^DEMO-[A-Z0-9-]{3,30}$/),
    instructions: z.string().trim().min(1).max(500),
    minutes: z.number().int().min(1).max(10080),
    enabled: z.boolean(),
    threshold: z.number().int().min(0).max(9999999999),
    pickup: z.string().trim().min(1).max(500),
    guidance: z.string().trim().min(1).max(500),
    zones: z
      .array(
        z.object({
          city: str,
          district: str,
          fee: z.number().int().min(0).max(99999999),
          eta: str,
        }),
      )
      .min(1)
      .max(50),
  })
  .refine(
    (r) =>
      new Set(r.zones.map((z) => z.city + "|" + z.district)).size ===
      r.zones.length,
  );
async function guestKey(req: Request) {
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-msguest=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return (
    "guest-" +
    Array.from(new Uint8Array(buf), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
const settings = z.object({
  rules,
  shopImage: image,
  categories: labels,
  brands: labels,
  banner: str.max(42),
  about: z.string().trim().min(1).max(1100),
  film: z.string().regex(/^(|\/film\/solo\.mp4|\/api\/media\/[a-f0-9-]{36})$/),
  image,
  phone: z.string().regex(/^[+0-9 -]{8,20}$/),
  email: z.string().email(),
  address: str,
  hours: str,
  delivery: z.string().trim().min(1).max(3000),
  payment: str,
  policy: z.string().trim().min(1).max(3000),
  promo: z.string().max(200),
});
const checkout = z.object({
  city: z.string().max(100).optional(),
  district: z.string().max(100).optional(),
  nonce: z.string().uuid(),
  name: str.min(2),
  phone: z.string().regex(/^\d{8}$/),
  address: z.string().max(400),
  method: z.enum(["pickup", "delivery"]),
  note: z.string().max(500),
  items: z
    .array(
      z.object({
        id: str,
        label: str,
        qty: z.number().int().min(1).max(99),
        price: amount,
      }),
    )
    .min(1)
    .max(40),
});
const result = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => result({ error }, status);
const conflict =
  "Мэдээлэл өөрчлөгдсөн байна. Хуудсаа шинэчлээд дахин оролдоно уу.";
const encode = JSON.stringify;
type Row = { id: string; data: string; version: number };
function decode(row: Row) {
  return { ...JSON.parse(row.data), id: row.id, version: row.version };
}
function orderFrom(row: any): Order {
  return {
    ...decode(row),
    created: row.created,
    total: row.total,
    payment: row.payment,
    status: Number(row.status),
  };
}
const getUser = async () =>
  (await getChatGPTUser())?.userId ||
  (process.env.NODE_ENV === "development" ? "local-editor" : null);
// No HTTP path can grant a role. A fresh deployment must be provisioned by its operator.
async function adminID(user: string | null) {
  if (process.env.NODE_ENV === "development") return "local-editor";
  if (!user) return null;
  const provisioned = (env as { STORE_ADMIN_ID?: string }).STORE_ADMIN_ID;
  return provisioned || (await config("owner")) || null;
}
async function allow(user: string, scope: string, limit: number) {
  const period = Math.floor(Date.now() / 60000);
  const hits = await stmt(
    "INSERT INTO limits(subject,window,hits) VALUES(?,?,1) ON CONFLICT(subject) DO UPDATE SET hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END,window=excluded.window RETURNING hits",
    user + ":" + scope,
    period,
  ).first<number>("hits");
  return hits != null && hits <= limit;
}
async function bounded(req: Request, max: number) {
  if (Number(req.headers.get("content-length")) > max || !req.body) return null;
  const stream = req.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await stream.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let pos = 0;
  for (const part of chunks) {
    bytes.set(part, pos);
    pos += part.length;
  }
  return bytes;
}
const db = () => env.DB!;
const stmt = (sql: string, ...args: (string | number)[]) =>
  db()
    .prepare(sql)
    .bind(...args);
async function config(name: string) {
  return await stmt("SELECT data FROM config WHERE name=?", name).first<string>(
    "data",
  );
}
async function bootstrap() {
  if (await config("stage-b")) return;
  const legacy = !!(await config("seeded"));
  const cfg = await config("settings");
  const existing = cfg ? JSON.parse(cfg) : null;
  await db().batch([
    ...seed.map((p, i) =>
      stmt(
        "INSERT OR IGNORE INTO products VALUES(?,?,1,?)",
        p.id,
        encode(p),
        100 - i,
      ),
    ),
    ...(existing && legacy
      ? [
          stmt(
            "UPDATE config SET data=? WHERE name='settings' AND data=?",
            encode({
              ...defaults,
              ...existing,
              image:
                existing.image === "/img/hero.webp"
                  ? defaults.image
                  : existing.image,
              categories: [
                ...new Set([...existing.categories, ...defaults.categories]),
              ],
              brands: [...new Set([...existing.brands, ...defaults.brands])],
            }),
            cfg!,
          ),
        ]
      : []),
    stmt("INSERT OR IGNORE INTO config VALUES('seeded','yes')"),
    stmt("INSERT OR IGNORE INTO config VALUES('stage-b','yes')"),
  ]);
}
async function catalog(): Promise<Product[]> {
  const rows = await db()
    .prepare("SELECT * FROM products ORDER BY created DESC")
    .all<Row>();
  return rows.results
    .map(decode)
    .filter((p) => !p.deleted)
    .map(gallery);
}
// Versions are guarded in SQL. A stale update violates CHECK and rolls back the whole batch.
function updateProduct(p: Product, deleted = false) {
  return stmt(
    "UPDATE products SET data=?,version=CASE WHEN version=? THEN version+1 ELSE 0 END WHERE id=?",
    encode(deleted ? { deleted: true } : p),
    p.version,
    p.id,
  );
}
export async function GET() {
  try {
    await bootstrap();
    await sweep();
    const [all, cfg, user] = await Promise.all([
      catalog(),
      config("settings"),
      getUser(),
    ]);
    return result({
      products: all.filter((p) => !p.archived),
      settings: { ...defaults, ...(cfg ? JSON.parse(cfg) : {}) },
      access: !user
        ? "guest"
        : (await adminID(user)) === user
          ? "admin"
          : "customer",
    });
  } catch {
    return fail("Каталог ачаалж чадсангүй.", 503);
  }
}
export async function POST(req: Request) {
  if (
    req.headers.get("x-magic-store") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Хандалт хаалттай", 403);
  const identity = await getUser();
  const user = identity || (await guestKey(req));
  if (!user) {
    if (req.headers.get("x-ms-guest") === "start") {
      const response = result({ ok: true });
      response.headers.set(
        "Set-Cookie",
        "__Host-msguest=" +
          (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "") +
          "; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=2592000",
      );
      return response;
    }
    return fail("Нэвтрэх шаардлагатай.", 401);
  }
  try {
    const admin = identity ? await adminID(identity) : null;
    const mime = req.headers.get("content-type")?.split(";")[0];
    if (mime?.startsWith("image/") || mime?.startsWith("video/")) {
      if (admin !== user) return fail("Эрх хүрэхгүй байна.", 403);
      if (!(await allow(user, "media", 20)))
        return fail("Нэг минутын дараа дахин оролдоно уу.", 429);
      const movie = mime === "video/mp4";
      if (!movie && mime !== "image/webp")
        return fail("WebP эсвэл MP4 файл сонгоно уу.", 415);
      const bytes = await bounded(req, movie ? 12000000 : 4000000);
      if (!bytes) return fail("Файлын хэмжээ хэтэрсэн.", 413);
      const ascii = (n: number) =>
        String.fromCharCode(...bytes.subarray(n, n + 4));
      const dv = new DataView(bytes.buffer);
      if (bytes.length < 24) return fail("Файл гэмтсэн байна.");
      if (movie) {
        let moov = false,
          mdat = false,
          offset = 0;
        if (
          ascii(4) !== "ftyp" ||
          !["isom", "mp41", "mp42", "avc1", "iso2", "iso6"].includes(ascii(8))
        )
          return fail("MP4 формат тохирохгүй байна.");
        while (offset + 8 <= bytes.length) {
          const len = dv.getUint32(offset),
            name = ascii(offset + 4);
          if (len < 8 || offset + len > bytes.length)
            return fail("MP4 файл дутуу байна.");
          if (name === "moov") moov = true;
          if (name === "mdat") mdat = true;
          offset += len;
        }
        if (!moov || !mdat || offset !== bytes.length)
          return fail("Видео бүтэц буруу байна.");
      } else if (
        ascii(0) !== "RIFF" ||
        ascii(8) !== "WEBP" ||
        !["VP8 ", "VP8L", "VP8X"].includes(ascii(12)) ||
        dv.getUint32(4, true) + 8 !== bytes.length
      )
        return fail("WebP файл гэмтсэн байна.");
      const id = crypto.randomUUID();
      await env.BUCKET!.put(id, bytes, { httpMetadata: { contentType: mime } });
      return result({ url: "/api/media/" + id });
    }
    const body = await bounded(req, 75000);
    if (!body) return fail("Өгөгдөл хэт том байна.", 413);
    const input = z
      .record(z.unknown())
      .parse(JSON.parse(new TextDecoder().decode(body)));
    const action = input.action;

    if (!(await allow(user, "actions", 100)))
      return fail("Түр хүлээгээд дахин оролдоно уу.", 429);
    if (action === "session") return result({ ok: true });
    if (action === "receipt" || "receipt" in input)
      return fail("Демо горимд төлбөрийн баримт хүлээн авахгүй.", 415);
    if (
      [
        "order",
        "track",
        "report",
        "mine",
        "overview",
        "manage",
        "status",
        "quote",
      ].includes(String(action))
    )
      await sweep(typeof input.id === "string" ? input.id : "");
    if (action === "quote" || action === "order") {
      const { nonce, items, ...customer } = checkout.parse(input);
      if (customer.method === "delivery" && customer.address.trim().length < 5)
        return fail("Хүргэлтийн хаягаа бүтэн оруулна уу.");
      if (
        !["Demo", "Демо хөгжимчин", "Демо сурагч"].includes(customer.name) ||
        customer.phone !== "00000000" ||
        !["", ...addresses].includes(customer.address) ||
        !["", "Өдрийн цагаар", "Орой"].includes(customer.note)
      )
        return fail("Зөвхөн жишээ мэдээлэл ашиглана уу.");
      if (
        customer.method === "pickup" &&
        (customer.address || customer.city || customer.district)
      )
        return fail("Очиж авахад хаяг шаардлагагүй.");
      const prior = () =>
        stmt(
          "SELECT id FROM orders WHERE owner=? AND nonce=?",
          user,
          nonce,
        ).first();
      const existing = action === "order" ? await prior() : null;
      if (existing) return result(existing);
      if (action === "order" && !(await allow(user, "orders", 8)))
        return fail("Захиалгын хязгаарт хүрлээ. Нэг минут хүлээнэ үү.", 429);
      const all = await catalog(),
        changes = new Set<Product>(),
        lines: Order["items"] = [];
      let total = 0;
      for (const item of items) {
        const p = all.find((p) => p.id === item.id && !p.archived);
        const v = p?.variants.find((v) => v.label === item.label);
        if (!p || !v || v.price !== item.price || v.stock < item.qty)
          return fail(
            "Үнэ эсвэл үлдэгдэл өөрчлөгджээ. Сагсаа шалгана уу.",
            409,
          );
        v.stock -= item.qty;
        changes.add(p);
        total += item.qty * v.price;
        lines.push({ ...item, name: p.name, price: v.price });
      }
      const id =
        "MS-" +
        crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      const cfg = await current(),
        r = cfg.rules;
      const delivery = estimate(
        r,
        customer.method,
        customer.city || "",
        customer.district || "",
        total,
      );
      if (!delivery)
        return fail(
          "Энэ бүсэд хүргэлт хийх боломжгүй. Очиж авах эсвэл өөр бүс сонгоно уу.",
        );
      const { fee, eta } = delivery,
        subtotal = total;
      total += fee;
      if (action === "quote") return result({ subtotal, total, fee, eta });
      if (
        (customer.method === "delivery" || input.expected !== undefined) &&
        input.expected !== total
      )
        return fail(
          "Дүн өөрчлөгдсөн тул сагс болон хүргэлтээ дахин шалгана уу.",
          409,
        );
      const { bank, holder, account, instructions, guidance, pickup } = r;
      const { phone, address, hours } = cfg;
      const info = { phone, address, hours, guidance, pickup },
        expires = Date.now() + r.minutes * 60000;
      const payMethod = "Дансны шилжүүлэг · Демо";
      try {
        await db().batch([
          stmt(
            "INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,1)",
            id,
            user,
            nonce,
            Date.now(),
            encode({
              ...customer,
              items: lines,
              payMethod,
              subtotal,
              fee,
              eta,
              expires,
              bank: { bank, holder, account, instructions },
              info,
            }),
            total,
            "0",
            "unpaid",
          ),
          audit(id, user, "create", { total, fee, expires }),
          ...[...changes].map((p) => updateProduct(p)),
        ]);
      } catch (e) {
        const priorOrder = await prior();
        if (priorOrder) return result(priorOrder);
        throw e;
      }
      return result({ id });
    }
    if (action === "track" || action === "report") {
      const row = await stmt(
        "SELECT * FROM orders WHERE owner=? AND id=?",
        user,
        str.parse(input.id).toUpperCase(),
      ).first();
      if (!row) return fail("Таны захиалгаас энэ дугаар олдсонгүй.", 404);
      const o = orderFrom(row);
      if (action === "report") {
        if (["reported", "review", "paid"].includes(o.payment))
          return result(o);
        if (
          !o.expires ||
          o.expires <= Date.now() ||
          [4, 5].includes(o.status) ||
          !["unpaid", "mismatch"].includes(o.payment)
        )
          return fail("Шилжүүлэг мэдэгдэх хугацаа дууссан.", 409);
        if (o.version !== input.version) return fail(conflict, 409);
        o.payment = "reported";
        o.reportedAt = Date.now();
        await commit(o, user, "report");
        o.version++;
      }
      return result(o);
    }
    if (action === "mine") {
      const rows = await stmt(
        "SELECT id,created,total,status,payment FROM orders WHERE owner=? ORDER BY created DESC LIMIT 50",
        user,
      ).all();
      return result(rows.results);
    }
    if (admin !== user) return fail("Зөвхөн админ нэвтэрнэ.", 403);
    if (action === "overview") {
      const rows = await db()
        .prepare("SELECT * FROM orders ORDER BY created DESC")
        .all();
      return result({
        orders: rows.results.map(orderFrom),
        events: (
          await db()
            .prepare("SELECT * FROM events ORDER BY created DESC,rowid DESC")
            .all()
        ).results,
        products: await catalog(),
      });
    }
    const all = await catalog();
    if (action === "settings") {
      const cfg = settings.parse(input.settings);
      if (
        all.some(
          (p) =>
            !cfg.categories.includes(p.category) ||
            !cfg.brands.includes(p.brand),
        )
      )
        return fail(
          "Ашиглаж буй ангилал эсвэл брэндийг эхлээд бараан дээр солино уу.",
        );
      const prev = await current();
      const changed = encode(prev.rules) !== encode(cfg.rules);
      if (changed && input.confirm !== true)
        return fail("Тохиргооны өөрчлөлтийг батална уу.", 409);
      await db().batch([
        stmt("INSERT OR REPLACE INTO config VALUES('settings',?)", encode(cfg)),
        audit(
          "settings",
          user,
          changed ? "rules" : "settings",
          changed ? { previous: prev.rules, next: cfg.rules } : {},
        ),
      ]);
      return result({ ok: true });
    }
    if (action === "save" || action === "delete") {
      const p = product.parse(input.product),
        old = all.find((x) => x.id === p.id);
      const cfg: Settings = JSON.parse(
        (await config("settings")) || encode(defaults),
      );
      if (!cfg.brands.includes(p.brand) || !cfg.categories.includes(p.category))
        return fail("Брэнд эсвэл ангилал олдсонгүй.");
      if (new Set(p.variants.map((v) => v.label)).size !== p.variants.length)
        return fail("Сонголтын нэр давхардсан байна.");
      if (!old && p.version === 0 && action === "save")
        await stmt(
          "INSERT INTO products VALUES(?,?,1,?)",
          p.id,
          encode(p),
          Date.now(),
        ).run();
      else {
        if (!old || old.version !== p.version) return fail(conflict, 409);
        if (
          action === "delete" ||
          old.variants.some((v) => !p.variants.find((x) => v.label === x.label))
        ) {
          const rows = await db()
            .prepare("SELECT data FROM orders WHERE status NOT IN ('4','5')")
            .all<{ data: string }>();
          if (
            rows.results.some((r) =>
              JSON.parse(r.data).items.some((x: Line) => x.id === p.id),
            )
          )
            return fail(
              "Идэвхтэй захиалгатай барааг устгах эсвэл сонголтыг хасах боломжгүй.",
            );
        }
        await updateProduct(p, action === "delete").run();
      }
      return result({ ok: true });
    }
    if (action === "status" || action === "manage") {
      const { id, version } = z
        .object({ id: str, version: amount })
        .parse(input);
      const row = await stmt("SELECT * FROM orders WHERE id=?", id).first();
      if (!row) return fail("Захиалга олдсонгүй.", 404);
      const o = orderFrom(row);
      if (o.version !== version) return fail(conflict, 409);
      const note = z
        .string()
        .trim()
        .max(500)
        .parse(input.memo || "");
      const op = action === "status" ? "legacy" : str.parse(input.op);
      const active = ![4, 5].includes(o.status);
      const payment = o.payment;
      const dead = !!o.expires && o.expires <= Date.now() && payment !== "paid";
      let release = false,
        ref = "",
        actual = 0;
      const challenge = () => input.confirm === true;
      if (dead && active)
        return fail("Хугацаа дууссан. Жагсаалтаа шинэчилнэ үү.", 409);
      if (op === "note" && note) {
        // Notes remain in the private audit stream.
      } else if (
        op === "review" &&
        active &&
        ["reported", "mismatch"].includes(payment)
      ) {
        o.payment = "review";
      } else if (
        (op === "pay" || op === "mismatch") &&
        active &&
        payment === "review" &&
        challenge()
      ) {
        actual = z
          .number()
          .int()
          .min(0)
          .max(99999999999999)
          .parse(input.actual);
        const code = z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9-]{4,60}$/)
          .parse(input.ref);
        if (op === "pay") {
          if (actual !== o.total)
            return fail("Дүн зөрж байна. Зөрүүг тэмдэглэнэ үү.", 409);
          ref = code;
          o.payment = "paid";
          o.verifiedAt = Date.now();
          if (o.status === 0) o.status = 1;
        } else {
          if (actual === o.total || !note)
            return fail("Зөрүүтэй дүн болон шалтгааныг оруулна уу.");
          o.payment = "mismatch";
        }
      } else if (op === "advance" && payment === "paid" && active) {
        const path = pathFor(o.method),
          pos = path.indexOf(o.status);
        if (
          pos < 0 ||
          path[pos + 1] === undefined ||
          input.next !== path[pos + 1]
        )
          return fail("Төлөвийн дарааллыг шалгана уу.", 409);
        o.status = path[pos + 1];
      } else if (op === "refund" && challenge() && note && payment === "paid") {
        o.payment = "refunded";
        o.refundedAt = Date.now();
        if (active && ![3, 7].includes(o.status)) {
          o.status = 5;
          release = true;
        } else if (active) o.status = 5;
      } else if (
        op === "cancel" &&
        challenge() &&
        active &&
        ["unpaid", "reported", "review", "mismatch"].includes(payment)
      ) {
        o.status = 5;
        o.payment = "void";
        release = true;
      } else if (
        op === "legacy" &&
        active &&
        input.payment === payment &&
        payment === "unpaid" &&
        ((o.status === 0 && input.status === 1) || input.status === 5)
      ) {
        // Backwards-compatible acknowledgement or cancellation only. No payment or shipping grants.
        o.status = Number(input.status);
        release = o.status === 5;
        if (release) o.payment = "void";
      } else return fail("Энэ төлөвт уг үйлдлийг хийх боломжгүй.", 409);
      await commit(
        o,
        user,
        op,
        {
          note,
          actual,
          reference: ref || (op === "mismatch" ? input.ref : ""),
        },
        ref,
        release,
      );
      return result({ ok: true });
    }
    return fail("Үйлдэл олдсонгүй.", 404);
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return fail("Талбаруудыг бүрэн, зөв бөглөнө үү.");
    if (String(e).includes("events.transaction_ref"))
      return fail("Гүйлгээний дугаар өмнө нь бүртгэгдсэн байна.", 409);
    if (String(e).toLowerCase().includes("constraint"))
      return fail(conflict, 409);
    return fail("Хүсэлт амжилтгүй боллоо. Дахин оролдоно уу.", 503);
  }
}
