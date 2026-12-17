import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { getSupplierProduct, updateSupplierProduct } from "@/modules/catalogue/service";
import { supplierProductUpdateInput } from "@/modules/catalogue/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string; productId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId, productId } = await params;
    if (!z.uuid().safeParse(businessId).success || !z.uuid().safeParse(productId).success) throw new AppError(404, "Product listing not found.");
    return Response.json(await getSupplierProduct(user.id, businessId, productId), { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId, productId } = await params;
    if (!z.uuid().safeParse(businessId).success || !z.uuid().safeParse(productId).success) throw new AppError(404, "Product listing not found.");
    const input = supplierProductUpdateInput.parse(await request.json());
    const product = await updateSupplierProduct(user.id, businessId, productId, input);
    return Response.json({ product }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the product details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
