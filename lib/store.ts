export const facebook =
  "https://www.facebook.com/profile.php?id=61592279054910";
export const post =
  "https://www.facebook.com/permalink.php?story_fbid=pfbid0AYP5KmJtrzzVvBfzhkHCwk9sZxvCDrL4PWR1NFxhx99iAM2FRjA3KwLpzLTv4bxxl&id=61592279054910";
export const statusNames = [
  "Хүлээгдэж байна",
  "Баталгаажсан",
  "Бэлтгэж байна",
  "Хүргэлтэд гарсан",
  "Дууссан",
  "Цуцалсан",
  "Дэлгүүрээс авахад бэлэн",
  "Хүргэж өгсөн",
];
export const pathFor = (m: string) =>
  m === "pickup" ? [0, 1, 2, 6, 4] : [0, 1, 2, 3, 7, 4];
export const paymentNames: Record<string, string> = {
  unpaid: "Төлбөр хүлээж байна",
  reported: "Шилжүүлэг мэдэгдсэн",
  review: "Төлбөр шалгаж байна",
  paid: "Төлбөр баталгаажсан",
  mismatch: "Дүн зөрсөн",
  expired: "Хугацаа дууссан",
  refunded: "Буцаасан",
  void: "Хүчингүй",
};
export const checkoutRules = {
  bank: "Жишээ банк",
  holder: "Magic Solo · Демо",
  account: "DEMO-0000-0000",
  instructions:
    "Гүйлгээний утгад захиалгын дугаараа бүтнээр нь бичнэ. Энэ демо дээр мөнгө бүү шилжүүлээрэй.",
  minutes: 60,
  enabled: true,
  threshold: 2000000,
  pickup:
    "Бэлэн болсон тухай төлөв гарсны дараа захиалгын дугаараа үзүүлж бараагаа авна уу.",
  guidance:
    "Сонгосон бүс, хаягаа шалгаарай. Хүргэлтийн цагийг дэлгүүртэй тохиролцоно.",
  zones: [
    {
      city: "Улаанбаатар",
      district: "Сүхбаатар",
      fee: 6000,
      eta: "1–2 ажлын өдөр",
    },
    {
      city: "Улаанбаатар",
      district: "Баянзүрх",
      fee: 8000,
      eta: "1–2 ажлын өдөр",
    },
    {
      city: "Улаанбаатар",
      district: "Хан-Уул",
      fee: 10000,
      eta: "2–3 ажлын өдөр",
    },
  ],
};
export type Rules = typeof checkoutRules;
export const addresses = [
  "1-р хороо · Жишээ гудамж 1, байр 2, тоот 3",
  "2-р хороо · Жишээ гудамж 4, байр 5, тоот 6",
];
export function estimate(
  r: Rules,
  method: string,
  city: string,
  district: string,
  total: number,
) {
  if (method === "pickup") return { fee: 0, eta: "" };
  const zone = r.zones.find((z) => z.city === city && z.district === district);
  if (!zone || !r.enabled) return null;
  return {
    fee: r.threshold > 0 && total >= r.threshold ? 0 : zone.fee,
    eta: zone.eta,
  };
}
export type Entry = {
  id: string;
  target: string;
  actor: string;
  kind: string;
  created: number;
  detail: string;
  transaction_ref?: string;
};
export const defaults = {
  rules: checkoutRules,
  shopImage: "/img/shop.webp",
  phone: "9917 6600",
  email: "magicsolomn@gmail.com",
  address: "Galleria Ulaanbaatar, 2-р давхар",
  hours: "Өдөр бүр 11:00–19:00",
  policy:
    "Буцаалт, солилцоо, баталгаат хугацааны нөхцөлийг худалдан авахаасаа өмнө дэлгүүрээс лавлана уу.",
  delivery: "Хүргэлтийн бүс, үнэ, хугацааг дэлгүүрээс лавлана уу.",
  payment: "Дансны шилжүүлэг · Демо",
  promo: "",
  banner: "Өөрийн\nхэмнэлээ ол.",
  image: "/img/solo.webp",
  film: "/film/solo.mp4",
  about:
    "Бид 1998 оноос хойш Монголд хөгжмийн зэмсэг, дагалдах хэрэгсэл худалдаалж байна. Гитар, төгөлдөр хуураас эхлээд ятга, шанз, ёочин хүртэл олон төрлийн хөгжимтэй манай дэлгүүрт танилцаарай.",
  categories: [
    "Гитар",
    "Төгөлдөр хуур",
    "Бөмбөр",
    "Үлээвэр хөгжим",
    "Чавхдаст хөгжим",
    "Микрофон",
    "Басс гитар",
    "Өсгөгч",
    "Дагалдах хэрэгсэл",
  ],
  brands: ["Demo A", "Demo B", "Demo C"],
};
export type Settings = typeof defaults;
export type Product = {
  id: string;
  name: string;
  category: string;
  brand: string;
  description: string;
  spec: string;
  images: string[];
  variants: { label: string; price: number; stock: number; photo?: string }[];
  featured: boolean;
  fresh: boolean;
  archived: boolean;
  version: number;
};
export type Line = { id: string; label: string; price: number; qty: number };
export type Order = {
  id: string;
  created: number;
  version: number;
  name: string;
  phone: string;
  address: string;
  method: string;
  note: string;
  items: (Line & { name: string })[];
  total: number;
  status: number;
  payment: string;
  payMethod: string;
  fee?: number;
  subtotal?: number;
  expires?: number;
  reportedAt?: number;
  verifiedAt?: number;
  refundedAt?: number;
  city?: string;
  district?: string;
  eta?: string;
  info?: {
    phone: string;
    address: string;
    hours: string;
    guidance: string;
    pickup: string;
  };
  bank?: Pick<Rules, "bank" | "holder" | "account" | "instructions">;
};
const names = [
  "Цахилгаан гитар",
  "Акустик гитар",
  "Их төгөлдөр хуур",
  "Бөмбөрийн иж бүрдэл",
  "Саксофон",
  "Хийл",
  "Микрофон",
  "Үкүлэлэ",
  "Цахилгаан төгөлдөр хуур",
];
const details = [
  "Өсгөгчид холбож, цэвэрхэн аялгуунаас рок хэмнэл хүртэл өөр өөр дуугаралт туршаарай.",
  "Дуу дагаж тоглохдоо хүзүүний өргөн, чавхдасны өндрийг өөрийн гарт тааруулж сонгоорой.",
  "Танхимд эгшиг хэрхэн цуурайтаж, зөөлөн даралтанд товчлуур хэрхэн хариулахыг сонсоорой.",
  "Иж бүрдэл сонгохдоо өрөөний хэмжээ болон бэлтгэл хийх орчноо тооцоорой.",
  "Хошуу, хэлний сонголт амьсгалын хүч болон өнгө аяст хэрхэн нөлөөлөхийг туршаарай.",
  "Зэмсгийн хэмжээг сонгохдоо зүүн гар, бугуйгаа чангалалгүй барьж чадаж байгаа эсэхээ шалгаарай.",
  "Дуулах болон яриа бичих орчноосоо хамааран холболт, дуу авах чиглэлийг сонгоорой.",
  "Авсаархан чавхдаст хөгжим сонирхож байвал хэдэн аккорд дарж, гартаа тааруулж үзээрэй.",
  "Гэртээ давтах бол товчлуурын мэдрэмж, чихэвчний холболтыг шалгаж үзээрэй.",
];
export const seed: Product[] = names.map((name, i) => {
  const price = [
    1250000, 450000, 12500000, 1850000, 1450000, 560000, 240000, 185000,
    1680000,
  ][i];
  return {
    id: "sample-" + i,
    name,
    category: defaults.categories[[0, 0, 1, 2, 3, 4, 5, 4, 1][i]],
    brand: defaults.brands[i % 3],
    description: details[i],
    spec: [
      "6 чавхдас",
      "6 чавхдас",
      "88 товчлуур",
      "5 бөмбөр",
      "Альт",
      "4 чавхдас",
      "Ширээний",
      "4 чавхдас",
      "88 товчлуур",
    ][i],
    images: ["/img/p" + i + ".webp"],
    variants: [
      {
        label: [
          "Sunburst",
          "Natural",
          "Black",
          "Red",
          "Gold",
          "Brown",
          "Chrome",
          "Natural",
          "Black",
        ][i],
        price,
        stock: [4, 8, 0, 2, 3, 2, 4, 8, 1][i],
      },
      ...([0, 1, 7].includes(i)
        ? [
            {
              label: "Black",
              price: price + 50000,
              stock: 2,
              photo: "/img/a" + [0, 1, 7].indexOf(i) + ".webp",
            },
          ]
        : []),
    ],
    featured: [0, 2, 4, 5].includes(i),
    fresh: [1, 3, 6, 8].includes(i),
    archived: false,
    version: 1,
  };
});
export const currency = (n: number) =>
  new Intl.NumberFormat("en-US").format(n) + " ₮";
export const available = (p: Product) =>
  p.variants.reduce((n, v) => n + v.stock, 0);
export const basePrice = (p: Product) =>
  Math.min(...p.variants.map((v) => v.price));

// All sample stock, names and specs are illustrative. IDs never change on restock.
const editions: [string, number, string, string, number, number, string][] = [
  ["Цахилгаан гитар · Mint", 0, "a3", "Seafoam", 1180000, 4, "6 чавхдас"],
  ["Цахилгаан гитар · Ember", 0, "a4", "Cherry", 1650000, 3, "6 чавхдас"],
  ["Сонгодог гитар", 0, "a5", "Honey", 485000, 6, "Нейлон чавхдас"],
  ["Басс гитар · Sunset", 6, "a6", "Sunburst", 1370000, 2, "4 чавхдас"],
  ["Басс гитар · Pearl", 6, "a7", "Ivory", 1580000, 5, "4 чавхдас"],
  ["Акустик гитар · Folk", 0, "a8", "Walnut", 690000, 1, "6 чавхдас"],
  ["Гитарын өсгөгч · Club", 7, "b0", "Black", 745000, 3, "30 Вт"],
  ["Гитарын өсгөгч · Studio", 7, "b1", "Ivory", 1160000, 2, "50 Вт"],
  ["Overdrive эффект", 8, "b2", "Forest", 265000, 7, "9 В"],
  ["Тайзны микрофон", 5, "b3", "Black", 360000, 12, "Динамик"],
  ["Студийн чихэвч", 8, "b4", "Black", 420000, 9, "Хаалттай"],
  ["Морин хийл", 4, "b5", "Walnut", 1980000, 1, "4 чавхдас"],
  ["Флейт", 3, "b6", "Silver", 780000, 3, "Концертын"],
  ["Жижиг бөмбөр", 2, "b7", "Ruby", 399000, 4, "14 инч"],
  ["Конга хос бөмбөр", 2, "b8", "Natural", 1150000, 0, "Хос"],
];
const guides = [
  "Гитарын хүзүүг барьж үзээд, эхний хэдэн лад дээр аккорд дарахад эвтэйхэн эсэхийг шалгаарай.",
  "",
  "",
  "Амьсгалынхаа хүчийг өөрчлөхөд эгшиг хэрхэн хувирахыг сонсоорой.",
  "Нумын даралтаа өөрчилж, намуухан болон тод эгшгийг харьцуулж үзээрэй.",
  "Тайзан дээр дуулахдаа микрофоноо хэд хэдэн зайнаас туршиж үзээрэй.",
  "Бөмбөрийн хэмнэл дээр нам өнгөөр ая тоглож, чавхдасны мэдрэмжийг харьцуулж үзээрэй.",
  "Өөрийн гитараа холбоод цэвэр болон өтгөн дуугаралтыг бага түвшнээс эхлэн туршаарай.",
];
editions.forEach(([name, category, img, label, price, stock, spec], i) => {
  seed.push({
    id: "edition-" + img,
    name,
    category: defaults.categories[category],
    brand: defaults.brands[i % 3],
    images: ["/img/" + img + ".webp"],
    spec,
    description:
      guides[category] ||
      (category === 2
        ? details[3]
        : img === "b2"
          ? "Гитарын анхны өнгийг хадгалж, хөтлөх аяандаа бага багаар хүч нэмээрэй."
          : "Бичлэгээ танил дуунаас эхэлж сонсоод, нам болон өндөр өнгөний ялгааг ажиглаарай."),
    variants: [{ label, price, stock }],
    featured: [0, 6, 10].includes(i),
    fresh: i < 4,
    version: 1,
    archived: false,
  });
});
// Adapt only legacy sample galleries. Preserve prices, IDs, quantities and owner uploads.
export function gallery(p: Product) {
  const original = seed.find((x) => x.id === p.id);
  if (!original || !p.id.startsWith("sample-")) return p;
  const legacy = "/img/c" + p.id.slice(7) + ".webp";
  if (!p.images.includes(legacy) || p.images[0] !== original.images[0])
    return p;
  return {
    ...p,
    images: p.images.filter((src) => src !== legacy),
    variants: p.variants.map((v) => ({
      ...v,
      photo:
        v.photo || original.variants.find((x) => x.label === v.label)?.photo,
    })),
  };
}
export const viewOf = (p: Product, label: string) =>
  p.variants.find((v) => v.label === label)?.photo || p.images[0];
