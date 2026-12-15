import "./globals.css";
import "./stageb.css";
import "./stagec.css";
export const metadata = {
  title: "Magic Solo — Хөгжмийн дэлгүүр",
  description:
    "Хөгжмийн зэмсэг, дагалдах хэрэгсэл. Galleria Ulaanbaatar, 2 давхар.",
  icons: { icon: "/img/pick.webp" },
  robots: { index: false, follow: false },
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn">
      <body>{children}</body>
    </html>
  );
}
