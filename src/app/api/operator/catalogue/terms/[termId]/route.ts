import { ZodError, z } from "zod";
import { requireUser } from "@/modules/identity/authorization";
import { getOperatorCatalogTermEvents, renameOperatorCatalogTerm, setOperatorCatalogTermActive } from "@/modules/catalogue/service";
import { supplierCatalogTermLabelInput, supplierCatalogTermStatusInput } from "@/modules/catalogue/schema";
import { AppError, errorResponse } from "@/shared/errors";

type Context = { params: Promise<{ termId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { termId } = await params;
    if (!z.uuid().safeParse(termId).success) throw new AppError(404, "Catalogue term not found.");
    return Response.json({ events: await getOperatorCatalogTermEvents(user.id, termId) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { termId } = await params;
    if (!z.uuid().safeParse(termId).success) throw new AppError(404, "Catalogue term not found.");
    const { active } = supplierCatalogTermStatusInput.parse(await request.json());
    return Response.json({ term: await setOperatorCatalogTermActive(user.id, termId, active) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Choose whether this catalogue term is active." }, { status: 400 });
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { termId } = await params;
    if (!z.uuid().safeParse(termId).success) throw new AppError(404, "Catalogue term not found.");
    const { label } = supplierCatalogTermLabelInput.parse(await request.json());
    return Response.json({ term: await renameOperatorCatalogTerm(user.id, termId, label) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Enter a term label between 1 and 120 characters." }, { status: 400 });
    return errorResponse(error);
  }
}
