import { z } from "zod";
import { requireOperator, requireUser } from "@/modules/identity/authorization";
import { getOperatorBusinessDetail } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ businessId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    await requireOperator(user.id);
    const { businessId } = await params;
    if (!z.uuid().safeParse(businessId).success) {
      return Response.json({ error: "Business not found." }, { status: 404 });
    }
    return Response.json(await getOperatorBusinessDetail(user.id, businessId));
  } catch (error) {
    return errorResponse(error);
  }
}
