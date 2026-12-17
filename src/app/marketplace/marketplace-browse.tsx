"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Category = { id: string; label: string };
type Product = {
  id: string; name: string; description: string; category: string; unit: string;
  minimumOrderQuantity: number; indicativePrice: { amount: string; currency: string; pricingBasis: string; indicative: true };
  declaredAvailability: string; availabilityUpdatedAt: string; publishedAt: string | null;
  supplier: { businessId: string; businessName: string };
};
type Result = { products: Product[]; page: number; pageSize: number; total: number; totalPages: number };

function money(amount: string, currency: string) {
  return `${currency} ${amount}`;
}

export default function MarketplaceBrowse() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState({ q: "", categoryId: "", state: "", lga: "" });
  const [filters, setFilters] = useState(draft);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/marketplace/categories", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load product categories.");
        return response.json() as Promise<{ categories: Category[] }>;
      })
      .then((data) => { if (!cancelled) setCategories(data.categories); })
      .catch(() => { if (!cancelled) setError("Categories could not be loaded. You can still search by text or coverage."); });
    return () => { cancelled = true; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: "12" });
    for (const [key, value] of Object.entries(filters)) if (value.trim()) params.set(key, value.trim());
    try {
      const response = await fetch(`/api/marketplace/products?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Listings could not be loaded.");
      setResult(data as Result);
    } catch (cause) {
      setResult(null);
      setError(cause instanceof Error ? cause.message : "Listings could not be loaded.");
    } finally { setLoading(false); }
  }, [filters, page]);

  useEffect(() => { void load(); }, [load, retry]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draft, q: draft.q.trim(), state: draft.state.trim(), lga: draft.lga.trim() });
  }

  function clear() {
    const empty = { q: "", categoryId: "", state: "", lga: "" };
    setDraft(empty);
    setFilters(empty);
    setPage(1);
  }

  return <main className="marketplace-page">
    <header className="marketplace-topbar">
      <Link href="/marketplace" className="marketplace-brand" aria-label="TradeLoop marketplace home">Trade<span>Loop</span></Link>
      <nav aria-label="Marketplace navigation"><Link href="/">Account</Link><Link href="/marketplace" aria-current="page">Discover products</Link></nav>
    </header>
    <section className="marketplace-hero">
      <p className="eyebrow">TRADELOOP MARKETPLACE</p>
      <h1>Find products from approved suppliers</h1>
      <p>Browse supplier-published listings. Prices and availability are declared by suppliers and may change.</p>
    </section>
    <form className="marketplace-filters card" onSubmit={apply}>
      <label>Search products or suppliers<input value={draft.q} onChange={(event) => setDraft({ ...draft, q: event.target.value })} maxLength={100} placeholder="For example, dried beans" /></label>
      <label>Category<select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
      <label>State<input value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })} maxLength={100} placeholder="Supplier-declared state" /></label>
      <label>LGA or area<input value={draft.lga} onChange={(event) => setDraft({ ...draft, lga: event.target.value })} maxLength={100} placeholder="Supplier-declared area" /></label>
      <div className="marketplace-filter-actions"><button className="button button--primary" type="submit">Search listings</button><button className="button button--quiet" type="button" onClick={clear}>Clear</button></div>
      <p className="marketplace-filter-note">Coverage filters match supplier-declared locations. They do not estimate distance or guarantee fulfilment.</p>
    </form>
    <section className="marketplace-results" aria-labelledby="marketplace-results-title" aria-live="polite">
      <div className="marketplace-results__heading"><div><h2 id="marketplace-results-title">Supplier listings</h2><p>{loading ? "Updating results…" : result ? `${result.total} ${result.total === 1 ? "listing" : "listings"} found` : "Results unavailable"}</p></div></div>
      {error && <div className="marketplace-message" role="alert"><p>{error}</p><button className="button button--secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>}
      {!loading && !error && result?.products.length === 0 && <div className="card marketplace-empty"><h3>No listings match these filters</h3><p>Try a broader search or clear one of the filters.</p></div>}
      {loading && <p className="marketplace-status" role="status">Loading supplier listings…</p>}
      {result && result.products.length > 0 && <div className="marketplace-grid">{result.products.map((product) => <article className="card marketplace-card" key={product.id}>
        <p className="marketplace-card__category">{product.category}</p>
        <h3><Link href={`/marketplace/products/${product.id}`}>{product.name}</Link></h3>
        <p className="marketplace-card__supplier"><Link href={`/marketplace/suppliers/${product.supplier.businessId}`}>{product.supplier.businessName}</Link></p>
        <p className="marketplace-card__description">{product.description}</p>
        <dl className="marketplace-card__terms"><div><dt>Indicative price</dt><dd>{money(product.indicativePrice.amount, product.indicativePrice.currency)} <span>{product.indicativePrice.pricingBasis}</span></dd></div><div><dt>Minimum order quantity</dt><dd>{product.minimumOrderQuantity} {product.unit}</dd></div></dl>
        <div className="marketplace-card__availability"><strong>Supplier-declared availability</strong><p>{product.declaredAvailability}</p><small>Updated {new Date(product.availabilityUpdatedAt).toLocaleDateString()}</small></div>
        <Link className="marketplace-card__link" href={`/marketplace/products/${product.id}`}>View listing <span aria-hidden="true">→</span></Link>
      </article>)}</div>}
      {result && result.totalPages > 1 && <nav className="marketplace-pagination" aria-label="Search result pages"><button className="button button--secondary" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {result.totalPages}</span><button className="button button--secondary" disabled={page >= result.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button></nav>}
    </section>
    <footer className="marketplace-footnote">Prices are indicative supplier declarations. Tax, shipping, stock reservation and fulfilment terms are not implied.</footer>
  </main>;
}
