"use client";
import { flushSync } from "react-dom";
import {
  useEffect,
  useState,
  useRef,
  ReactNode,
  createContext,
  useContext,
} from "react";
import {
  Search,
  Truck,
  Copy,
  Landmark,
  Pause,
  Play,
  UserRound,
  Eye,
  Heart,
  ShoppingBag,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Menu,
  X,
  Plus,
  Minus,
  MapPin,
  Phone,
  Clock,
  Mail,
  Maximize2,
  Check,
  Trash2,
  SlidersHorizontal,
  Package,
  Store,
} from "lucide-react";
import {
  currency as money,
  addresses,
  pathFor,
  estimate,
  available,
  basePrice,
  viewOf,
  seed,
  defaults,
  facebook,
  Product,
  Order,
  Line,
  statusNames,
} from "../lib/store";
import {
  api,
  Shop,
  hash,
  demo,
  methodName,
  dateLabel,
  paymentLabels,
} from "./client";
import Admin from "./admin";
const context = createContext<
  Shop & {
    favs: string[];
    favorite: (id: string) => void;
    add: (p: Product, index: number, now: boolean, qty?: number) => void;
    bag: Line[];
    change: (i: number, n: number) => void;
    total: number;
    refresh: () => Promise<void>;
  }
>(null!);
const useShop = () => useContext(context);
const logo = (
  <a href="#home" className="logo" aria-label="Magic Solo">
    <img src="/img/pick.webp" alt="" />
    <img src="/img/word.webp" alt="Magic Solo" />
  </a>
);
const href = (to: string) => {
  if (location.hash === to) window.dispatchEvent(new Event("hashchange"));
  else location.hash = to;
};
const nav = [
  ["#track", "Захиалга"],
  ["#about", "Бидний тухай"],
  ["#contact", "Холбоо барих"],
];
const cat = (c: string) => hash("category", c);
const pd = (p: Product) => hash("product", p.id);
const read = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
};
const save = (key: string, data: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
};
const matches = (p: Product, q: string) =>
  [p.name, p.brand, p.category, p.spec, ...p.variants.map((v) => v.label)]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
function Modal({
  title,
  close,
  children,
  cls = "",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  cls?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    const zoom = el.querySelector(".zoomimg");
    if (zoom) {
      const center = () => {
        zoom.scrollLeft = (zoom.scrollWidth - zoom.clientWidth) / 2;
        zoom.scrollTop = (zoom.scrollHeight - zoom.clientHeight) / 2;
      };
      center();
      zoom
        .querySelector("img")
        ?.addEventListener("load", center, { once: true });
    }
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={cls}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div
        className="inside"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) close();
        }}
      >
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Хаах" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function SearchBox() {
  const { products } = useShop(),
    [q, set] = useState("");
  const recent: string[] = read("ms-recent");
  const found = products.filter((p) => matches(p, q));
  return (
    <>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim())
            save(
              "ms-recent",
              [q.trim(), ...recent.filter((x) => x !== q.trim())].slice(0, 4),
            );
          href(hash("search", q.trim()));
        }}
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Гитар, төгөлдөр хуур…"
          aria-label="Бараа хайх"
        />
        <button className="black">Хайх</button>
      </form>
      <p>{q ? "Хайлтын илэрц · " + found.length : "Бараа санал болгох"}</p>
      {!q && recent.length > 0 && (
        <div className="recent">
          <small>Сүүлд хайсан</small>
          {recent.map((x) => (
            <button key={x} onClick={() => set(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {!found.length && (
        <p>
          Илэрц олдсонгүй. Нэрээ товчлох эсвэл{" "}
          <a className="under" href="#catalog">
            бүх барааг үзээрэй.
          </a>
        </p>
      )}
      {found.slice(0, 6).map((p) => (
        <a className="mini" key={p.id} href={pd(p)}>
          <img src={p.images[0]} alt="" />
          <span>
            {p.name}
            <small>
              {p.brand} · {money(basePrice(p))}
            </small>
          </span>
          <ChevronRight size={17} />
        </a>
      ))}
    </>
  );
}
function categories(s: Shop["settings"], products: Product[]) {
  return s.categories.filter((c) => products.some((p) => p.category === c));
}
export default function Home() {
  const [shop, setShop] = useState<Shop>({
      products: seed,
      settings: defaults,
      access: "loading",
    }),
    [url, setUrl] = useState("home"),
    [panel, open] = useState(""),
    [bag, setBag] = useState<Line[]>([]),
    [favs, setFavs] = useState<string[]>([]),
    [error, err] = useState("");
  const refresh = async () => {
    try {
      setShop(await api<Shop>());
      err("");
    } catch {
      err("Мэдээлэл шинэчлэгдсэнгүй. Дахин ачаална уу.");
    }
  };
  useEffect(() => {
    let eventful = false;
    function navigate() {
      const swap = () => {
        setUrl(location.hash.slice(1) || "home");
        open("");
        window.scrollTo(0, 0);
      };
      if (
        eventful &&
        !/^(#admin|#checkout|#confirmed|#track)/.test(location.hash) &&
        document.startViewTransition &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        document.startViewTransition(() => {
          flushSync(swap);
        });
      } else swap();
      eventful = true;
    }
    navigate();
    refresh();
    setBag(read("ms-cart"));
    setFavs(read("ms-fav"));
    window.addEventListener("hashchange", navigate);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const { settings: s, products } = shop,
    cs = categories(s, products);
  const [route, raw = "", option] = url.split("/");
  useEffect(() => {
    document.title =
      (
        {
          cart: "Сагс",
          checkout: "Захиалга",
          track: "Захиалга хянах",
          admin: "Удирдлага",
          contact: "Холбоо барих",
          catalog: "Бүх бараа",
          about: "Бидний тухай",
        } as Record<string, string>
      )[route]?.concat(" | Magic Solo") || "Magic Solo — Хөгжмийн дэлгүүр";
  }, [route]);
  let param = "";
  try {
    param = decodeURIComponent(raw);
  } catch {}
  const favorite = (id: string) => {
    const a = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(a);
    save("ms-fav", a);
  };
  const update = (next: Line[]) => {
    setBag(next);
    save("ms-cart", next);
    sessionStorage.removeItem("ms-nonce");
  };
  const change = (i: number, n: number) =>
    update(
      bag.map((v, j) => (j === i ? { ...v, qty: n } : v)).filter((v) => v.qty),
    );
  const add = (p: Product, i: number, now: boolean, qty = 1) => {
    const { label, price, stock } = p.variants[i],
      j = bag.findIndex((x) => x.id === p.id && x.label === label);
    if (j < 0)
      update([
        ...bag,
        { id: p.id, label, price, qty: Math.min(qty, stock, 99) },
      ]);
    else if (bag[j].qty < Math.min(99, stock))
      change(j, Math.min(stock, 99, bag[j].qty + qty));
    if (now) href("#checkout");
    else open("cart");
  };
  const total = bag.reduce((n, v) => n + v.price * v.qty, 0);
  const links = nav.map(([path, name]) => (
    <a
      key={path}
      href={path}
      aria-current={path === "#" + route ? "page" : undefined}
    >
      {name}
    </a>
  ));
  const catalogLinks = (
    <>
      <a href="#catalog">Бүх бараа</a>
      <a href="#new">Шинэ бараа</a>
      <a href="#brands">Брэндүүд</a>
      {cs.map((c) => (
        <a key={c} href={cat(c)}>
          {c}
        </a>
      ))}
    </>
  );
  const close = () => open("");
  const product = products.find((p) => p.id === param);
  if (route === "admin") return <Admin shop={shop} refresh={refresh} />;
  return (
    <context.Provider
      value={{ ...shop, favs, favorite, bag, add, total, change, refresh }}
    >
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Агуулга руу очих
      </a>
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: "absolute" }}
      >
        <defs>
          <filter id="goldink" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2 1 0 0 -0.12"
            />
          </filter>
        </defs>
      </svg>
      <header
        className={route === "home" && !s.promo ? "overlay" : ""}
        onMouseLeave={() => {
          if (panel === "mega") close();
        }}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) close();
        }}
      >
        <div className="mast wrap">
          <button
            className="mobile icon"
            aria-label="Цэс"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
          {logo}
          <nav>
            <a
              href="#home"
              aria-current={route === "home" ? "page" : undefined}
            >
              Нүүр
            </a>
            <button
              onClick={() => open(panel === "mega" ? "" : "mega")}
              aria-expanded={panel === "mega"}
            >
              Бүтээгдэхүүн <ChevronDown size={16} />
            </button>
            {links}
          </nav>
          <div className="tools">
            <button
              className="icon"
              aria-label="Хайх"
              onClick={() => open("search")}
            >
              <Search />
            </button>
            <a
              aria-label="Миний бүртгэл"
              className="icon account"
              href="#account"
            >
              <UserRound />
            </a>
            <a href="#favorites" aria-label="Хадгалсан" className="icon fav">
              <Heart fill={favs.length ? "currentColor" : "none"} />
            </a>
            <button
              className="icon"
              aria-label="Сагс"
              onClick={() => open("cart")}
            >
              <ShoppingBag />
              <b>{bag.reduce((n, v) => n + v.qty, 0)}</b>
            </button>
          </div>
        </div>
        {panel === "mega" && (
          <div className="mega wrap">
            <div className="megaLinks">{catalogLinks}</div>
            <a href="#new">
              <img src="/img/c1.webp" alt="" />
              Шинэ бараа
            </a>
            <a href="#featured">
              <img src="/img/c2.webp" alt="" />
              Онцлох хөгжим
            </a>
          </div>
        )}
      </header>
      {error && (
        <button className="warning" onClick={refresh}>
          {error}
        </button>
      )}
      {s.promo && <div className="promo">{s.promo}</div>}
      <main
        key={url}
        id="main"
        tabIndex={-1}
        onClick={() => {
          if (panel === "mega") close();
        }}
      >
        {route === "home" ? (
          <Landing />
        ) : route === "account" ? (
          <section className="narrow">
            <h1>Миний бүртгэл</h1>
            <div className="menu">
              {shop.access === "guest" ? (
                <a
                  target="_top"
                  className="black"
                  href="/signin-with-chatgpt?return_to=%2F%23account"
                >
                  ChatGPT-ээр нэвтрэх
                </a>
              ) : (
                <a href="#track">Миний захиалгууд</a>
              )}
              <a href="#favorites">Хадгалсан бараа ({favs.length})</a>
              <a href="#cart">Сагс ({bag.length})</a>
              {shop.access === "admin" && <a href="#admin">Удирдлага</a>}
            </div>
          </section>
        ) : route === "product" ? (
          product ? (
            <Details
              key={url}
              p={product}
              initial={
                option &&
                /^\d+$/.test(option) &&
                product.variants[Number(option)]
                  ? Number(option)
                  : undefined
              }
            />
          ) : (
            <Empty />
          )
        ) : route === "cart" ? (
          <section className="narrow">
            <h1>Сагс</h1>
            <Cart />
          </section>
        ) : route === "checkout" ? (
          <Checkout
            done={() => {
              update([]);
              refresh();
            }}
          />
        ) : route === "track" || route === "confirmed" ? (
          <Tracking number={param} confirmed={route === "confirmed"} />
        ) : ["about", "contact", "policies", "delivery"].includes(route) ? (
          <Info route={route} />
        ) : route === "brands" ? (
          <section className="wrap block">
            <Brands />
          </section>
        ) : (
          <Catalog route={route} param={param} />
        )}
      </main>
      <footer className="wrap">
        <div>
          {logo}
          <p>
            Хөгжмийн дэлгүүр
            <br />
            {s.address}
            <br />
            {s.hours}
          </p>
        </div>
        <div>
          <b>Дэлгүүр</b>
          <a href="#catalog">Бүх бараа</a>
          <a href="#brands">Брэндүүд</a>
          {links}
        </div>
        <div>
          <b>Тусламж</b>
          <a href="#track">Захиалга хянах</a>
          <a href="#delivery">Хүргэлт, төлбөр</a>
          <a href="#policies">Үйлчилгээний нөхцөл</a>
          {shop.access === "admin" && <a href="#admin">Админ</a>}
        </div>
        <div>
          <b>Холбоо барих</b>
          <a href={"tel:" + s.phone}>{s.phone}</a>
          <a href={"mailto:" + s.email}>{s.email}</a>
          <a href={facebook} target="_blank" rel="noreferrer">
            Facebook
          </a>
        </div>
        <small>© Magic Solo Music Store · {demo}</small>
      </footer>
      {panel && panel !== "mega" && (
        <Modal
          close={close}
          cls={panel === "menu" ? "left" : ""}
          title={
            { cart: "Миний сагс", menu: "Цэс", search: "Хайлт" }[panel] || ""
          }
        >
          {panel === "cart" ? (
            <Cart />
          ) : panel === "search" ? (
            <SearchBox />
          ) : (
            <div className="menu">
              <a href="#home">Нүүр</a>
              {links}
              <a href="#account">Миний бүртгэл</a>
              <details open>
                <summary>Бүтээгдэхүүн</summary>
                <div>{catalogLinks}</div>
              </details>
              <a href="#favorites">Хадгалсан</a>
            </div>
          )}
        </Modal>
      )}
    </context.Provider>
  );
}
function Reveal() {
  const [active, set] = useState(false);
  useEffect(() => {
    if (
      !["", "#home"].includes(location.hash) ||
      matchMedia("(prefers-reduced-motion:reduce)").matches
    )
      return;
    try {
      if (sessionStorage.getItem("ms-brand")) return;
      const mark = setTimeout(() => sessionStorage.setItem("ms-brand", "1"), 0);
      set(true);
      const clear = () => set(false);
      const timer = setTimeout(clear, 1200);
      window.addEventListener("pointerdown", clear, { once: true });
      window.addEventListener("keydown", clear, { once: true });
      return () => {
        clearTimeout(mark);
        clearTimeout(timer);
        window.removeEventListener("pointerdown", clear);
        window.removeEventListener("keydown", clear);
      };
    } catch {}
  }, []);
  return active ? (
    <div className="reveal" aria-hidden>
      <div>
        <img alt="" src="/img/pick.webp" />
      </div>
    </div>
  ) : null;
}
function Film() {
  const { settings: s } = useShop();
  const ref = useRef<HTMLVideoElement>(null),
    position = useRef<HTMLSpanElement>(null);
  const [playing, play] = useState(false),
    [failed, fail] = useState(false),
    [ready, loaded] = useState(false);
  const manual = useRef(false);
  const start = (v: HTMLVideoElement) => {
    if (!v.getAttribute("src"))
      v.src =
        s.film === defaults.film && matchMedia("(max-width:650px)").matches
          ? "/film/phone.mp4"
          : s.film;
    v.muted = true;
    v.play().catch(() => play(false));
  };
  useEffect(() => {
    const v = ref.current;
    if (!v || !s.film || failed) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    manual.current = reduced.matches || !!saveData;
    let visible = false;
    const update = () => {
      if (document.hidden || !visible || manual.current) v.pause();
      else start(v);
    };
    const preference = () => {
      manual.current = reduced.matches;
      update();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(v);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", preference);
    return () => {
      io.disconnect();
      v.pause();
      reduced.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", update);
    };
  }, [s.film, failed]);
  const split = s.banner.split("\n");
  return (
    <section className="film">
      <picture>
        {s.image === defaults.image && (
          <source media="(max-width:650px)" srcSet="/img/phone.webp" />
        )}
        <img src={s.image} alt="" fetchPriority="high" />
      </picture>
      {s.film && !failed && (
        <video
          aria-hidden
          ref={ref}
          muted
          playsInline
          loop
          preload="none"
          className={ready ? "running" : ""}
          onError={() => fail(true)}
          onPlaying={() => {
            play(true);
            loaded(true);
          }}
          onPause={() => play(false)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (position.current && v.duration)
              position.current.style.transform =
                "scaleX(" + v.currentTime / v.duration + ")";
          }}
        />
      )}
      <div className="cinema" />
      <div className="campaign">
        <div className="eyebrow">
          <span className="frequency" aria-hidden>
            {[5, 10, 16, 8, 22, 14, 6, 11, 4].map((h, k) => (
              <i style={{ height: h }} key={k} />
            ))}
          </span>
          ХӨГЖМИЙН ДЭЛГҮҮР <span>·</span> 1998 ОНООС
        </div>
        <h1>
          {split.map((line, i) => (
            <span key={i}>
              <span>{line}</span>
            </span>
          ))}
        </h1>
        <p>Анхны аккордоос тайзны тоглолт хүртэл.</p>
        <a href="#catalog" className="gold" aria-label="Бүх барааг үзэх">
          Бүх барааг үзэх
        </a>
      </div>
      <div className="filmEnd">
        <button
          className="discover"
          onClick={() =>
            document.querySelector(".explore")?.scrollIntoView({
              behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
                ? "instant"
                : "smooth",
            })
          }
        >
          <span className="mouse">
            <i />
          </span>
          Төрлөөр үзэх
        </button>
        {s.film && !failed && (
          <div className="transport">
            <div className="meter">
              <span ref={position} />
            </div>
            <button
              aria-label={playing ? "Бичлэг зогсоох" : "Бичлэг тоглуулах"}
              onClick={() => {
                const v = ref.current!;
                manual.current = !v.paused;
                if (v.paused) start(v);
                else v.pause();
              }}
            >
              {playing ? (
                <Pause size={16} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
const maps = (address: string) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(
    address === defaults.address ? "Galleria Ulaanbaatar Mongolia" : address,
  );
function Spotlight({ list }: { list: Product[] }) {
  const [index, set] = useState(0);
  const p = list[index] || list[0];
  if (!p) return null;
  return (
    <section className="spotlight wrap">
      <div className="spotRow">
        <h2>Онцлох хөгжим</h2>
        <a className="under" href="#featured">
          Бүгдийг үзэх
        </a>
      </div>
      <div className="spread">
        <div className="studio">
          <a href={pd(p)} key={p.id}>
            <img alt={p.name} src={p.images[0]} loading="lazy" />
          </a>
          <Like id={p.id} />
          <div className="slideCount">
            0{index + 1} <i /> 0{list.length}
          </div>
        </div>
        <div className="spCopy">
          <div key={p.id}>
            <div className="eyebrow">
              <i />
              {p.category.toUpperCase()}
            </div>
            <h2>{p.name}</h2>
            <b>{money(basePrice(p))}</b>
            <p>{p.description}</p>
            <a href={pd(p)} className="black">
              Дэлгэрэнгүй үзэх <ChevronRight size={16} />
            </a>
          </div>
          <div className="strip">
            {list.map((x, i) => (
              <button
                key={x.id}
                aria-label={x.name}
                aria-pressed={i === index}
                onClick={() => set(i)}
              >
                <img src={x.images[0]} loading="lazy" alt="" />
              </button>
            ))}
          </div>
          <small>Демо загвар, жишээ үнэ</small>
        </div>
      </div>
    </section>
  );
}
function Comparison({ list }: { list: Product[] }) {
  const [items, set] = useState<string[]>([]),
    [seen, toggle] = useState(false);
  const group = list.filter((p) => items.includes(p.id));
  const active = group[0]?.category;
  const change = (p: Product) =>
    set(
      items.includes(p.id)
        ? items.filter((x) => x !== p.id)
        : [...group.map((x) => x.id), p.id],
    );
  return (
    <>
      <Grid
        list={list}
        compare={{ items, change, active, max: group.length >= 3 }}
      />
      {group.length > 0 && (
        <div className="compareBar">
          <span>
            {active} · {group.length}/3
          </span>
          <button
            className="gold"
            onClick={() => toggle(true)}
            disabled={group.length < 2}
          >
            Харьцуулах
          </button>
          <button
            className="icon"
            aria-label="Сонголт цэвэрлэх"
            onClick={() => set([])}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {seen && (
        <Modal cls="peek" title="Харьцуулах" close={() => toggle(false)}>
          <small>{demo}</small>
          <div className="compareGrid">
            {group.map((p) => (
              <a key={p.id} href={pd(p)}>
                <div className="pic">
                  <img src={p.images[0]} alt="" />
                </div>
                <h3>{p.name}</h3>
                <b>{money(basePrice(p))}</b>
                <p>{p.spec}</p>
                <small>
                  {available(p)} ширхэг ·{" "}
                  {p.variants.map((v) => v.label).join(", ")}
                </small>
              </a>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
function Landing() {
  const { settings: s, products } = useShop(),
    rail = useRef<HTMLDivElement>(null);
  const cs = categories(s, products);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("arrived");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px 5% 0px" },
    );
    document
      .querySelectorAll(".reel,.craft,.live,.story,.shelf")
      .forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const shift = (n: number) => {
    const el = rail.current!;
    if (!el.firstElementChild) return;
    const max = el.scrollWidth - el.clientWidth;
    el.scrollTo({
      left:
        n > 0 && el.scrollLeft >= max - 3
          ? 0
          : n < 0 && el.scrollLeft < 2
            ? max
            : el.scrollLeft +
              n *
                (el.firstElementChild.clientWidth +
                  parseFloat(getComputedStyle(el).columnGap)),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
  return (
    <>
      <Reveal />
      <Film key={s.film + s.image} />
      <section className="explore wrap">
        <div className="row">
          <h2>Хөгжмөө сонгоорой</h2>
          {cs.length > 3 && (
            <Controls prev={() => shift(-1)} next={() => shift(1)} />
          )}
        </div>
        <div className="rail reel" ref={rail}>
          {cs.map((c) => {
            const idx = defaults.categories.indexOf(c);
            const asset = [
              "c1",
              "c2",
              "c3",
              "c4",
              "c5",
              "c6",
              "a6",
              "b0",
              "b4",
            ][idx];
            return (
              <a
                key={c}
                className={idx > 5 || idx < 0 ? "pale" : ""}
                href={cat(c)}
              >
                <img
                  src={
                    asset
                      ? "/img/" + asset + ".webp"
                      : products.find((p) => p.category === c)!.images[0]
                  }
                  loading="lazy"
                  alt=""
                />
                <strong>{c}</strong>
              </a>
            );
          })}
        </div>
      </section>
      <Spotlight list={products.filter((p) => p.featured).slice(0, 5)} />
      <section className="craft">
        <div>
          <img
            src="/img/hero.webp"
            loading="lazy"
            alt="Гитарын модон их бие, чавхдас, соронзон мэдрэгч"
          />
        </div>
        <div className="wrap">
          <div className="eyebrow">
            <i />
            ЦАХИЛГААН ГИТАР
          </div>
          <h2>
            Чавхдаснаас
            <br />
            эхлэх аялгуу
          </h2>
          <p>
            Нэг аккордыг гитарын хүзүүнд ойрхон, дараа нь гүүрний дэргэд тоглоод
            үзээрэй. Хурууны байрлал өөрчлөгдөхөд л зөөлөн өнгө хэрхэн цангинаж
            эхлэхийг сонсоно.
          </p>
          <a className="under" href={hash("search", "цахилгаан гитар")}>
            Цахилгаан гитар үзэх
          </a>
        </div>
      </section>
      <Shelf
        title="Шинэ бараа"
        list={products
          .filter((p) => p.fresh)
          .sort(
            (a, b) =>
              Number(b.id.startsWith("edition")) -
              Number(a.id.startsWith("edition")),
          )}
        to="#new"
      />
      <section className="live">
        <img
          src="/img/live.webp"
          alt="Тайзан дээрх гитарчин, жишээ зураг"
          loading="lazy"
        />
        <div>
          <h2>Тайз таных.</h2>
          <a className="outline" href="#catalog">
            Каталог үзэх
          </a>
        </div>
      </section>
      <Story home />
      <section className="visit wrap">
        <div>
          <MapPin />
          {s.address}
        </div>
        <div>
          <Clock />
          {s.hours}
        </div>
        <a
          href={maps(s.address)}
          target="_blank"
          rel="noreferrer"
          className="under"
        >
          Газрын зураг
        </a>
      </section>
    </>
  );
}
function Controls({ prev, next }: { prev: () => void; next: () => void }) {
  return (
    <div className="controls">
      <button aria-label="Өмнөх" onClick={prev}>
        <ChevronLeft />
      </button>
      <button aria-label="Дараах" onClick={next}>
        <ChevronRight />
      </button>
    </div>
  );
}
function Brands() {
  const { products, settings } = useShop();
  return (
    <div className="brands">
      <h2>Брэндээр сонгох</h2>
      <small>Туршилтын брэндүүд</small>
      <div>
        {settings.brands
          .filter((b) => products.some((p) => p.brand === b))
          .map((b) => (
            <a key={b} href={hash("brand", b)}>
              {b}
            </a>
          ))}
      </div>
    </div>
  );
}
function Shelf({
  title,
  list,
  to,
}: {
  title: string;
  list: Product[];
  to: string;
}) {
  return list.length ? (
    <section className="wrap shelf">
      <div className="row">
        <h2>{title}</h2>
        <a className="under" href={to}>
          Бүгдийг үзэх
        </a>
      </div>
      <small>{demo}</small>
      <Grid list={list.slice(0, 4)} />
    </section>
  ) : null;
}
function Like({ id }: { id: string }) {
  const { favs, favorite } = useShop(),
    yes = favs.includes(id);
  return (
    <button
      className="icon like"
      aria-pressed={yes}
      onClick={() => favorite(id)}
      aria-label={yes ? "Хадгалснаас хасах" : "Хадгалах"}
    >
      <Heart size={21} fill={yes ? "currentColor" : "none"} />
    </button>
  );
}
function Grid({
  list,
  compare,
}: {
  list: Product[];
  compare?: {
    items: string[];
    change: (p: Product) => void;
    active?: string;
    max: boolean;
  };
}) {
  const [variants, select] = useState<Record<string, number>>({});
  const [peek, show] = useState<Product | null>(null);
  return (
    <div className="grid">
      {list.map((p) => {
        const i = variants[p.id] ?? 0,
          v = p.variants[i] || p.variants[0];
        return (
          <article key={p.id}>
            <a href={variants[p.id] === undefined ? pd(p) : pd(p) + "/" + i}>
              <div className="pic">
                <img
                  key={i}
                  loading="lazy"
                  src={viewOf(p, v.label)}
                  alt={p.name}
                />
              </div>
              <small>
                {p.brand} · {p.spec.split("\n")[0]}
              </small>
              <h3>{p.name}</h3>
              {money(v.price)}
              {!v.stock && <small>Дууссан</small>}
            </a>
            <Like id={p.id} />
            <button
              className="quick icon"
              onClick={() => show(p)}
              aria-label={"Товч үзэх · " + p.name}
            >
              <Eye size={19} />
            </button>
            <div className="cardOptions">
              {p.variants.length > 1 && (
                <div>
                  {p.variants.map((a, j) => (
                    <button
                      key={a.label}
                      aria-label={p.name + " · " + a.label}
                      aria-pressed={j === i}
                      onClick={() => select({ ...variants, [p.id]: j })}
                    >
                      <img loading="lazy" src={viewOf(p, a.label)} alt="" />
                    </button>
                  ))}
                </div>
              )}
              {compare &&
                (!compare.active || compare.active === p.category) && (
                  <button
                    className="cmp"
                    aria-pressed={compare.items.includes(p.id)}
                    disabled={compare.max && !compare.items.includes(p.id)}
                    onClick={() => compare.change(p)}
                  >
                    {compare.items.includes(p.id)
                      ? "✓ Сонгосон"
                      : "＋ Харьцуулах"}
                  </button>
                )}
            </div>
          </article>
        );
      })}
      {peek && (
        <Modal cls="peek" title="Товч үзэх" close={() => show(null)}>
          <Details
            p={peek}
            initial={variants[peek.id]}
            close={() => show(null)}
          />
        </Modal>
      )}
    </div>
  );
}
function Empty({ text = "Бараа олдсонгүй" }: { text?: string }) {
  return (
    <div className="empty">
      <ShoppingBag />
      <h3>{text}</h3>
      <a className="black" href="#catalog">
        Бүх барааг үзэх
      </a>
    </div>
  );
}
function Catalog({ route, param }: { route: string; param: string }) {
  const { products, settings: s, favs } = useShop();
  const [category, c] = useState(route === "category" ? param : ""),
    [brand, b] = useState(route === "brand" ? param : ""),
    [spec, t] = useState(""),
    [stock, k] = useState(""),
    [min, l] = useState(""),
    [max, h] = useState(""),
    [sort, o] = useState(""),
    [show, toggle] = useState(false);
  const base = products.filter((p) =>
    route === "favorites"
      ? favs.includes(p.id)
      : route === "new"
        ? p.fresh
        : route === "featured"
          ? p.featured
          : route === "search"
            ? matches(p, param)
            : true,
  );
  const list = base.filter(
    (p) =>
      (!category || p.category === category) &&
      (!brand || p.brand === brand) &&
      (!spec || p.spec.split("\n").includes(spec)) &&
      (!stock || !!available(p) === (stock === "Бэлэн")) &&
      p.variants.some((v) => v.price >= +min && (!max || v.price <= +max)),
  );
  if (sort)
    list.sort(
      (a, b) => (basePrice(a) - basePrice(b)) * (sort === "low" ? 1 : -1),
    );
  const title =
    (
      {
        new: "Шинэ бараа",
        featured: "Онцлох хөгжим",
        favorites: "Хадгалсан бараа",
        category: category || "Бүх бараа",
        brand: brand || "Бүх бараа",
        search: "Хайлт · " + param,
      } as Record<string, string>
    )[route] || "Бүх бараа";
  const select = (
    caption: string,
    opts: string[],
    v: string,
    update: (v: string) => void,
  ) => (
    <label>
      {caption}
      <select value={v} onChange={(e) => update(e.target.value)}>
        <option value="">Бүгд</option>
        {opts.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="wrap block">
      <a href="#home" className="crumb">
        Нүүр
      </a>
      <h1>{title}</h1>
      <small>{demo}</small>
      <div className="collectionLinks">
        {categories(s, products).map((x) => (
          <a
            href={cat(x)}
            aria-current={x === category ? "page" : undefined}
            key={x}
          >
            {x}
          </a>
        ))}
      </div>
      <div className="row bar">
        <button onClick={() => toggle(!show)} className="filter">
          <SlidersHorizontal size={18} /> Шүүлтүүр
        </button>
        <b>{list.length} бараа</b>
        <select
          aria-label="Эрэмбэлэх"
          value={sort}
          onChange={(e) => o(e.target.value)}
        >
          <option value="">Эрэмбэлэх</option>
          <option value="low">Үнэ өсөхөөр</option>
          <option value="high">Үнэ буурахаар</option>
        </select>
      </div>
      <div className="catalog">
        <aside className={show ? "show" : ""}>
          {select("Төрөл", s.categories, category, c)}
          {select("Брэнд", s.brands, brand, b)}
          <label>
            Үнэ (₮)
            <span className="pair">
              <input
                type="number"
                min="0"
                placeholder="Доод"
                value={min}
                onChange={(e) => l(e.target.value)}
              />
              <input
                type="number"
                min="0"
                placeholder="Дээд"
                value={max}
                onChange={(e) => h(e.target.value)}
              />
            </span>
          </label>
          {select("Үлдэгдэл", ["Бэлэн", "Дууссан"], stock, k)}
          {select(
            "Үзүүлэлт",
            Array.from(
              new Set(
                products.flatMap((p) => p.spec.split("\n")).filter(Boolean),
              ),
            ),
            spec,
            t,
          )}
          <button
            className="under"
            onClick={() => [c, b, t, k, l, h, o].forEach((fn) => fn(""))}
          >
            Шүүлтүүр арилгах
          </button>
        </aside>
        {list.length ? (
          <Comparison
            key={[category, brand, min, max, stock, spec].join("|")}
            list={list}
          />
        ) : (
          <Empty
            text={
              route === "favorites"
                ? "Хадгалсан бараа алга"
                : "Тохирох бараа олдсонгүй"
            }
          />
        )}
      </div>
    </section>
  );
}
function Details({
  p,
  close,
  initial,
}: {
  p: Product;
  close?: () => void;
  initial?: number;
}) {
  const { products, add } = useShop(),
    [qty, count] = useState(1),
    [image, set] = useState(0),
    [variant, choose] = useState(
      initial ??
        Math.max(
          0,
          p.variants.findIndex((x) => x.stock > 0),
        ),
    ),
    [zoom, z] = useState(false);
  const v = p.variants[variant] || p.variants[0];
  const src = viewOf(p, v.label),
    photos = v.photo ? [src] : p.images;
  const detail = photos.length === 1 && image === 1;
  const buy = (now: boolean) => {
    close?.();
    add(p, variant, now, qty);
  };
  return (
    <>
      <section className={close ? "product" : "wrap block product"}>
        <a
          className="crumb"
          href={close ? pd(p) + "/" + variant : cat(p.category)}
        >
          {close ? "Дэлгэрэнгүй үзэх →" : p.category}
        </a>
        <div className="split">
          <div>
            <button
              className={"large pic" + (detail ? " detail" : "")}
              aria-label={close ? "Бараа үзэх" : "Зураг томруулах"}
              onClick={() => (close ? href(pd(p) + "/" + variant) : z(true))}
            >
              <img key={src + image} src={photos[image] || src} alt={p.name} />
              <Maximize2 />
            </button>
            <div className="thumbs">
              {(photos.length === 1 ? [src, src] : photos).map((src, i) => (
                <button
                  key={i}
                  onClick={() => set(i)}
                  aria-pressed={image === i}
                >
                  <img
                    className={photos.length === 1 && i ? "macro" : ""}
                    src={src}
                    alt={
                      photos.length === 1 && i ? "Ойроос" : "Зураг " + (i + 1)
                    }
                  />
                </button>
              ))}
            </div>
            <small>
              Жишээ зураг. Сонгосон өнгө, хийцээс ялгаатай байж болно.
            </small>
          </div>
          <div>
            <small>{p.brand}</small>
            <div className="row">
              <h1>{p.name}</h1>
              <Like id={p.id} />
            </div>
            <h3>{money(v.price)}</h3>
            <p>{p.description}</p>
            <div className="thumbs">
              {p.variants.map((x, i) => (
                <button
                  key={i}
                  onClick={() => {
                    choose(i);
                    set(0);
                    count(1);
                  }}
                  aria-pressed={variant === i}
                >
                  {x.label}
                </button>
              ))}
            </div>
            <small>
              {v.stock ? "Туршилтын үлдэгдэл · " + v.stock + " ш" : "Дууссан"}
            </small>
            <div className="counter quantity">
              <button
                aria-label="Тоо хасах"
                disabled={qty <= 1}
                onClick={() => count(qty - 1)}
              >
                <Minus />
              </button>
              <output>{qty}</output>
              <button
                aria-label="Тоо нэмэх"
                disabled={qty >= Math.min(99, v.stock)}
                onClick={() => count(qty + 1)}
              >
                <Plus />
              </button>
              {qty > 1 && <b>{money(qty * v.price)}</b>}
            </div>
            <div className="pair buttons">
              <button
                disabled={!v.stock}
                className="black"
                onClick={() => buy(false)}
              >
                Сагсанд нэмэх
              </button>
              <button
                disabled={!v.stock}
                className="gold"
                onClick={() => buy(true)}
              >
                Шууд авах
              </button>
            </div>
            <div className="receive">
              <span>
                <Truck size={18} />
                Хүргэлтээр авах
              </span>
              <span>
                <Store size={18} />
                Дэлгүүрээс очиж авах
              </span>
            </div>
            <small>{demo}</small>
            <details open={!close}>
              <summary>Үзүүлэлт</summary>
              <p>{p.spec}</p>
            </details>
            <details>
              <summary>Хүргэлт, төлбөр</summary>
              <Delivery />
            </details>
          </div>
        </div>
      </section>
      {!close && (
        <Shelf
          title="Мөн сонирхоорой"
          list={products
            .filter((x) => x.id !== p.id)
            .sort(
              (a, b) =>
                Number(b.category === p.category) -
                Number(a.category === p.category),
            )}
          to="#catalog"
        />
      )}
      {zoom && (
        <Modal title={p.name} cls="zoom" close={() => z(false)}>
          <div className="thumbs">
            {photos.length > 1 &&
              photos.map((x, i) => (
                <button
                  key={x + i}
                  aria-pressed={image === i}
                  onClick={() => set(i)}
                >
                  <img src={x} alt={"Зураг " + (i + 1)} />
                </button>
              ))}
          </div>
          <div className="zoomimg">
            <img key={src + image} src={photos[image] || src} alt={p.name} />
          </div>
        </Modal>
      )}
    </>
  );
}
function Cart({ compact = false }: { compact?: boolean }) {
  const { bag, change, total, products } = useShop();
  if (!bag.length) return <Empty text="Таны сагс хоосон байна" />;
  let ok = true;
  const items = bag.map((x, i) => {
    const p = products.find((p) => p.id === x.id),
      v = p?.variants.find((v) => v.label === x.label);
    const invalid = !p || !v || v.price !== x.price || v.stock < x.qty;
    if (invalid) ok = false;
    return (
      <div key={i} className="mini cartline">
        {p && (
          <a href={pd(p)}>
            <img alt={p.name} src={viewOf(p, x.label)} />
          </a>
        )}
        <div>
          <b>{p?.name || "Бараа алга"}</b>
          <small>
            {x.label} × {x.qty}
          </small>
          {invalid && (
            <small className="bad">
              Үнэ эсвэл үлдэгдэл өөрчлөгдсөн. Дахин сонгоно уу.
            </small>
          )}
          {!compact && (
            <div className="counter">
              <button
                aria-label="Хасах"
                disabled={x.qty === 1}
                onClick={() => change(i, x.qty - 1)}
              >
                <Minus />
              </button>
              {x.qty}
              <button
                aria-label="Нэмэх"
                disabled={x.qty >= Math.min(99, v?.stock || 0)}
                onClick={() => change(i, x.qty + 1)}
              >
                <Plus />
              </button>
              <button aria-label="Устгах" onClick={() => change(i, 0)}>
                <Trash2 />
              </button>
            </div>
          )}
        </div>
        <b>{money(x.qty * x.price)}</b>
      </div>
    );
  });
  return (
    <div>
      {items}
      <div className="row bar">
        <b>Барааны дүн</b>
        <b>{money(total)}</b>
      </div>
      <small>Хүргэлтийг бүсээр тооцно. Дэлгүүрээс авахад үнэгүй.</small>
      <a className="under" href="#catalog">
        Үргэлжлүүлэн үзэх
      </a>
      {compact ? (
        <a className="under" href="#cart">
          Сагсаа засах
        </a>
      ) : (
        ok && (
          <>
            <a className="black wide" href="#checkout">
              Захиалах
            </a>
            <a className="cartLink under" href="#cart">
              Сагсаа үзэх
            </a>
          </>
        )
      )}
    </div>
  );
}
function Totals({ subtotal, fee }: { subtotal: number; fee: number }) {
  return (
    <div className="totals">
      <div>
        <span>Барааны дүн</span>
        <b>{money(subtotal)}</b>
      </div>
      <div>
        <span>Хүргэлт</span>
        <b>{fee ? money(fee) : "0 ₮"}</b>
      </div>
      <div>
        <strong>Нийт төлөх</strong>
        <strong>{money(fee + subtotal)}</strong>
      </div>
    </div>
  );
}
function Checkout({ done }: { done: () => void }) {
  const { bag, settings: s, products, access, total, refresh } = useShop(),
    r = s.rules;
  const [method, pick] = useState(r.enabled ? "delivery" : "pickup"),
    [name, setName] = useState("Демо хөгжимчин"),
    [zone, setZone] = useState(0),
    [address, setAddress] = useState(""),
    [note, setNote] = useState(""),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [nonce] = useState(() => {
      const n = sessionStorage.getItem("ms-nonce") || crypto.randomUUID();
      sessionStorage.setItem("ms-nonce", n);
      return n;
    });
  const delivery = method === "delivery",
    area = r.zones[zone] || r.zones[0];
  const payload = {
    name,
    phone: "00000000",
    method,
    nonce,
    items: bag,
    address: delivery ? address || addresses[0] : "",
    note: delivery ? note : "",
    city: delivery ? area.city : "",
    district: delivery ? area.district : "",
  };
  const key = JSON.stringify([method, area, bag, r.threshold]);
  const [quoted, quote] = useState<{
    key: string;
    fee: number;
    total: number;
    eta: string;
  }>();
  const check = bag.some(
    (x) =>
      !products
        .find((p) => p.id === x.id)
        ?.variants.some(
          (v) => v.label === x.label && v.price === x.price && v.stock >= x.qty,
        ),
  );
  useEffect(() => {
    if (!bag.length || check || access === "loading") return;
    let alive = true;
    err("");
    api("quote", payload)
      .then((data) => {
        if (alive) quote({ ...data, key });
      })
      .catch((e) => {
        if (alive) err(e.message);
      });
    return () => {
      alive = false;
    };
  }, [key, access, check]);
  if (!bag.length) return <Empty text="Сагс хоосон байна" />;
  if (check)
    return (
      <section className="narrow">
        <h1>Сагсаа шалгаарай</h1>
        <Cart />
      </section>
    );
  const ready = quoted?.key === key,
    fee = ready
      ? quoted.fee
      : estimate(r, method, area.city, area.district, total)?.fee || 0;
  return (
    <section className="purchase wrap">
      <a className="crumb" href="#cart">
        ← Сагс руу буцах
      </a>
      <h1>Захиалга өгөх</h1>
      <form
        className="checkoutCols"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready || busy || !quoted) return;
          err("");
          wait(true);
          try {
            const { id } = await api("order", {
              ...payload,
              address: delivery ? address : "",
              expected: quoted.total,
            });
            done();
            href(hash("confirmed", id));
          } catch (e: any) {
            err(e.message);
            refresh();
            wait(false);
          }
        }}
      >
        <div className="customer">
          <h3>Хэрхэн авах вэ?</h3>
          <div className="choices">
            {["delivery", "pickup"].map((m) => (
              <button
                type="button"
                key={m}
                disabled={m === "delivery" && !r.enabled}
                onClick={() => pick(m)}
                aria-pressed={m === method}
              >
                {m === "delivery" ? <Truck /> : <Store />}
                <span>
                  {m === "delivery"
                    ? "Хүргэлтээр авах"
                    : "Дэлгүүрээс очиж авах"}
                  <small>
                    {m === "delivery"
                      ? r.enabled
                        ? "Бүсээр тооцно"
                        : "Түр хаалттай"
                      : "Нэмэлт төлбөргүй"}
                  </small>
                </span>
                <i>{m === method && <Check size={14} />}</i>
              </button>
            ))}
          </div>
          <h3>Холбоо барих мэдээлэл</h3>
          <small>Туршилтын захиалгад зөвхөн жишээ мэдээлэл ашиглана.</small>
          <div className="fields">
            <label>
              Нэр
              <select value={name} onChange={(e) => setName(e.target.value)}>
                <option>Демо хөгжимчин</option>
                <option>Демо сурагч</option>
              </select>
            </label>
            <label>
              Утас
              <input readOnly value="00000000" />
            </label>
          </div>
          {delivery ? (
            <>
              <h3>Хүргэлтийн хаяг</h3>
              <div className="fields">
                <label>
                  Хот, аймаг
                  <select
                    value={area.city}
                    onChange={(e) =>
                      setZone(
                        r.zones.findIndex((a) => a.city === e.target.value),
                      )
                    }
                  >
                    {[...new Set(r.zones.map((a) => a.city))].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Дүүрэг, сум
                  <select
                    value={zone}
                    onChange={(e) => setZone(+e.target.value)}
                  >
                    {r.zones.map(
                      (z, i) =>
                        z.city === area.city && (
                          <option key={i} value={i}>
                            {z.district}
                          </option>
                        ),
                    )}
                  </select>
                </label>
                <label>
                  Хороо, гудамж, байр, тоот
                  <select
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  >
                    <option disabled value="">
                      Жишээ хаяг сонгох
                    </option>
                    {addresses.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Хүргэлтийн тайлбар
                  <select
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  >
                    <option value="">Сонгоогүй</option>
                    <option>Өдрийн цагаар</option>
                    <option>Орой</option>
                  </select>
                </label>
              </div>
              <p className="infoLine">
                <Clock size={18} />
                <span>
                  {ready ? quoted.eta : area.eta} · {r.guidance}
                </span>
              </p>
            </>
          ) : (
            <div className="collect">
              <MapPin />
              <div>
                <h3>{s.address}</h3>
                {s.hours} · {s.phone}
                <p>{r.pickup}</p>
              </div>
            </div>
          )}
        </div>
        <div className="bill">
          <div className="row">
            <h3>Таны захиалга</h3>
            <a href="#cart" className="under">
              Засах
            </a>
          </div>
          {bag.map((x, i) => {
            const p = products.find((p) => p.id === x.id)!;
            return (
              <div key={i} className="mini">
                <img src={viewOf(p, x.label)} alt="" />
                <span>
                  {p.name}
                  <small>
                    {x.label} × {x.qty}
                  </small>
                </span>
                <b>{money(x.qty * x.price)}</b>
              </div>
            );
          })}
          <Totals subtotal={total} fee={fee} />
          {delivery && r.threshold > 0 && (
            <small>
              {money(r.threshold)}-өөс эхлэн хүргэлт үнэгүй. Жишээ тариф.
            </small>
          )}
          <div className="infoLine">
            <Landmark size={20} />
            Дансны шилжүүлэг · Демо
          </div>
          <small>
            Захиалга үүсмэгц барааг {r.minutes} минут хадгална. Бодит мөнгө
            шилжүүлэхгүй.
          </small>
          {error && (
            <p role="alert" className="bad">
              {error}
            </p>
          )}
          <button className="black wide" disabled={busy || !ready}>
            {busy
              ? "Үүсгэж байна…"
              : ready
                ? "Захиалга үүсгэх"
                : "Дүн шалгаж байна…"}
            <ChevronRight size={18} />
          </button>
        </div>
      </form>
    </section>
  );
}
function CopyLine({
  label,
  value,
  copy,
}: {
  label: string;
  value: string;
  copy?: string;
}) {
  const [state, set] = useState("");
  return (
    <div className="copyline">
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
      {copy && (
        <button
          type="button"
          aria-label={label + " хуулах"}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(copy);
              set("Хууллаа");
            } catch {
              set("Гараар хуулна уу");
            }
            setTimeout(() => set(""), 2200);
          }}
        >
          {state ? <span role="status">{state}</span> : <Copy size={19} />}
        </button>
      )}
    </div>
  );
}
function Timeline({ o }: { o: Order }) {
  const path = pathFor(o.method),
    current = path.indexOf(o.status);
  if (o.status === 5) return <p className="bad">Захиалга цуцлагдсан.</p>;
  return (
    <ol className="journey">
      {path.map((n, i) => (
        <li
          key={n}
          className={i <= current ? "reached" : ""}
          aria-current={i === current ? "step" : undefined}
        >
          <i>{i < current ? <Check size={12} /> : null}</i>
          {n === 0 ? "Захиалга үүссэн" : statusNames[n]}
        </li>
      ))}
    </ol>
  );
}
function Tracking({
  number,
  confirmed,
}: {
  number: string;
  confirmed: boolean;
}) {
  const { settings: s, access } = useShop(),
    [o, show] = useState<Order>(),
    [history, list] = useState<Order[]>([]),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [q, query] = useState("");
  const load = async () => {
    try {
      if (number) show(await api("track", { id: number }));
      else list(await api("mine"));
      err("");
    } catch (e: any) {
      err(e.message);
    }
  };
  useEffect(() => {
    if (access === "loading") return;
    load();
    const timer = setInterval(() => {
      if (!document.hidden && !busy) load();
    }, 20000);
    return () => clearInterval(timer);
  }, [number, access, busy]);
  if (!number || !o)
    return (
      <section className="narrow">
        <h1>Миний захиалгууд</h1>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) href(hash("track", q.trim().toUpperCase()));
          }}
        >
          <input
            aria-label="Захиалгын дугаар"
            value={q}
            onChange={(e) => query(e.target.value)}
            placeholder="MS-…"
            required
          />
          <button className="black">Хайх</button>
        </form>
        <small>
          {access === "guest"
            ? "Зөвхөн энэ хөтөч дээрх зочны захиалга харагдана. Күүки устгавал хандах эрх арилна."
            : "Энэ бүртгэлээр хийсэн захиалгууд харагдана."}
        </small>
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        {number ? (
          <a href="#track" className="under">
            Жагсаалт руу буцах
          </a>
        ) : history.length ? (
          history.map((x) => (
            <a className="mini" key={x.id} href={hash("track", x.id)}>
              <span>
                {x.id}
                <small>
                  {dateLabel(x.created)} · {paymentLabels[x.payment]} ·{" "}
                  {statusNames[x.status]}
                </small>
              </span>
              <b>{money(x.total)}</b>
              <ChevronRight size={16} />
            </a>
          ))
        ) : (
          <p>
            Захиалга хараахан алга.{" "}
            <a className="under" href="#catalog">
              Бараа үзэх
            </a>
          </p>
        )}
      </section>
    );
  const bank = o.bank,
    info = o.info || { ...s, ...s.rules },
    pickup = o.method === "pickup",
    canReport =
      ["unpaid", "mismatch"].includes(o.payment) && o.status !== 5 && bank;
  const message: Record<string, string> = {
    reported: "Таны мэдэгдлийг хүлээн авлаа. Дэлгүүр гүйлгээг гараар шалгана.",
    review: "Дэлгүүр шилжүүлгийн дүн, утгыг тулгаж байна.",
    mismatch:
      "Дүн тохирохгүй байна. Дахин шилжүүлэхээс өмнө дэлгүүртэй холбогдоно уу.",
    expired:
      "Бараа хадгалах хугацаа дууссан. Хэрэв шилжүүлсэн бол дахин төлөлгүй дэлгүүртэй холбогдоорой.",
    refunded: "Буцаалтыг дэлгүүр бүртгэсэн.",
    void: "Энэ захиалгаар шилжүүлэг хийхгүй.",
    paid:
      pickup && o.status === 6
        ? "Захиалгын дугаараа үзүүлж бараагаа аваарай."
        : o.status === 4
          ? "Баярлалаа."
          : "Төлбөрийг дэлгүүр баталгаажууллаа.",
  };
  return (
    <section className="purchase wrap">
      <a href="#track" className="crumb">
        ← Миний захиалгууд
      </a>
      <h1>
        {canReport && o.payment === "unpaid"
          ? "Дансны шилжүүлэг"
          : paymentLabels[o.payment]}
      </h1>
      <div className="orderId">
        {o.id} · {dateLabel(o.created)}
        {confirmed && " · Демо"}
      </div>
      <div className="checkoutCols">
        <div>
          {canReport ? (
            <div className="transfer">
              <div className="infoLine">
                <Landmark />
                {bank.bank} · Демо
              </div>
              <p className="demoNote">
                Зөвхөн туршилт. Мөнгө бүү шилжүүлээрэй.
              </p>
              {message[o.payment] && <p>{message[o.payment]}</p>}
              <CopyLine label="Данс эзэмшигч" value={bank.holder} />
              <CopyLine
                label="Дансны дугаар"
                value={bank.account}
                copy={bank.account}
              />
              <CopyLine
                label="Төлөх дүн"
                value={money(o.total)}
                copy={String(o.total)}
              />
              <CopyLine label="Гүйлгээний утга" value={o.id} copy={o.id} />
              <p>{bank.instructions}</p>
              <div className="infoLine">
                <Clock size={17} />
                Хадгалах хугацаа · {dateLabel(o.expires!)} УБ
              </div>
              <button
                className="gold wide"
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  try {
                    show(await api("report", { id: o.id, version: o.version }));
                    err("");
                  } catch (e: any) {
                    err(e.message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                Шилжүүлэг хийсэн
              </button>
              <small>
                Энэ товч зөвхөн мэдэгдэл илгээнэ. Дэлгүүр төлбөрийг гараар
                баталгаажуулна.
              </small>
            </div>
          ) : (
            <div className="progressSheet">
              <div className="infoLine">
                <Package />
                {statusNames[o.status]}
              </div>
              <p>
                {message[o.payment] ||
                  "Дэлгүүртэй холбогдож төлөвөө лавлана уу."}
              </p>
              {o.expires && ["review", "reported"].includes(o.payment) && (
                <small>
                  Баталгаажуулах хугацаа · {dateLabel(o.expires)} УБ
                </small>
              )}
              <Timeline o={o} />
            </div>
          )}
          <button className="under refresh" onClick={load}>
            Төлөв шинэчлэх
          </button>
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="bill">
          <h3>Захиалгын мэдээлэл</h3>
          {o.items.map((x, i) => (
            <div key={i} className="mini">
              <span>
                {x.name}
                <small>
                  {x.label} × {x.qty}
                </small>
              </span>
              <b>{money(x.price * x.qty)}</b>
            </div>
          ))}
          <Totals subtotal={o.subtotal ?? o.total} fee={o.fee || 0} />
          <div className="infoLine">
            {pickup ? <Store /> : <Truck />}
            {methodName(o)}
          </div>
          <p>
            {pickup
              ? info.address
              : [o.city, o.district, o.address].filter(Boolean).join(", ")}
          </p>
          <small>
            {pickup ? info.hours : o.eta} ·{" "}
            {pickup ? info.pickup : info.guidance}
          </small>
          <a className="under" href={"tel:" + info.phone}>
            {info.phone}
          </a>
          {canReport && (
            <>
              <p>{paymentLabels[o.payment]}</p>
              <Timeline o={o} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function Delivery() {
  const { settings: s } = useShop();
  return (
    <>
      <p>{s.delivery}</p>
      <p>{s.rules.guidance}</p>
      <p>{s.rules.pickup}</p>
      <p>Дансны шилжүүлэг · Демо</p>
    </>
  );
}
function Story({ home = false }: { home?: boolean }) {
  const { settings: s } = useShop();
  return (
    <section className="editor story">
      <img
        loading="lazy"
        src={s.shopImage}
        alt="Magic Solo дэлгүүрийн танхим"
      />
      <div>
        <div className="eyebrow">
          <i /> 1998 ОНООС
        </div>
        <h2>Magic Solo</h2>
        <p>{s.about}</p>
        {!home && (
          <p>
            {s.address}
            <br />
            {s.hours}
          </p>
        )}
        <a href="#contact" className="under">
          Холбоо барих
        </a>
      </div>
    </section>
  );
}
function Info({ route }: { route: string }) {
  const { settings: s } = useShop();
  if (route === "about")
    return (
      <>
        <Story />
        <div className="photos">
          {["699", "store", "753", "879"].map((id) => (
            <img
              alt="Дэлгүүрийн танхим"
              key={id}
              src={"/img/" + id + ".webp"}
            />
          ))}
        </div>
      </>
    );
  if (route === "contact")
    return (
      <section className="split wrap block">
        <div className="contact">
          <h1>Холбоо барих</h1>
          <p>
            <MapPin />
            {s.address}
          </p>
          <p>
            <Clock />
            {s.hours}
          </p>
          <p>
            <Phone />
            <a href={"tel:" + s.phone}>{s.phone}</a>
          </p>
          <p>
            <Mail />
            <a href={"mailto:" + s.email}>{s.email}</a>
          </p>
          <p>
            <a
              href={maps(s.address)}
              target="_blank"
              rel="noreferrer"
              className="under"
            >
              Газрын зураг дээр харах
            </a>
          </p>
          <a className="black" href={facebook} target="_blank" rel="noreferrer">
            Facebook хуудас
          </a>
        </div>
        <img src={s.shopImage} alt="Magic Solo" />
      </section>
    );
  return (
    <section className="narrow">
      {route === "delivery" ? (
        <>
          <h1>Хүргэлт, төлбөр</h1>
          <Delivery />
        </>
      ) : (
        <>
          <h1>Үйлчилгээний нөхцөл</h1>
          <p>{s.policy}</p>
        </>
      )}
      <p>
        Туршилтын сайт бодит захиалга хүлээн авахгүй. Хувийн мэдээллээ бүү
        оруулна уу.
      </p>
      <a className="under" href="#contact">
        Дэлгүүрээс лавлах
      </a>
    </section>
  );
}
