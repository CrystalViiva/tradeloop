import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { createSupplierProduct, listSupplierCatalogTerms, listSupplierProducts } from "@/modules/catalogue/service";
import { supplierProductCreateInput, supplierProductListQueryInput } from "@/modules/catalogue/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Supplier business not found.");
    const query = supplierProductListQueryInput.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    const [products, terms] = await Promise.all([
      listSupplierProducts(user.id, businessId, query), listSupplierCatalogTerms(user.id, businessId),
    ]);
    return Response.json({ products, terms }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the catalogue filters and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Supplier business not found.");
    const input = supplierProductCreateInput.parse(await request.json());
    const product = await createSupplierProduct(user.id, businessId, input);
    return Response.json({ product }, { status: 201, headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the product details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
