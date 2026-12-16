import type { Metadata } from "next";
import "./globals.css";
import { marketDefaults } from "@/shared/env";

export const metadata: Metadata = {
  title: "TradeLoop | Business workspace",
  description: "Manage your TradeLoop account and business profiles.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang={marketDefaults.locale}><body>{children}</body></html>;
}
