import { env } from "cloudflare:workers";
export async function GET(req: Request) {
  const id = new URL(req.url).pathname.split("/").pop()!;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const obj = await env.BUCKET!.head(id);
  if (!obj) return new Response(null, { status: 404 });
  const size = obj.size,
    range = req.headers.get("range");
  const headers = new Headers({
    "Content-Type":
      obj.httpMetadata?.contentType === "video/mp4"
        ? "video/mp4"
        : "image/webp",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private,max-age=86400",
  });
  let start = 0,
    end = size - 1;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2])) return new Response(null, { status: 416 });
    start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    if (m[1] && m[2]) end = Math.min(size - 1, Number(m[2]));
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  const length = end - start + 1;
  const media = await env.BUCKET!.get(id, { range: { offset: start, length } });
  headers.set("Content-Length", String(length));
  return media
    ? new Response(media.body, { status: range ? 206 : 200, headers })
    : new Response(null, { status: 404 });
}
