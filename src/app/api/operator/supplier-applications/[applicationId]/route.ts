import { z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { getOperatorSupplierApplication } from "@/modules/suppliers/service";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ applicationId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { applicationId } = await params;
    if (!z.uuid().safeParse(applicationId).success) throw new AppError(404, "Supplier application not found.");
    return Response.json(await getOperatorSupplierApplication(user.id, applicationId), { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
