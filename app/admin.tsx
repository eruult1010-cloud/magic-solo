"use client";
import { useState, useEffect } from "react";
import { api, Shop, methodName, dateLabel, paymentLabels } from "./client";
import {
  Product,
  Rules,
  Entry,
  pathFor,
  Settings,
  Order,
  statusNames,
  defaults,
  currency as money,
  available,
} from "../lib/store";
import {
  RefreshCw,
  Plus,
  X,
  LockKeyhole,
  LayoutDashboard,
  Landmark,
  Truck,
  ShoppingBag,
  Package,
  Settings2,
  Layers,
  Tag,
  Boxes,
  ChartColumn,
  Image as Picture,
} from "lucide-react";

type Run = (action: string, data: object) => Promise<void>;
const tabs = [
  "Хяналтын самбар",
  "Захиалга",
  "Бүтээгдэхүүн",
  "Тохиргоо",
  "Ангилал",
  "Брэнд",
  "Барааны үлдэгдэл",
  "Борлуулалт",
  "Сайтын контент",
  "Төлбөр",
  "Хүргэлт",
];
function download(rows: Order[]) {
  const cols = [
    "Дугаар",
    "Огноо",
    "Нэр",
    "Утас",
    "Хэлбэр",
    "Хаяг",
    "Тайлбар",
    "Бараа",
    "Хүргэлтийн үнэ",
    "Гүйлгээ баталсан огноо",
    "Дүн",
    "Төлөв",
    "Төлбөр",
  ];
  const values = rows.map((o) => [
    o.id,
    dateLabel(o.created),
    o.name,
    o.phone,
    methodName(o),
    o.address,
    o.note,
    o.items.map((x) => x.name + " " + x.label + " × " + x.qty).join(" / "),
    o.fee || 0,
    o.verifiedAt ? dateLabel(o.verifiedAt) : "",
    o.total,
    statusNames[o.status],
    paymentLabels[o.payment],
  ]);
  const csv = [cols, ...values]
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^([\s]*[+@=\-])/, "'$1")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "MagicSolo-orders.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function upload(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12000000
  )
    throw Error("12 МБ хүртэлх JPG, PNG эсвэл WebP сонгоно уу.");
  const bmp = await createImageBitmap(file),
    c = document.createElement("canvas"),
    scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  c.width = bmp.width * scale;
  c.height = bmp.height * scale;
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) =>
    c.toBlob(res, "image/webp", 0.87),
  );
  if (!blob || blob.type !== "image/webp")
    throw Error("Зургийг WebP болгон хадгалах боломжгүй.");
  const r = await fetch("/api/shop", {
      method: "POST",
      body: blob,
      headers: { "X-Magic-Store": "1" },
    }),
    data = (await r.json()) as { url: string; error: string };
  if (!r.ok) throw Error(data.error);
  return data.url;
}
function Photos({
  images,
  set,
  single = false,
}: {
  images: string[];
  set: (v: string[]) => void;
  single?: boolean;
}) {
  const [notice, msg] = useState("");
  return (
    <div>
      <div className="thumbs">
        {images.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => set(images.filter((_, idx) => i !== idx))}
            aria-label="Зураг хасах"
          >
            <img alt="Зураг" src={s} />
            <X size={16} />
          </button>
        ))}
      </div>
      <label>
        Зураг оруулах
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={!single}
          onChange={async (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            if (!files.length) return;
            msg("Хуулж байна…");
            try {
              const next = single ? [] : [...images];
              if (next.length + files.length > 12)
                throw Error("Дээд тал нь 12 зураг сонгоно уу.");
              for (const f of files) next.push(await upload(f));
              set(next);
              msg("");
            } catch (e: any) {
              msg(e.message);
            }
          }}
        />
      </label>
      <small>{notice}</small>
    </div>
  );
}
export default function Admin({
  shop,
  refresh,
}: {
  shop: Shop;
  refresh: () => Promise<void>;
}) {
  const [tab, go] = useState(0),
    [err, error] = useState(""),
    [pending, busy] = useState(false),
    [notice, msg] = useState("");
  const [data, set] = useState<{
      products: Product[];
      orders: Order[];
      events: Entry[];
    }>(),
    [edit, select] = useState<Product | null>(null);
  const { access, settings: s } = shop;
  async function reload() {
    try {
      set(await api("overview"));
    } catch (e: any) {
      error(e.message);
    }
  }
  useEffect(() => {
    if (access === "admin") reload();
  }, [access]);
  useEffect(() => {
    if (access !== "admin" || pending || ![0, 1, 9, 10].includes(tab)) return;
    const timer = setInterval(() => {
      if (!document.hidden) reload();
    }, 20000);
    return () => clearInterval(timer);
  }, [tab, access, pending]);
  const run: Run = async (action, input) => {
    if (pending) return;
    busy(true);
    msg("");
    error("");
    try {
      await api(action, input);
      await Promise.all([refresh(), reload()]);
      select(null);
      msg("Хадгаллаа.");
      if (action !== "manage") window.scrollTo(0, 0);
    } catch (e: any) {
      error(e.message);
    } finally {
      busy(false);
    }
  };
  if (!data || access !== "admin")
    return (
      <section className="narrow">
        <LockKeyhole />
        <h1>Удирдлагын хэсэг</h1>
        <a className="crumb" href="#home">
          Нүүр рүү буцах
        </a>
        <br />
        {access === "guest" ? (
          <a target="_top" href="/signin-with-chatgpt?return_to=%2F%23admin">
            ChatGPT-ээр нэвтрэх
          </a>
        ) : access === "customer" ? (
          <p>Админ эрх шаардлагатай.</p>
        ) : (
          <p>Уншиж байна…</p>
        )}
        <p role="alert">{err}</p>
      </section>
    );
  const { products, orders, events } = data;
  const reports = orders.filter((o) =>
    ["reported", "review", "mismatch"].includes(o.payment),
  ).length;
  const sold = orders.filter((o) => o.payment === "paid" && o.status !== 5);
  const perf = new Map<string, number>();
  sold
    .flatMap((o) => o.items)
    .forEach((i) => perf.set(i.name, (perf.get(i.name) || 0) + i.qty));
  const empty: Product = {
    id: "item",
    version: 0,
    name: "",
    brand: s.brands[0],
    category: s.categories[0],
    images: [],
    description: "",
    spec: "",
    variants: [{ label: "Үндсэн", stock: 1, price: 0 }],
    featured: false,
    fresh: false,
    archived: false,
  };
  const low = products
    .filter((p) => !p.archived)
    .flatMap((p) =>
      p.variants
        .filter((v) => v.stock <= 2)
        .map((v) => [p.name + " · " + v.label, v.stock]),
    );
  return (
    <div className="office">
      <div className="side">
        <a href="#home" aria-label="Дэлгүүр рүү буцах">
          <img src="/img/word.webp" alt="Magic Solo" />
        </a>
        <div>
          {[0, 2, 4, 5, 1, 9, 10, 6, 7, 8, 3].map((i) => {
            const Icon = [
              LayoutDashboard,
              ShoppingBag,
              Package,
              Settings2,
              Layers,
              Tag,
              Boxes,
              ChartColumn,
              Picture,
              Landmark,
              Truck,
            ][i];
            return (
              <button
                key={i}
                aria-pressed={i === tab}
                onClick={() => {
                  select(null);
                  go(i);
                  msg("");
                  error("");
                  window.scrollTo(0, 0);
                }}
              >
                <Icon size={18} />
                {tabs[i]}
                {i === 9 && reports > 0 && <b className="count">{reports}</b>}
              </button>
            );
          })}
        </div>
        <a className="under" href="#home">
          Дэлгүүр рүү буцах
        </a>
      </div>
      <section className="admin">
        <div className="row">
          <h1>{tabs[tab]}</h1>
          <button
            className="icon"
            aria-label="Шинэчлэх"
            onClick={() => {
              reload();
              refresh();
            }}
          >
            <RefreshCw />
          </button>
        </div>
        <small>
          Хувийн демо · Тайлан зөвхөн туршилтын захиалгад үндэслэнэ.
        </small>
        {notice && <p role="status">{notice}</p>}
        <fieldset disabled={pending}>
          {tab === 0 ? (
            <>
              <Overview orders={orders} sold={sold} low={low.length} />{" "}
              <div className="split">
                <div>
                  <h3>Сүүлийн захиалгууд</h3>
                  {orders.slice(0, 5).map((x) => (
                    <button
                      key={x.id}
                      className="row record"
                      onClick={() => go(1)}
                    >
                      {x.id}
                      <b>{money(x.total)}</b>
                    </button>
                  ))}
                  {!orders.length && "Захиалга алга."}
                  <h3>Борлуулсан бараа</h3>
                  {[...perf]
                    .sort((a, b) => b[1] - a[1])
                    .map(([n, v]) => (
                      <div className="row record" key={n}>
                        {n}
                        <b>{v} ш</b>
                      </div>
                    ))}
                  {!perf.size && "Борлуулалт алга."}
                </div>
                <div>
                  <h3>Үлдэгдэл · 2 ба түүнээс доош</h3>
                  {low.map(([n, v], i) => (
                    <div key={i} className="row record">
                      {n}
                      <b>{v} ш</b>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : [1, 9, 10].includes(tab) ? (
            <Orders
              key={tab}
              tab={tab}
              events={events}
              orders={orders}
              run={run}
            />
          ) : tab === 2 ? (
            edit ? (
              <Editor init={edit} s={s} run={run} close={() => select(null)} />
            ) : (
              <>
                <div className="row">
                  <h2>Бараа ({products.length})</h2>
                  <button
                    className="black"
                    onClick={() =>
                      select({ ...empty, id: crypto.randomUUID() })
                    }
                  >
                    <Plus size={16} /> Нэмэх
                  </button>
                </div>
                {products.map((p) => (
                  <div key={p.id} className="mini">
                    <img src={p.images[0]} alt="" />
                    <span>
                      {p.name}
                      <small>
                        {p.brand} · {available(p)} ш{" "}
                        {p.archived ? "· Архив" : ""}
                      </small>
                    </span>
                    <button
                      className="under"
                      onClick={() => {
                        select(p);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Засах
                    </button>
                  </div>
                ))}
              </>
            )
          ) : tab === 6 ? (
            <>
              {products
                .filter((p) => !p.archived)
                .flatMap((p) =>
                  p.variants.map((v) => (
                    <div className="mini" key={p.id + v.label}>
                      <img src={v.photo || p.images[0]} alt="" />
                      <span>
                        {p.name}
                        <small>{v.label}</small>
                      </span>
                      <b className={v.stock < 3 ? "bad" : ""}>{v.stock} ш</b>
                      <button
                        className="under"
                        onClick={() => {
                          select(p);
                          go(2);
                          window.scrollTo(0, 0);
                        }}
                      >
                        Засах
                      </button>
                    </div>
                  )),
                )}
            </>
          ) : tab === 7 ? (
            <>
              <h2>{money(sold.reduce((n, o) => n + o.total, 0))}</h2>
              <p>
                Төлбөр баталгаажсан {sold.length} захиалга. Цуцалсан болон
                төлбөр буцаасан захиалгыг хассан.
              </p>
              {[...perf]
                .sort((a, b) => b[1] - a[1])
                .map(([p, n]) => (
                  <div className="row record" key={p}>
                    {p}
                    <b>{n} ш</b>
                  </div>
                ))}
              {sold.map((o) => (
                <div key={o.id} className="row record">
                  <span>
                    {o.id}
                    <small>{dateLabel(o.created)}</small>
                  </span>
                  {money(o.total)}
                </div>
              ))}
            </>
          ) : (
            <>
              <Config key={tab} tab={tab} s={s} run={run} />
              {tab === 3 && (
                <>
                  <h3>Өөрчлөлтийн түүх</h3>
                  <History
                    entries={events.filter((e) => e.target === "settings")}
                  />
                </>
              )}
            </>
          )}
        </fieldset>
        {err && (
          <div className="warning" role="alert">
            {err}
          </div>
        )}
      </section>
    </div>
  );
}
function Overview({
  orders,
  sold,
  low,
}: {
  orders: Order[];
  sold: Order[];
  low: number;
}) {
  const queue = orders.filter((o) =>
    ["reported", "review"].includes(o.payment),
  );
  const by = (n: number) => orders.filter((o) => o.status === n).length;
  const now = new Date(Date.now() + 28800000),
    day = 86400000,
    start = Math.floor(now.getTime() / day) * day - 28800000;
  const week = start - ((now.getUTCDay() + 6) % 7) * day,
    month = start - (now.getUTCDate() - 1) * day;
  return (
    <>
      <div className="metrics">
        {[
          ["Шинэ захиалга", by(0)],
          [
            "Төлбөр хүлээж буй",
            orders.filter((o) => o.payment === "unpaid").length,
          ],
          ["Шалгах гүйлгээ", queue.length],
          ["Төлбөр баталсан", sold.length],
          ["Бэлтгэж буй", by(2)],
          ["Авахад бэлэн", by(6)],
          ["Хүргэлтэд гарсан", by(3)],
          ["Дууссан", by(4)],
          ["Бага үлдэгдэл", low],
          ["Баталсан орлого", money(sold.reduce((n, o) => n + o.total, 0))],
        ].map(([t, v]) => (
          <div key={t}>
            <small>{t}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <h3>Орлого ба захиалга</h3>
      <small>
        Улаанбаатарын цагаар · Төлбөр баталсан өдрөөр орлогыг, захиалга үүссэн
        өдрөөр тоог харуулав. Буцаалтыг хассан.
      </small>
      {(
        [
          ["Өнөөдөр", start],
          ["Энэ долоо хоног", week],
          ["Энэ сар", month],
        ] as const
      ).map(([name, since]) => (
        <div key={name} className="row record">
          <span>
            {name}
            <small>
              {orders.filter((o) => o.created >= since).length} захиалга
            </small>
          </span>
          <b>
            {money(
              sold
                .filter((o) => o.verifiedAt && o.verifiedAt >= since)
                .reduce((n, o) => n + o.total, 0),
            )}
          </b>
        </div>
      ))}
    </>
  );
}
const actions: Record<string, string> = {
  create: "Захиалга үүссэн",
  report: "Шилжүүлэг мэдэгдсэн",
  review: "Шалгаж эхэлсэн",
  pay: "Төлбөр баталсан",
  mismatch: "Зөрүү бүртгэсэн",
  advance: "Төлөв шинэчилсэн",
  refund: "Буцаасан",
  expire: "Хугацаа дууссан",
  note: "Дотоод тэмдэглэл",
  cancel: "Цуцалсан",
  legacy: "Төлөв шинэчилсэн",
  rules: "Төлбөр ба хүргэлтийн тохиргоо",
  settings: "Сайтын тохиргоо",
};
function History({ entries }: { entries: Entry[] }) {
  return (
    <div className="audit">
      {entries.map((e) => {
        const d = JSON.parse(e.detail);
        return (
          <div key={e.id}>
            <strong>{actions[e.kind] || e.kind}</strong>{" "}
            {d.status !== undefined && statusNames[d.status]}{" "}
            {d.reference && " · " + d.reference + " · " + money(d.actual)}{" "}
            {d.note && " · " + d.note}
            {d.next && (
              <div>
                {[d.previous, d.next].map((v, i) => (
                  <small key={i}>
                    {i ? "Дараа" : "Өмнө"} · {v.bank} / {v.holder} / {v.account}{" "}
                    / {v.minutes} мин
                  </small>
                ))}
              </div>
            )}
            <small>
              {dateLabel(e.created)} ·{" "}
              {e.actor === "system"
                ? "Систем"
                : e.kind === "create" || e.kind === "report"
                  ? "Захиалагч"
                  : "Админ " + e.actor.slice(-8)}
            </small>
          </div>
        );
      })}
    </div>
  );
}
function OrderActions({
  o,
  run,
  events,
}: {
  o: Order;
  run: Run;
  events: Entry[];
}) {
  const [memo, m] = useState(""),
    [actual, set] = useState(""),
    [ref, r] = useState(""),
    [ask, confirm] = useState("");
  const path = pathFor(o.method),
    n = path.indexOf(o.status),
    next = path[n + 1],
    active = ![4, 5].includes(o.status),
    paid = o.payment === "paid";
  const submit = (op: string) => {
    run("manage", {
      id: o.id,
      version: o.version,
      op,
      memo,
      actual: +actual,
      ref,
      next,
      confirm: ask === op,
    });
    confirm("");
  };
  const advance: Record<number, string> = {
    1: "Захиалга батлах",
    2: "Бэлтгэж эхлэх",
    3: "Хүргэлтэд гаргах",
    6: "Авахад бэлэн болгох",
    7: "Хүргэж өгснийг батлах",
    4: "Захиалга дуусгах",
  };
  return (
    <div className="opsBody">
      <div className="meta">
        <span>
          <small>Захиалагч</small>
          {o.name} · {o.phone}
        </span>
        <span>
          <small>Үүссэн</small>
          {dateLabel(o.created)}
        </span>
        <span>
          <small>Төлбөр</small>
          {paymentLabels[o.payment]}
        </span>
      </div>
      <p>
        {methodName(o)} ·{" "}
        {o.method === "delivery"
          ? [o.city, o.district, o.address, o.note].filter(Boolean).join(", ")
          : [o.info?.address, o.info?.hours, o.info?.pickup].join(" ")}
      </p>
      {o.items.map((x, i) => (
        <div key={i} className="row record">
          <span>
            {x.name} · {x.label} × {x.qty}
          </span>
          {money(x.price * x.qty)}
        </div>
      ))}
      <div className="row record">
        Хүргэлт <b>{money(o.fee || 0)}</b>
      </div>
      <div className="row record">
        <b>Хүлээгдэж буй дүн</b>
        <strong>{money(o.total)}</strong>
      </div>
      {o.expires && active && !paid && (
        <small>Хадгалах хугацаа · {dateLabel(o.expires)}</small>
      )}
      <div className="noprint">
        {o.payment === "review" && active && (
          <>
            <p>
              Демо банкны хуулгатай дүнг тулгана уу. Банкны системд
              холбогдоогүй.
            </p>
            <div className="fields">
              <label>
                Гүйлгээний дугаар
                <input
                  value={ref}
                  onChange={(e) => r(e.target.value)}
                  maxLength={60}
                  placeholder="TEST-001"
                />
              </label>
              <label>
                Шалгасан дүн (₮)
                <input
                  type="number"
                  min="0"
                  value={actual}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            </div>
          </>
        )}
        {o.payment === "expired" && (
          <p>
            Хоцорсон гүйлгээг тэмдэглэж, буцаалт эсвэл шинэ захиалгаар шийднэ.
            Үлдэгдэл чөлөөлөгдсөн.
          </p>
        )}
        <label>
          Дотоод тэмдэглэл
          <input
            value={memo}
            onChange={(e) => m(e.target.value)}
            maxLength={500}
            placeholder="Шалгасан зүйл, зөрүү, буцаалтын шалтгаан"
          />
        </label>
        {ask ? (
          <div className="verify">
            <strong>
              {ask === "pay"
                ? "Төлбөрийг батлах уу?"
                : ask === "cancel"
                  ? "Цуцалж үлдэгдлийг буцаах уу?"
                  : ask === "refund"
                    ? "Буцаалт хийснийг бүртгэх үү?"
                    : "Зөрүүг тэмдэглэх үү?"}
            </strong>
            <p>
              {o.id} · {money(o.total)}{" "}
              {ref && " · " + ref + " · " + money(+actual)}
            </p>
            <button className="black" onClick={() => submit(ask)}>
              Тийм, батлах
            </button>{" "}
            <button className="under" onClick={() => confirm("")}>
              Буцах
            </button>
          </div>
        ) : (
          <div className="opButtons">
            {active && ["reported", "mismatch"].includes(o.payment) && (
              <button className="black" onClick={() => submit("review")}>
                Шалгаж эхлэх
              </button>
            )}
            {o.payment === "review" && active && (
              <>
                <button
                  className="black"
                  disabled={!ref.trim() || +actual !== o.total}
                  onClick={() => confirm("pay")}
                >
                  Төлбөр батлах
                </button>
                <button
                  className="under"
                  disabled={
                    !ref.trim() ||
                    !actual ||
                    +actual === o.total ||
                    !memo.trim()
                  }
                  onClick={() => confirm("mismatch")}
                >
                  Зөрүү бүртгэх
                </button>
              </>
            )}
            {paid && active && n >= 0 && next !== undefined && (
              <button className="black" onClick={() => submit("advance")}>
                {advance[next]}
              </button>
            )}
            {paid && (
              <button
                className="under"
                disabled={!memo.trim()}
                onClick={() => confirm("refund")}
              >
                Буцаалт бүртгэх
              </button>
            )}
            {active && !paid && o.payment !== "refunded" && (
              <button className="under bad" onClick={() => confirm("cancel")}>
                Цуцлах
              </button>
            )}
            <button
              disabled={!memo.trim()}
              className="under"
              onClick={() => submit("note")}
            >
              Тэмдэглэх
            </button>
            <button
              className="under"
              onClick={(e) => {
                const d = e.currentTarget.closest("details")!;
                d.classList.add("printing");
                window.print();
                d.classList.remove("printing");
              }}
            >
              Хэвлэх
            </button>
          </div>
        )}
        <History entries={events.filter((e) => e.target === o.id)} />
      </div>
    </div>
  );
}
function Orders({
  orders,
  run,
  events,
  tab,
}: {
  orders: Order[];
  run: Run;
  events: Entry[];
  tab: number;
}) {
  const [q, set] = useState(""),
    [state, f] = useState(""),
    [pay, p] = useState(""),
    [method, m] = useState(""),
    [open, toggle] = useState("");
  const list = orders.filter(
    (o) =>
      (!state || String(o.status) === state) &&
      (!pay || pay === o.payment) &&
      (!method || method === o.method) &&
      [o.id, o.name, o.phone]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const pending = (o: Order) =>
    ["reported", "review", "mismatch"].includes(o.payment);
  if (tab === 9) list.sort((a, b) => +pending(b) - +pending(a));
  if (tab === 10)
    list.sort(
      (a, b) =>
        +(b.payment === "paid" && b.status !== 4) -
        +(a.payment === "paid" && a.status !== 4),
    );
  return (
    <div className="orderTable">
      <div className="noprint">
        <div className="fields">
          <input
            placeholder="Дугаар, нэр, утас"
            aria-label="Захиалга хайх"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <select
            aria-label="Хүлээн авах хэлбэр"
            value={method}
            onChange={(e) => m(e.target.value)}
          >
            <option value="">Хүлээн авах хэлбэр</option>
            <option value="delivery">Хүргэлт</option>
            <option value="pickup">Очиж авах</option>
          </select>
          <select
            aria-label="Төлбөрийн төлөв"
            value={pay}
            onChange={(e) => p(e.target.value)}
          >
            <option value="">Бүх төлбөр</option>
            {Object.entries(paymentLabels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Захиалгын төлөв"
            value={state}
            onChange={(e) => f(e.target.value)}
          >
            <option value="">Бүх төлөв</option>
            {statusNames.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="row record">
          <span>{list.length} захиалга</span>
          <button
            className="under"
            onClick={() => download(list)}
            disabled={!list.length}
          >
            CSV татах
          </button>
        </div>
      </div>
      {list.map((o) => (
        <details key={o.id} open={open === o.id}>
          <summary
            onClick={(e) => {
              e.preventDefault();
              toggle(open === o.id ? "" : o.id);
            }}
          >
            <span>
              {o.id} · {money(o.total)}
            </span>
            <small>
              {methodName(o)} · {statusNames[o.status]}
            </small>
            <b className={pending(o) ? "attention" : ""}>
              {paymentLabels[o.payment]}
            </b>
          </summary>
          <OrderActions key={o.version} o={o} run={run} events={events} />
        </details>
      ))}
      {!list.length && <p>Тохирох захиалга алга.</p>}
    </div>
  );
}
function Editor({
  init,
  s,
  run,
  close,
}: {
  init: Product;
  s: Settings;
  run: Run;
  close: () => void;
}) {
  const [p, set] = useState(init);
  const patch = (v: Partial<Product>) => set((old) => ({ ...old, ...v }));
  return (
    <form
      className="stack manage"
      onSubmit={(e) => {
        e.preventDefault();
        if (p.images.length) run("save", { product: p });
        else alert("Зураг оруулна уу.");
      }}
    >
      <div className="row">
        <h2>{init.name || "Шинэ бараа"}</h2>
        <button type="button" className="under" onClick={close}>
          Буцах
        </button>
      </div>
      <label>
        Барааны нэр
        <input
          value={p.name}
          required
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Ангилал
          <select
            value={p.category}
            onChange={(e) => patch({ category: e.target.value })}
          >
            {s.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Брэнд
          <select
            value={p.brand}
            onChange={(e) => patch({ brand: e.target.value })}
          >
            {s.brands.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Тайлбар
        <textarea
          value={p.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      <label>
        Үзүүлэлт (мөр тус бүрд нэг)
        <textarea
          value={p.spec}
          onChange={(e) => patch({ spec: e.target.value })}
        />
      </label>
      <Photos images={p.images} set={(images) => patch({ images })} />
      {p.variants.map((v, i) => (
        <div key={i}>
          <div className="pair variant">
            {(["label", "price", "stock"] as const).map((k, j) => (
              <label key={k}>
                {["Сонголт", "Үнэ ₮", "Үлдэгдэл"][j]}
                <input
                  type={j ? "number" : "text"}
                  required
                  min={j === 1 ? 1 : 0}
                  value={v[k]}
                  onChange={(e) =>
                    patch({
                      variants: p.variants.map((a, n) =>
                        i === n
                          ? {
                              ...a,
                              [k]: j ? Number(e.target.value) : e.target.value,
                            }
                          : a,
                      ),
                    })
                  }
                />
              </label>
            ))}
            {p.variants.length > 1 && (
              <button
                type="button"
                aria-label="Сонголт хасах"
                onClick={() =>
                  patch({ variants: p.variants.filter((_, j) => j !== i) })
                }
              >
                <X />
              </button>
            )}
          </div>
          <Photos
            single
            images={v.photo ? [v.photo] : []}
            set={(imgs) =>
              patch({
                variants: p.variants.map((a, n) =>
                  i === n ? { ...a, photo: imgs[0] } : a,
                ),
              })
            }
          />
        </div>
      ))}
      <button
        type="button"
        className="under"
        onClick={() =>
          patch({
            variants: [
              ...p.variants,
              { price: p.variants[0].price, label: "", stock: 0 },
            ],
          })
        }
      >
        Сонголт нэмэх
      </button>
      <div className="thumbs">
        {(["featured", "fresh", "archived"] as const).map((k, i) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={p[k]}
              onChange={(e) => patch({ [k]: e.target.checked })}
            />
            {["Онцлох", "Шинэ", "Архивлах"][i]}
          </label>
        ))}
      </div>
      <button className="black">Бараа хадгалах</button>
      {!!p.version && (
        <button
          type="button"
          className="bad"
          onClick={() => {
            if (confirm("Барааг бүрмөсөн устгах уу?"))
              run("delete", { product: init });
          }}
        >
          Устгах
        </button>
      )}
    </form>
  );
}
function Config({ s, run, tab }: { s: Settings; run: Run; tab: number }) {
  const [cfg, configure] = useState(s.rules),
    [shopImage, photo] = useState(s.shopImage);
  const [img, set] = useState(s.image);
  const [video, film] = useState(s.film),
    [note, setNote] = useState(""),
    [busy, wait] = useState(false);
  const caption = {
    about: "Бидний тухай",
    banner: "Нүүр хуудасны гарчиг",
    promo: "Урамшууллын зар",
    categories: "Ангилал",
    brands: "Брэнд",
    phone: "Утас",
    email: "Имэйл",
    address: "Хаяг",
    hours: "Цагийн хуваарь",
    delivery: "Хүргэлт",

    policy: "Үйлчилгээний нөхцөл",
  };
  return (
    <form
      className="stack manage"
      onSubmit={(e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.currentTarget));
        const tags = (k: string) =>
          Array.from(
            new Set(
              String(form[k])
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          );
        if (
          tab === 3 &&
          !window.confirm(
            "Төлбөр, хүргэлт болон дэлгүүрийн тохиргоог хадгалах уу?",
          )
        )
          return;
        run("settings", {
          confirm: tab === 3,
          settings: {
            ...s,
            ...form,
            rules: cfg,
            shopImage,
            film: video,
            image: img || defaults.image,
            categories: tab === 4 ? tags("categories") : s.categories,
            brands: tab === 5 ? tags("brands") : s.brands,
          },
        });
      }}
    >
      {tab === 3 && <Business rules={cfg} set={configure} />}
      {tab === 8 && (
        <>
          <h3>Дэлгүүрийн зураг</h3>
          <Photos
            single
            images={[shopImage]}
            set={(v) => photo(v[0] || defaults.shopImage)}
          />
        </>
      )}
      {tab === 8 && (
        <>
          <small>
            Онцлох болон шинэ цуглуулгад оруулах бараагаа Бүтээгдэхүүн цэснээс
            сонгоно уу.
          </small>
          {video && (
            <video
              key={video}
              muted
              playsInline
              controls
              preload="metadata"
              src={video}
              style={{ maxWidth: "100%", maxHeight: 290 }}
            />
          )}
          <label>
            Өөрийн ашиглах эрхтэй MP4 · 12 МБ хүртэл · H.264
            <input
              disabled={busy}
              type="file"
              accept="video/mp4"
              onChange={async (e) => {
                const v = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (!v) return;
                wait(true);
                setNote("Хуулж байна…");
                try {
                  if (v.type !== "video/mp4" || v.size > 12000000)
                    throw Error("12 МБ хүртэлх MP4 сонгоно уу.");
                  const res = await fetch("/api/shop", {
                    method: "POST",
                    headers: {
                      "X-Magic-Store": "1",
                      "Content-Type": "video/mp4",
                    },
                    body: v,
                  });
                  const result = (await res.json()) as {
                    url: string;
                    error: string;
                  };
                  if (!res.ok) throw Error(result.error);
                  film(result.url);
                  setNote("Бэлэн боллоо. Тохиргоогоо хадгална уу.");
                } catch (err: any) {
                  setNote(err.message);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          <small role="status">{note}</small>
          <div className="pair">
            <button type="button" className="under" onClick={() => film("")}>
              Зөвхөн зураг
            </button>
            <button
              type="button"
              className="under"
              onClick={() => {
                film(defaults.film);
                set(defaults.image);
              }}
            >
              Анхны бичлэг ба зураг
            </button>
          </div>
          <h3>Нүүр хуудасны зураг</h3>
          <Photos
            single
            images={img ? [img] : []}
            set={(v) => set(v[0] || "")}
          />
        </>
      )}
      {(Object.keys(caption) as (keyof typeof caption)[])
        .filter(
          (k) =>
            tab ===
            (["about", "banner", "promo"].includes(k)
              ? 8
              : k === "brands"
                ? 5
                : k === "categories"
                  ? 4
                  : 3),
        )
        .map((k) => (
          <label key={k}>
            {caption[k]}
            {Array.isArray(s[k]) ? " · мөр бүрд нэг" : ""}
            <textarea
              name={k}
              required={k !== "promo"}
              defaultValue={Array.isArray(s[k]) ? s[k].join("\n") : s[k]}
            />
          </label>
        ))}
      <button className="black" disabled={busy}>
        Тохиргоо хадгалах
      </button>
    </form>
  );
}
function Business({ rules, set }: { rules: Rules; set: (r: Rules) => void }) {
  const patch = (v: Partial<Rules>) => set({ ...rules, ...v });
  return (
    <>
      <h3>Дансны шилжүүлэг</h3>
      <small>
        Демо · Дансны дугаар DEMO- гэж эхэлнэ. Бодит дансны мэдээлэл бүү
        оруулаарай.
      </small>
      <div className="fields">
        {(["bank", "holder", "account"] as const).map((k, i) => (
          <label key={k}>
            {["Банкны нэр", "Данс эзэмшигч", "Дансны дугаар"][i]}
            <input
              value={rules[k]}
              required
              maxLength={100}
              pattern={k === "account" ? "DEMO-[A-Z0-9\\-]{3,30}" : undefined}
              onChange={(e) => patch({ [k]: e.target.value })}
            />
          </label>
        ))}
        <label>
          Хадгалах хугацаа (минут)
          <input
            required
            type="number"
            min={1}
            max={10080}
            value={rules.minutes}
            onChange={(e) => patch({ minutes: +e.target.value })}
          />
        </label>
      </div>
      <label>
        Шилжүүлгийн заавар
        <textarea
          required
          value={rules.instructions}
          onChange={(e) => patch({ instructions: e.target.value })}
        />
      </label>
      <h3>Хүргэлтийн бүс ба үнэ</h3>
      <label className="check">
        <input
          type="checkbox"
          checked={rules.enabled}
          onChange={(e) => patch({ enabled: e.target.checked })}
        />
        Хүргэлт идэвхтэй
      </label>
      <label>
        Үнэгүй хүргэх босго · 0 бол идэвхгүй
        <input
          type="number"
          required
          min={0}
          value={rules.threshold}
          onChange={(e) => patch({ threshold: +e.target.value })}
        />
      </label>
      {rules.zones.map((a, i) => (
        <div key={i} className="fields zone">
          {(["city", "district", "fee", "eta"] as const).map((k, j) => (
            <label key={k}>
              {["Хот, аймаг", "Дүүрэг, сум", "Хүргэлтийн үнэ", "Хугацаа"][j]}
              <input
                type={k === "fee" ? "number" : "text"}
                min={0}
                required
                value={a[k]}
                onChange={(e) =>
                  patch({
                    zones: rules.zones.map((v, n) =>
                      n !== i
                        ? v
                        : {
                            ...v,
                            [k]: k === "fee" ? +e.target.value : e.target.value,
                          },
                    ),
                  })
                }
              />
            </label>
          ))}
          <button
            type="button"
            className="under"
            disabled={rules.zones.length <= 1}
            onClick={() =>
              patch({ zones: rules.zones.filter((_, j) => j !== i) })
            }
          >
            Бүс хасах
          </button>
        </div>
      ))}
      <button
        type="button"
        className="under"
        onClick={() =>
          patch({
            zones: [
              ...rules.zones,
              { city: "", district: "", fee: 0, eta: "" },
            ],
          })
        }
      >
        Бүс нэмэх
      </button>
      <label>
        Хүргэлтийн заавар
        <textarea
          required
          value={rules.guidance}
          onChange={(e) => patch({ guidance: e.target.value })}
        />
      </label>
      <h3>Дэлгүүрээс очиж авах</h3>
      <label>
        Бараа авах заавар
        <textarea
          required
          value={rules.pickup}
          onChange={(e) => patch({ pickup: e.target.value })}
        />
      </label>
    </>
  );
}
