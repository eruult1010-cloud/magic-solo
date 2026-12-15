import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const products = JSON.parse(readFileSync("docs/catalog.json", "utf8"));
let count = 0;
for (const filename of new Set([
  ...products.flatMap((x) => [
    ...x.images,
    ...x.variants.map((v) => v.photo).filter(Boolean),
  ]),
  ...["live", "solo", "phone", "c1", "c2", "c3", "c4", "c5", "c6"].map(
    (x) => "/img/" + x + ".webp",
  ),
  ...[
    "pick",
    "word",
    "hero",
    "mobile",
    "shop",
    "699",
    "753",
    "879",
    "store",
  ].map((x) => "/img/" + x + ".webp"),
])) {
  assert.ok(existsSync("public" + filename), filename);
  const head = readFileSync("public" + filename)
    .subarray(8, 12)
    .toString();
  assert.equal(head, "WEBP");
  count++;
}
console.log("PASS:", count, "WebP assets");
assert.equal(products.length, 24);
for (const name of ["phone", "solo"]) {
  const buf = readFileSync("public/film/" + name + ".mp4");
  assert.equal(buf.toString("ascii", 4, 8), "ftyp");
  assert.ok(buf.indexOf("moov") < buf.indexOf("mdat"));
  assert.ok(buf.length < (name === "phone" ? 2000000 : 4500000));
}
console.log("PASS: compressed faststart films");
