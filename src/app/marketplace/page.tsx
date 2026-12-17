import type { Metadata } from "next";
import MarketplaceBrowse from "./marketplace-browse";

export const metadata: Metadata = {
  title: "Product marketplace | TradeLoop",
  description: "Discover published supplier listings on TradeLoop.",
};

export default function MarketplacePage() {
  return <MarketplaceBrowse />;
}
