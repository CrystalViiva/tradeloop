import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { supplierApplicationDecisionInput } from "@/modules/suppliers/schema";
import { reviewSupplierApplication } from "@/modules/suppliers/service";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ applicationId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { applicationId } = await params;
    if (!z.uuid().safeParse(applicationId).success) throw new AppError(404, "Supplier application not found.");
    const input = supplierApplicationDecisionInput.parse(await request.json());
    const application = await reviewSupplierApplication(user.id, applicationId, input.decision,
      input.decision === "approved" ? undefined : input.reason);
    return Response.json({ application }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Provide a valid supplier review decision.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    }
    return errorResponse(error);
  }
}
