import { z } from "zod";
import { getPublicMarketplaceProduct } from "@/modules/catalogue/service";
import { getPublicSupplierProfile } from "@/modules/suppliers/service";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ productId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { productId } = await params;
    if (!z.uuid().safeParse(productId).success) throw new AppError(404, "Product listing not found.");
    const product = await getPublicMarketplaceProduct(productId);
    const supplier = await getPublicSupplierProfile(product.supplier.businessId);
    return Response.json({ product, supplier }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
