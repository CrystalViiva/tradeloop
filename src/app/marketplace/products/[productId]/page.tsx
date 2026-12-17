import type { Metadata } from "next";
import { ProductDetails } from "../../public-pages";

export const metadata: Metadata = { title: "Product details | TradeLoop" };
type Context = { params: Promise<{ productId: string }> };

export default async function ProductPage({ params }: Context) {
  const { productId } = await params;
  return <ProductDetails productId={productId} />;
}
