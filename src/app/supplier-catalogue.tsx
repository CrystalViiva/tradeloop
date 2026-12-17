"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { DashboardRequestError, errorMessage, isRecord, requestDashboardJson } from "./dashboard-api";

type Term = { id: string; kind: "category" | "unit" | "currency" | "pricing_basis"; code: string; label: string };
type Product = {
  id: string; businessId: string; categoryTermId: string; name: string; description: string;
  unitTermId: string; minimumOrderQuantity: number; priceAmount: string; currencyTermId: string;
  pricingBasisTermId: string; declaredAvailability: string; availabilityUpdatedAt: string;
  status: "draft" | "published" | "archived"; version: number; priceVersion: number;
  category: Term | null; unit: Term | null; currency: Term | null; pricingBasis: Term | null;
  publishedAt: string | null; archivedAt: string | null;
};
type CatalogueData = { products: Product[]; terms: Term[]; total: number; limit: number; offset: number };
type CatalogueState = "loading" | "available" | "empty" | "error" | "unavailable";

function isTerm(value: unknown): value is Term {
  return isRecord(value) && typeof value.id === "string" && typeof value.code === "string" && typeof value.label === "string"
    && (value.kind === "category" || value.kind === "unit" || value.kind === "currency" || value.kind === "pricing_basis");
}
function isProduct(value: unknown): value is Product {
  return isRecord(value) && typeof value.id === "string" && typeof value.businessId === "string"
    && typeof value.name === "string" && typeof value.description === "string" && typeof value.priceAmount === "string"
    && typeof value.minimumOrderQuantity === "number" && typeof value.declaredAvailability === "string"
    && (value.status === "draft" || value.status === "published" || value.status === "archived")
    && typeof value.version === "number" && isTerm(value.category) && isTerm(value.unit)
    && isTerm(value.currency) && isTerm(value.pricingBasis);
}
function isCatalogue(value: unknown): value is CatalogueData {
  return isRecord(value) && Array.isArray(value.products) && value.products.every(isProduct)
    && Array.isArray(value.terms) && value.terms.every(isTerm)
    && typeof value.total === "number" && typeof value.limit === "number" && typeof value.offset === "number";
}
function displayDate(value: string) { return new Date(value).toLocaleString("en-NG"); }

function formValues(event: FormEvent<HTMLFormElement>) {
  const values = new FormData(event.currentTarget);
  return {
    categoryTermId: String(values.get("categoryTermId")),
    name: String(values.get("name")),
    description: String(values.get("description")),
    unitTermId: String(values.get("unitTermId")),
    minimumOrderQuantity: Number(values.get("minimumOrderQuantity")),
    priceAmount: String(values.get("priceAmount")),
    currencyTermId: String(values.get("currencyTermId")),
    pricingBasisTermId: String(values.get("pricingBasisTermId")),
    declaredAvailability: String(values.get("declaredAvailability")),
  };
}

export function SupplierCatalogue({ businessId, canManage }: { businessId: string; canManage: boolean }) {
  const [catalogue, setCatalogue] = useState<CatalogueData>({ products: [], terms: [], total: 0, limit: 20, offset: 0 });
  const [state, setState] = useState<CatalogueState>("loading");
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setState("loading");
    try {
      const params = new URLSearchParams({ limit: "20", offset: String(page * 20) });
      if (query) params.set("q", query);
      if (statusFilter) params.set("status", statusFilter);
      const result = await requestDashboardJson(`/api/businesses/${businessId}/catalogue?${params}`, { cache: "no-store" }, isCatalogue);
      setCatalogue(result);
      setState(result.total ? "available" : "empty");
    } catch (error) {
      if (error instanceof DashboardRequestError && error.status === 404) { setState("unavailable"); return; }
      setState("error");
      setMessage(errorMessage(error, "We could not load this supplier catalogue."));
    }
  }, [businessId, page, query, statusFilter]);
  useEffect(() => { void refresh(); }, [refresh]);

  const categories = catalogue.terms.filter((term) => term.kind === "category");
  const units = catalogue.terms.filter((term) => term.kind === "unit");
  const currencies = catalogue.terms.filter((term) => term.kind === "currency");
  const bases = catalogue.terms.filter((term) => term.kind === "pricing_basis");
  const canPublish = categories.length > 0 && units.length > 0 && currencies.length > 0 && bases.length > 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canManage || !canPublish) return;
    const fields = formValues(event);
    setBusy(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/businesses/${businessId}/catalogue${editing ? `/${editing.id}` : ""}`, {
        method: editing ? "PATCH" : "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(editing ? { ...fields, expectedVersion: editing.version } : fields),
      }, (value): value is { product: Product } => isRecord(value) && isProduct(value.product));
      setMessage(editing ? "Product listing saved." : "Draft product listing created.");
      setEditing(null);
      await refresh();
    } catch (error) { setMessage(errorMessage(error, "We could not save this listing.")); }
    finally { setBusy(false); }
  }

  async function transition(product: Product, action: "publish" | "archive") {
    if (busy || !canManage) return;
    if (!window.confirm(action === "publish" ? "Publish this indicative supplier listing?" : "Archive this listing? Archived listings cannot be restored.")) return;
    setBusy(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/businesses/${businessId}/catalogue/${product.id}/${action}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expectedVersion: product.version }),
      }, (value): value is { product: Product } => isRecord(value) && isProduct(value.product));
      setMessage(action === "publish" ? "Listing published." : "Listing archived.");
      if (editing?.id === product.id) setEditing(null);
      await refresh();
    } catch (error) { setMessage(errorMessage(error, "We could not update this listing.")); }
    finally { setBusy(false); }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setQuery(searchDraft.trim());
  }

  function optionList(terms: Term[], emptyLabel: string) {
    return <><option value="">{emptyLabel}</option>{terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}</>;
  }

  if (state === "unavailable") return null;

  return <section className="supplier-catalogue" aria-labelledby="supplier-catalogue-title">
    <PageHeader eyebrow="SUPPLIER CATALOGUE" title="Product listings" titleId="supplier-catalogue-title"
      description="Published prices are indicative. Availability is supplier-declared and is not live inventory." />
    {message && <p className="toast supplier-message" role="status">{message}</p>}
    {canManage && <Card className="form-card catalogue-editor">
      <div className="business-card__heading"><div><p className="eyebrow">{editing ? `EDIT · VERSION ${editing.version}` : "NEW LISTING"}</p><h3>{editing ? "Edit product listing" : "Create a draft listing"}</h3></div></div>
      {!canPublish && <p className="catalogue-note" role="status">Catalogue options are not configured yet. Ask a TradeLoop operator to add active categories, units, currencies and pricing bases before creating or publishing listings.</p>}
      <form key={editing ? `${editing.id}-${editing.version}` : "new-product"} onSubmit={(event) => void save(event)} className="form-grid form-grid--two">
        <label>Product name<input name="name" required minLength={2} maxLength={160} defaultValue={editing?.name ?? ""} /></label>
        <label>Operator-managed category<select name="categoryTermId" required defaultValue={editing?.categoryTermId ?? ""}>{optionList(categories, "Select a category")}</select></label>
        <label className="field-wide">Description<textarea name="description" required minLength={10} maxLength={3000} rows={3} defaultValue={editing?.description ?? ""} /></label>
        <label>Product unit<select name="unitTermId" required defaultValue={editing?.unitTermId ?? ""}>{optionList(units, "Select a unit")}</select></label>
        <label>Minimum order quantity<input name="minimumOrderQuantity" type="number" min="1" step="1" required defaultValue={editing?.minimumOrderQuantity ?? ""} /></label>
        <label>Indicative price amount<input name="priceAmount" inputMode="decimal" autoComplete="off" placeholder="For example, 1250.00" pattern="(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,4})?" required defaultValue={editing?.priceAmount ?? ""} /></label>
        <label>Currency<select name="currencyTermId" required defaultValue={editing?.currencyTermId ?? ""}>{optionList(currencies, "Select a currency")}</select></label>
        <label>Pricing basis<select name="pricingBasisTermId" required defaultValue={editing?.pricingBasisTermId ?? ""}>{optionList(bases, "Select a pricing basis")}</select></label>
        <label className="field-wide">Supplier-declared availability<input name="declaredAvailability" required minLength={2} maxLength={500} defaultValue={editing?.declaredAvailability ?? ""} placeholder="Describe availability as supplied by your business" /></label>
        <small className="field-wide">Enter the quantity and unit as declared. No unit conversion is applied. Price does not imply tax or shipping inclusion. Availability is timestamped when you save it and is not confirmed stock. Media uploads are not available.</small>
        <div className="form-actions field-wide"><Button type="submit" disabled={busy || !canPublish}>{busy ? "Saving…" : editing ? "Save listing" : "Create draft"}</Button>{editing && <Button type="button" variant="quiet" disabled={busy} onClick={() => setEditing(null)}>Cancel edit</Button>}</div>
      </form>
    </Card>}

    <form className="catalogue-filters" onSubmit={submitSearch}>
      <label>Search this catalogue<input type="search" maxLength={100} value={searchDraft} onChange={(event) => setSearchDraft(event.currentTarget.value)} placeholder="Name, description or category" /></label>
      <label>Listing status<select value={statusFilter} onChange={(event) => { setStatusFilter(event.currentTarget.value); setPage(0); }}>
        <option value="">All listings</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
      </select></label>
      <Button type="submit" variant="secondary">Search</Button>
    </form>

    <div className="catalogue-list" aria-live="polite">
      {state === "loading" && <p className="inline-loading" role="status">Loading product listings…</p>}
      {state === "error" && <Card><EmptyState title="Catalogue unavailable" description="The request failed and was not treated as an empty catalogue." action={<Button variant="secondary" onClick={() => void refresh()}>Retry</Button>} /></Card>}
      {state === "empty" && <Card><EmptyState title={query || statusFilter ? "No matching listings" : "No product listings yet"} description={canManage ? "Create a draft listing after the operator-managed catalogue options are configured." : "Your business has no supplier product listings yet."} /></Card>}
      {state === "available" && catalogue.products.map((product) => <Card className="catalogue-product" key={product.id}>
        <div className="business-card__heading"><div><p className="eyebrow">{product.category?.label ?? "Category unavailable"} · {product.unit?.label ?? "Unit unavailable"}</p><h3>{product.name}</h3></div><StatusBadge status={product.status} /></div>
        <p className="catalogue-product__description">{product.description}</p>
        <dl className="catalogue-product__terms">
          <div><dt>Minimum order quantity</dt><dd>{product.minimumOrderQuantity} {product.unit?.label}</dd></div>
          <div><dt>Supplier-declared price</dt><dd>{product.priceAmount} {product.currency?.code} · {product.pricingBasis?.label}</dd></div>
          <div><dt>Declared availability</dt><dd>{product.declaredAvailability}</dd></div>
          <div><dt>Availability updated</dt><dd>{displayDate(product.availabilityUpdatedAt)}</dd></div>
        </dl>
        <p className="catalogue-note">Indicative supplier pricing; tax and shipping treatment is unspecified. Availability is not reserved or verified inventory.</p>
        {canManage && <div className="form-actions catalogue-product__actions">
          {product.status !== "archived" && <Button variant="secondary" disabled={busy} onClick={() => setEditing(product)}>Edit listing</Button>}
          {product.status === "draft" && <Button disabled={busy} onClick={() => void transition(product, "publish")}>Publish</Button>}
          {product.status !== "archived" && <Button variant="danger" disabled={busy} onClick={() => void transition(product, "archive")}>Archive</Button>}
        </div>}
      </Card>)}
      {!canManage && state !== "loading" && state !== "error" && <p className="catalogue-note">Read-only access for this business membership.</p>}
    </div>
    {state === "available" && <div className="catalogue-pagination">
      <span>Showing {catalogue.offset + 1}–{catalogue.offset + catalogue.products.length} of {catalogue.total}</span>
      <div className="form-actions"><Button variant="secondary" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</Button>
        <Button variant="secondary" disabled={catalogue.offset + catalogue.products.length >= catalogue.total} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
    </div>}
  </section>;
}
