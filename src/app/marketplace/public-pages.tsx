"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type PublicProduct = {
  id: string; name: string; description: string; category?: string; unit?: string;
  minimumOrderQuantity: number;
  indicativePrice: { amount: string; currency?: string; pricingBasis?: string; indicative: true };
  declaredAvailability: string; availabilityUpdatedAt: string; publishedAt: string | null;
  supplier?: { businessId: string; businessName: string };
};
type PublicSupplier = {
  businessName: string; description: string;
  serviceCoverage: { state: string; areas: string[] }[];
  fulfilmentCapabilities: string[]; productCategories: string[];
  supplierStatus: "approved"; contactOption: "TradeLoop-mediated";
};

function MarketplaceHeader() {
  return <header className="marketplace-topbar"><Link href="/marketplace" className="marketplace-brand" aria-label="TradeLoop marketplace home">Trade<span>Loop</span></Link><nav aria-label="Marketplace navigation"><Link href="/">Account</Link><Link href="/marketplace">Discover products</Link></nav></header>;
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="marketplace-message" role="alert"><p>{message}</p><button className="button button--secondary" onClick={onRetry}>Retry</button><Link href="/marketplace">Back to marketplace</Link></div>;
}

export function ProductDetails({ productId }: { productId: string }) {
  const [payload, setPayload] = useState<{ product: PublicProduct; supplier: PublicSupplier } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError("");
    fetch(`/api/marketplace/products/${productId}`, { cache: "no-store" }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "This listing is unavailable.");
      return body as { product: PublicProduct; supplier: PublicSupplier };
    }).then((body) => { if (!cancelled) setPayload(body); }).catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "This listing is unavailable."); });
    return () => { cancelled = true; };
  }, [productId, attempt]);
  return <main className="marketplace-page"><MarketplaceHeader />
    <p className="marketplace-breadcrumb"><Link href="/marketplace">Marketplace</Link> / Product details</p>
    {!payload && !error && <p className="marketplace-status" role="status">Loading product details…</p>}
    {error && <Failure message={error} onRetry={() => { setPayload(null); setAttempt((value) => value + 1); }} />}
    {payload && <article className="card marketplace-detail">
      <p className="marketplace-card__category">{payload.product.category}</p><h1>{payload.product.name}</h1>
      <p className="marketplace-card__supplier">From <Link href={`/marketplace/suppliers/${payload.product.supplier?.businessId}`}>{payload.product.supplier?.businessName ?? payload.supplier.businessName}</Link></p>
      <p className="marketplace-detail__description">{payload.product.description}</p>
      <dl className="marketplace-detail__terms"><div><dt>Indicative price</dt><dd>{payload.product.indicativePrice.currency} {payload.product.indicativePrice.amount} <span>{payload.product.indicativePrice.pricingBasis}</span></dd></div><div><dt>Minimum order quantity</dt><dd>{payload.product.minimumOrderQuantity} {payload.product.unit}</dd></div><div><dt>Listing published</dt><dd>{payload.product.publishedAt ? new Date(payload.product.publishedAt).toLocaleDateString() : "Date unavailable"}</dd></div></dl>
      <section className="marketplace-detail__availability"><h2>Supplier-declared availability</h2><p>{payload.product.declaredAvailability}</p><small>Last updated {new Date(payload.product.availabilityUpdatedAt).toLocaleString()}</small></section>
      <p className="marketplace-detail__note">Price and availability are supplier-declared and indicative. Tax, shipping, stock reservation and fulfilment are not implied.</p>
      <div className="marketplace-detail__supplier"><h2>Supplier profile</h2><p>{payload.supplier.businessName}</p><p>{payload.supplier.description}</p><Link className="button button--secondary" href={`/marketplace/suppliers/${payload.product.supplier?.businessId}`}>View supplier profile</Link><p className="marketplace-detail__note">Supplier contact is mediated through TradeLoop. Direct personal contact details are not published here.</p></div>
    </article>}
  </main>;
}

export function SupplierStorefront({ businessId }: { businessId: string }) {
  const [supplier, setSupplier] = useState<PublicSupplier | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      fetch(`/api/suppliers/${businessId}`, { cache: "no-store" }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Supplier profile is unavailable."); return body.supplier as PublicSupplier; }),
      fetch(`/api/suppliers/${businessId}/products`, { cache: "no-store" }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Supplier listings are unavailable."); return body.products as PublicProduct[]; }),
    ]).then(([profile, listings]) => { if (!cancelled) { setSupplier(profile); setProducts(listings); } }).catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Supplier profile is unavailable."); });
    return () => { cancelled = true; };
  }, [businessId, attempt]);
  return <main className="marketplace-page"><MarketplaceHeader /><p className="marketplace-breadcrumb"><Link href="/marketplace">Marketplace</Link> / Supplier</p>
    {!supplier && !error && <p className="marketplace-status" role="status">Loading supplier profile…</p>}
    {error && <Failure message={error} onRetry={() => { setSupplier(null); setProducts([]); setAttempt((value) => value + 1); }} />}
    {supplier && <>
      <section className="card marketplace-storefront"><p className="eyebrow">APPROVED SUPPLIER</p><h1>{supplier.businessName}</h1><p className="marketplace-storefront__description">{supplier.description}</p>
        <h2>Service coverage</h2><ul className="marketplace-chip-list">{supplier.serviceCoverage.map((coverage, index) => <li key={`${coverage.state}-${index}`}><strong>{coverage.state}</strong>{coverage.areas.length > 0 && <span>{coverage.areas.join(", ")}</span>}</li>)}</ul>
        {supplier.productCategories.length > 0 && <><h2>Approved product categories</h2><p>{supplier.productCategories.join(", ")}</p></>}
        {supplier.fulfilmentCapabilities.length > 0 && <><h2>Declared fulfilment capabilities</h2><p>{supplier.fulfilmentCapabilities.join(", ")}</p></>}
        <p className="marketplace-detail__note">Contact is mediated through TradeLoop. Supplier-declared coverage and capabilities do not guarantee fulfilment.</p>
      </section>
      <section className="marketplace-results"><div className="marketplace-results__heading"><div><h2>Published listings</h2><p>{products.length} {products.length === 1 ? "listing" : "listings"}</p></div></div>
        {products.length === 0 ? <div className="card marketplace-empty"><h3>No published listings yet</h3><p>This supplier has no currently visible products.</p></div> : <div className="marketplace-grid">{products.map((product) => <article className="card marketplace-card" key={product.id}><p className="marketplace-card__category">{product.category}</p><h3><Link href={`/marketplace/products/${product.id}`}>{product.name}</Link></h3><p className="marketplace-card__description">{product.description}</p><dl className="marketplace-card__terms"><div><dt>Indicative price</dt><dd>{product.indicativePrice.currency} {product.indicativePrice.amount} <span>{product.indicativePrice.pricingBasis}</span></dd></div><div><dt>Minimum order quantity</dt><dd>{product.minimumOrderQuantity} {product.unit}</dd></div></dl><div className="marketplace-card__availability"><strong>Supplier-declared availability</strong><p>{product.declaredAvailability}</p><small>Updated {new Date(product.availabilityUpdatedAt).toLocaleDateString()}</small></div><Link className="marketplace-card__link" href={`/marketplace/products/${product.id}`}>View listing <span aria-hidden="true">→</span></Link></article>)}</div>}
      </section>
    </>}
  </main>;
}
