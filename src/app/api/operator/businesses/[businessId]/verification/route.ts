import { ZodError, z } from "zod";
import { requireOperator, requireUser } from "@/modules/identity/authorization";
import { verificationDecisionInput } from "@/modules/businesses/schema";
import { reviewBusiness, verificationHistory } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    await requireOperator(user.id);
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) return Response.json({ error: "Business not found." }, { status: 404 });
    return Response.json({ events: await verificationHistory(user.id, businessId) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    await requireOperator(user.id);
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) return Response.json({ error: "Business not found." }, { status: 404 });
    const decision = verificationDecisionInput.parse(await request.json());
    const reviewed = await reviewBusiness(user.id, businessId, decision.decision,
      decision.decision === "rejected" ? decision.reason : decision.note);
    return Response.json({ business: reviewed });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Provide a valid review decision.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
