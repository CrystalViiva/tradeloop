import { ZodError } from "zod";
import { requireBusinessMember, requireUser } from "@/modules/identity/authorization";
import { businessUpdateInput } from "@/modules/businesses/schema";
import { getBusiness, updateBusiness } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    return Response.json({ business: await getBusiness(user.id, businessId) });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    const input = businessUpdateInput.parse(await request.json());
    await requireBusinessMember(user.id, businessId);
    return Response.json({ business: await updateBusiness(user.id, businessId, input) });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the business details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
