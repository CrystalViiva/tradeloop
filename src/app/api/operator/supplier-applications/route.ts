import { requireUser } from "@/modules/identity/authorization";
import { listPendingSupplierApplications } from "@/modules/suppliers/service";
import { errorResponse } from "@/shared/errors";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ applications: await listPendingSupplierApplications(user.id) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
