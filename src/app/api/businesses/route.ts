import { ZodError } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { businessInput } from "@/modules/businesses/schema";
import { createBusiness, listMyBusinesses } from "@/modules/businesses/service";
import { errorResponse } from "@/shared/errors";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ businesses: await listMyBusinesses(user.id) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = businessInput.parse(await request.json());
    return Response.json({ business: await createBusiness(user.id, input) }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the business details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
