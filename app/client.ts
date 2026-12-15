import { paymentNames, Product, Settings, Order } from "../lib/store";
export type Shop = { products: Product[]; settings: Settings; access: string };
export async function api<T = any>(
  action?: string,
  data: object = {},
): Promise<T> {
  if (
    action &&
    ["order", "mine", "track", "quote"].includes(action) &&
    !sessionReady
  ) {
    if (!opening)
      opening = fetch("/api/shop", {
        method: "POST",
        headers: {
          "X-Magic-Store": "1",
          "X-MS-Guest": "start",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "session" }),
      })
        .then((r) => {
          sessionReady = r.ok;
        })
        .finally(() => {
          opening = undefined;
        });
    await opening;
  }
  const r = await fetch(
    "/api/shop",
    action
      ? {
          method: "POST",
          headers: { "X-Magic-Store": "1", "Content-Type": "application/json" },
          body: JSON.stringify({ ...data, action }),
        }
      : { cache: "no-store" },
  );
  const json = (await r.json()) as T & { error?: string };
  if (!r.ok) throw Error(json.error || "Холболт амжилтгүй боллоо.");
  return json;
}
export const demo =
  "Демо каталог · Загвар, зураг, брэнд, үнэ, үзүүлэлт, үлдэгдэл нь жишээ болно.";
export const paymentLabels = paymentNames;
export const methodName = (o: Order) =>
  o.method === "pickup" ? "Дэлгүүрээс очиж авах" : "Хүргэлтээр авах";
export const dateLabel = (n: number) =>
  new Date(n)
    .toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" })
    .slice(0, 16);
export const hash = (key: string, v: string) =>
  "#" + key + "/" + encodeURIComponent(v);

let sessionReady = false,
  opening: Promise<void> | undefined;
