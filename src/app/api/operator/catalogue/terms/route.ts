import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { createOperatorCatalogTerm, listOperatorCatalogTerms } from "@/modules/catalogue/service";
import { supplierCatalogTermInput, supplierCatalogTermKinds } from "@/modules/catalogue/schema";
import { errorResponse } from "@/shared/errors";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const kindValue = new URL(request.url).searchParams.get("kind");
    const kind = kindValue === null ? undefined : z.enum(supplierCatalogTermKinds).parse(kindValue);
    return Response.json({ terms: await listOperatorCatalogTerms(user.id, kind) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Choose a valid catalogue term type." }, { status: 400 });
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = supplierCatalogTermInput.parse(await request.json());
    return Response.json({ term: await createOperatorCatalogTerm(user.id, input) }, { status: 201, headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Check the catalogue term details and try again.", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
    return errorResponse(error);
  }
}
