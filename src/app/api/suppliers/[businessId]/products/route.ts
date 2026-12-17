import { z } from "zod";
import { getPublicSupplierProducts } from "@/modules/catalogue/service";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Supplier catalogue not found.");
    return Response.json({ products: await getPublicSupplierProducts(businessId) }, {
      headers: { "cache-control": "public, max-age=60, stale-while-revalidate=300" },
    });
  } catch (error) { return errorResponse(error); }
}
