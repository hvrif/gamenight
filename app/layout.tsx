import "./globals.css";
import { Bungee, Outfit } from "next/font/google";

const display = Bungee({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const body = Outfit({ subsets: ["latin"], variable: "--font-body" });

export const metadata = { title: "Party Night — the unhinged game show" };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0618" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <div className="beams" aria-hidden><i /><i /><i /></div>
        {children}
      </body>
    </html>
  );
}
