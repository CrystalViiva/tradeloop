import { requireOperator, requireUser } from "@/modules/identity/authorization";
import { listPendingBusinesses } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

export async function GET() {
  try {
    const user = await requireUser();
    await requireOperator(user.id);
    return Response.json({ businesses: await listPendingBusinesses(user.id) });
  } catch (error) { return errorResponse(error); }
}
