import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { getSupplierProfile, updateSupplierProfile } from "@/modules/suppliers/service";
import { supplierProfileUpdateInput } from "@/modules/suppliers/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Business not found.");
    return Response.json({ profile: await getSupplierProfile(user.id, businessId) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Business not found.");
    const input = supplierProfileUpdateInput.parse(await request.json());
    return Response.json({ profile: await updateSupplierProfile(user.id, businessId, input) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Check the supplier profile details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    }
    return errorResponse(error);
  }
}
