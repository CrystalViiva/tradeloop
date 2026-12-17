import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { archiveSupplierProduct } from "@/modules/catalogue/service";
import { supplierProductTransitionInput } from "@/modules/catalogue/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string; productId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId, productId } = await params;
    if (!z.uuid().safeParse(businessId).success || !z.uuid().safeParse(productId).success) throw new AppError(404, "Product listing not found.");
    const { expectedVersion } = supplierProductTransitionInput.parse(await request.json());
    return Response.json({ product: await archiveSupplierProduct(user.id, businessId, productId, expectedVersion) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Refresh the listing and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
