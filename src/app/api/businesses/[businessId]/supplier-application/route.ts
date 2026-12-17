import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import {
  getMySupplierApplication,
  submitSupplierApplication,
} from "@/modules/suppliers/service";
import { supplierApplicationInput } from "@/modules/suppliers/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Business not found.");
    return Response.json(await getMySupplierApplication(user.id, businessId), { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) throw new AppError(404, "Business not found.");
    const input = supplierApplicationInput.parse(await request.json());
    const application = await submitSupplierApplication(user.id, businessId, input);
    return Response.json({ application }, { status: 201, headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Check the supplier application details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    }
    return errorResponse(error);
  }
}
