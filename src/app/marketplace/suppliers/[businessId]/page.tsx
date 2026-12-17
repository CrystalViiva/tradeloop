import type { Metadata } from "next";
import { SupplierStorefront } from "../../public-pages";

export const metadata: Metadata = { title: "Supplier profile | TradeLoop" };
type Context = { params: Promise<{ businessId: string }> };

export default async function SupplierPage({ params }: Context) {
  const { businessId } = await params;
  return <SupplierStorefront businessId={businessId} />;
}
