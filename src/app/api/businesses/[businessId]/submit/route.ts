import { requireUser } from "@/modules/identity/authorization";
import { submitBusiness } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

export async function POST(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser();
    const { businessId } = await params;
    return Response.json({ business: await submitBusiness(user.id, businessId) });
  } catch (error) { return errorResponse(error); }
}
