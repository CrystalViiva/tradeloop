import { listPublicMarketplaceCategories } from "@/modules/catalogue/service";
import { errorResponse } from "@/shared/errors";

export async function GET() {
  try {
    return Response.json({ categories: await listPublicMarketplaceCategories() }, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) { return errorResponse(error); }
}
