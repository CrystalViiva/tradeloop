import type { Metadata } from "next";
import "./globals.css";
import { marketDefaults } from "@/shared/env";

export const metadata: Metadata = {
  title: "TradeLoop | Business accounts",
  description: "Create a TradeLoop business account and request internal profile review.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang={marketDefaults.locale}><body>{children}</body></html>;
}
