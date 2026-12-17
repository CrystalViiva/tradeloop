import { marketplaceProductQueryInput } from "@/modules/catalogue/schema";
import { searchPublicMarketplaceProducts } from "@/modules/catalogue/service";
import { AppError, errorResponse } from "@/shared/errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = marketplaceProductQueryInput.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!parsed.success) throw new AppError(400, parsed.error.issues[0]?.message ?? "Invalid marketplace search.");
    const result = await searchPublicMarketplaceProducts(parsed.data);
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
