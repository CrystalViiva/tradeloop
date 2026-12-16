"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createAuthClient } from "better-auth/react";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

const authClient = createAuthClient();

type Business = {
  id: string;
  name: string;
  category: string;
  contactName: string;
  email: string;
  phone: string;
  state: string;
  cityLga: string;
  address: string;
  registrationNumber: string | null;
  businessRole: "buyer" | "supplier" | "both";
  verificationStatus: "unsubmitted" | "pending" | "verified" | "rejected";
  rejectionReason: string | null;
};

type PendingBusiness = Pick<Business, "id" | "name" | "category" | "state" | "businessRole" | "verificationStatus"> & { submittedAt: string | null };
type User = { id: string; name: string; email: string };
type Section = "overview" | "businesses" | "account" | "reviews";

const roleNames: Record<Business["businessRole"], string> = {
  buyer: "Buyer",
  supplier: "Supplier",
  both: "Buyer and supplier",
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "TL";
}

function BrandLogo({ light = false }: { light?: boolean }) {
  return <a className={`brand-logo ${light ? "brand-logo--light" : ""}`} href="/" aria-label="TradeLoop home">
    <span className="logo-crop"><img src={light ? "/tradeloop-logo-light.png" : "/tradeloop-logo.png"} alt="TradeLoop" /></span>
  </a>;
}

function Icon({ name }: { name: "overview" | "businesses" | "account" | "reviews" }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    businesses: <><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" /><path d="M9 9h.01M15 9h.01" /></>,
    account: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    reviews: <><path d="M4 5h16v14H4z" /><path d="m8 12 2.5 2.5L16 9" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function RoleBadge({ role }: { role: Business["businessRole"] }) {
  return <span className="role-badge">{roleNames[role]}</span>;
}

export default function AccountPage({ market }: { market: { country: string; currency: string; timeZone: string } }) {
  const [user, setUser] = useState<User | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [pending, setPending] = useState<PendingBusiness[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [mode, setMode] = useState<"register" | "login">("register");
  const [section, setSection] = useState<Section>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async (authenticatedUser?: User) => {
    try {
      const session = authenticatedUser ? null : await authClient.getSession({ query: { disableCookieCache: true } });
      const currentUser = authenticatedUser ?? session?.data?.user as User | undefined;
      setUser(currentUser ?? null);
      if (!currentUser) {
        setBusinesses([]);
        setPending([]);
        setCanReview(false);
        setSelectedBusinessId("");
        return;
      }

      const [businessResponse, operatorResponse] = await Promise.all([
        fetch("/api/businesses", { cache: "no-store" }),
        fetch("/api/operator/businesses", { cache: "no-store" }),
      ]);
      const businessData = businessResponse.ok ? await businessResponse.json() as { businesses: Business[] } : { businesses: [] };
      const operatorData = operatorResponse.ok ? await operatorResponse.json() as { businesses: PendingBusiness[] } : { businesses: [] };
      const nextBusinesses = businessData.businesses;
      setBusinesses(nextBusinesses);
      setPending(operatorData.businesses);
      setCanReview(operatorResponse.ok);
      setSelectedBusinessId((current) => nextBusinesses.some((business) => business.id === current)
        ? current : nextBusinesses[0]?.id ?? "");
    } catch {
      setMessage("We could not load your account. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  const selectedBusiness = useMemo(() => businesses.find((business) => business.id === selectedBusinessId) ?? businesses[0], [businesses, selectedBusinessId]);
  const supplierCount = businesses.filter((business) => business.businessRole !== "buyer").length;
  const needsAttentionCount = businesses.filter((business) => business.verificationStatus === "unsubmitted" || business.verificationStatus === "rejected").length;
  const firstName = user?.name.trim().split(/\s+/)[0] || "there";

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = mode === "register"
      ? await authClient.signUp.email({ name: String(data.get("name")), email: String(data.get("email")), password: String(data.get("password")) })
      : await authClient.signIn.email({ email: String(data.get("email")), password: String(data.get("password")) });
    setBusy(false);
    if (result.error) setMessage(result.error.message ?? "Unable to authenticate. Check your details and try again.");
    else {
      setMessage(mode === "register" ? "Your account is ready. Add a business profile to continue." : "You are signed in.");
      const signedInUser = result.data && "user" in result.data ? result.data.user as User : undefined;
      await refresh(signedInUser);
    }
  }

  async function handleBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    const response = await fetch("/api/businesses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(result.issues?.map((issue: { message: string }) => issue.message).join(" ") ?? result.error ?? "We could not save this business.");
    } else {
      setSelectedBusinessId(result.business.id);
      setMessage("Business profile saved. It is unsubmitted until you request internal review.");
      form.reset();
      await refresh();
    }
  }

  async function handleProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    const result = await authClient.updateUser({ name: String(data.get("profileName")) });
    setBusy(false);
    if (result.error) setMessage(result.error.message ?? "Unable to update your profile.");
    else {
      setMessage("Profile updated.");
      await refresh();
    }
  }

  async function submitForReview(id: string) {
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/businesses/${id}/submit`, { method: "POST" });
    const result = await response.json();
    setBusy(false);
    setMessage(response.ok ? "Application sent for internal review." : result.error);
    await refresh();
  }

  async function review(id: string, decision: "verified" | "rejected") {
    const reason = decision === "rejected" ? window.prompt("Enter the reason for rejection (required):") : undefined;
    if (decision === "rejected" && !reason) return;
    setBusy(true);
    const response = await fetch(`/api/operator/businesses/${id}/verification`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(decision === "rejected" ? { decision, reason } : { decision }),
    });
    const result = await response.json();
    setBusy(false);
    setMessage(response.ok ? `Application marked ${decision}.` : result.error);
    await refresh();
  }

  async function signOut() {
    const result = await authClient.signOut();
    if (result.error) {
      setMessage(result.error.message ?? "Unable to sign out. Try again.");
      return;
    }
    setUser(null);
    setBusinesses([]);
    setPending([]);
    setCanReview(false);
    setSelectedBusinessId("");
    setMessage("You are signed out.");
  }

  function navigateTo(target: Section) {
    setSection(target);
    setMobileNavOpen(false);
  }

  if (loading) return <main className="auth-shell">
    <header className="auth-topbar"><BrandLogo /><span>Business workspace</span></header>
    <div className="loading-state" role="status"><span className="spinner" aria-hidden="true" />Loading your TradeLoop account…</div>
  </main>;

  if (!user) return <main className="auth-shell">
    <header className="auth-topbar"><BrandLogo /><span>Business workspace</span></header>
    <div className="auth-layout">
      <section className="auth-intro">
        <p className="eyebrow">PROCUREMENT FOR INDEPENDENT BUSINESSES</p>
        <h1>Build your business account on TradeLoop.</h1>
        <p>Manage buyer and supplier business profiles from one place. Your business details stay connected to your account and its members.</p>
        <div className="auth-note"><span className="auth-note__dot" aria-hidden="true" /><p>Business registration is not external verification. Internal review status is shown clearly in your workspace.</p></div>
      </section>
      <Card className="auth-card">
        <div className="tabs" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Create account</button>
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Sign in</button>
        </div>
        <div role="tabpanel">
          <h2>{mode === "register" ? "Get started" : "Welcome back"}</h2>
          <p className="form-intro">{mode === "register" ? "Create a personal account, then add your business." : "Sign in to view your business workspace."}</p>
          <form onSubmit={(event) => void handleAuth(event)} className="form-grid">
            {mode === "register" && <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={160} /></label>}
            <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
            <label>Password<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={12} maxLength={128} />
              {mode === "register" && <small>Use at least 12 characters.</small>}</label>
            <Button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</Button>
          </form>
        </div>
      </Card>
    </div>
    {message && <p className="toast toast--auth" role="status">{message}</p>}
    <footer className="auth-footer">TradeLoop · Business accounts · {market.country} · {market.currency}</footer>
  </main>;

  const navItems: { id: Section; label: string; icon: "overview" | "businesses" | "account" | "reviews" }[] = [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "businesses", label: "Businesses", icon: "businesses" },
    { id: "account", label: "Account", icon: "account" },
    ...(canReview ? [{ id: "reviews" as const, label: "Review queue", icon: "reviews" as const }] : []),
  ];

  return <div className="app-shell">
    {mobileNavOpen && <button className="sidebar-overlay" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
    <aside className={`sidebar ${mobileNavOpen ? "sidebar--open" : ""}`}>
      <div className="sidebar-brand"><BrandLogo light /></div>
      <p className="sidebar-label">WORKSPACE</p>
      <nav id="primary-navigation" className="sidebar-nav" aria-label="Main navigation">
        {navItems.map((item) => <a key={item.id} href={`#${item.id}`} className={section === item.id ? "active" : ""}
          aria-current={section === item.id ? "page" : undefined} onClick={() => navigateTo(item.id)}>
          <Icon name={item.icon} /><span>{item.label}</span>{item.id === "reviews" && pending.length > 0 && <span className="nav-count">{pending.length}</span>}
        </a>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-account">
        <span className="avatar avatar--sidebar" aria-hidden="true">{initials(user.name)}</span>
        <div><strong>{user.name}</strong><span>{businesses.length} {businesses.length === 1 ? "business" : "businesses"}</span></div>
      </div>
      <div className="sidebar-market">{market.country} · {market.currency}</div>
    </aside>

    <div className="main-column">
      <header className="dashboard-topbar">
        <button className="mobile-menu" type="button" aria-label="Open navigation" aria-expanded={mobileNavOpen} aria-controls="primary-navigation" onClick={() => setMobileNavOpen(true)}>
          <span /><span /><span />
        </button>
        <span className="topbar-context">Business workspace</span>
        <div className="topbar-user"><span className="avatar" aria-hidden="true">{initials(user.name)}</span><span className="topbar-user__name">{user.name}</span>
          <Button variant="quiet" className="topbar-signout" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </header>

      <main id="main-content" className="dashboard-content">
        {message && <p className="toast" role="status">{message}</p>}

        <section id="overview" className="dashboard-section" aria-labelledby="overview-title">
          <div className="welcome-heading">
            <div><p className="eyebrow">TRADELOOP WORKSPACE</p><h1 id="overview-title">Welcome back, {firstName}</h1>
              <p className="section-lede">A clear view of your account and business profiles.</p></div>
            <a className="button button--primary" href="#businesses" onClick={() => navigateTo("businesses")}>Add a business <span aria-hidden="true">+</span></a>
          </div>

          <div className="stat-grid" aria-label="Business account summary">
            <Card className="stat-card"><span className="stat-label">Business accounts</span><strong className="stat-value">{businesses.length.toString().padStart(2, "0")}</strong><span className="stat-caption">Connected to your account</span></Card>
            <Card className="stat-card"><span className="stat-label">Supplier capability</span><strong className="stat-value">{supplierCount.toString().padStart(2, "0")}</strong><span className="stat-caption">Supplier or dual-role businesses</span></Card>
            <Card className="stat-card"><span className="stat-label">Needs your attention</span><strong className="stat-value">{needsAttentionCount.toString().padStart(2, "0")}</strong><span className="stat-caption">Not submitted or needs changes</span></Card>
          </div>

          <div className="overview-grid">
            <Card className="selected-business-card">
              {selectedBusiness ? <>
                <div className="card-heading"><div><p className="eyebrow">SELECTED BUSINESS</p><h2>{selectedBusiness.name}</h2></div><StatusBadge status={selectedBusiness.verificationStatus} /></div>
                {businesses.length > 1 && <label className="business-switcher">Business account<select aria-label="Selected business" value={selectedBusiness.id} onChange={(event) => setSelectedBusinessId(event.currentTarget.value)}>
                  {businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
                </select></label>}
                <div className="role-row"><RoleBadge role={selectedBusiness.businessRole} /><span className="business-category">{selectedBusiness.category}</span></div>
                <dl className="business-details">
                  <div><dt>Location</dt><dd>{selectedBusiness.cityLga}, {selectedBusiness.state}</dd></div>
                  <div><dt>Business contact</dt><dd>{selectedBusiness.email}</dd></div>
                </dl>
                <a className="text-link" href="#businesses" onClick={() => navigateTo("businesses")}>Manage business profiles <span aria-hidden="true">→</span></a>
              </> : <EmptyState title="Add your first business" description="Your business overview will appear here after you create a profile." action={<a className="text-link" href="#businesses" onClick={() => navigateTo("businesses")}>Create a business profile →</a>} />}
            </Card>

            <Card className="profile-summary">
              <div className="profile-summary__top"><span className="avatar avatar--large" aria-hidden="true">{initials(user.name)}</span><div><p className="eyebrow">YOUR ACCOUNT</p><h2>{user.name}</h2></div></div>
              <p className="profile-email">{user.email}</p>
              <div className="profile-summary__footer"><span>Personal profile</span><a className="text-link" href="#account" onClick={() => navigateTo("account")}>Manage <span aria-hidden="true">→</span></a></div>
            </Card>
          </div>

          <Card className="activity-card">
            <div className="card-heading"><div><p className="eyebrow">PROCUREMENT WORKSPACE</p><h2>Recent activity</h2></div></div>
            <EmptyState title="No procurement activity yet" description="Marketplace and collective procurement activity will appear here when those workflows are available." />
          </Card>
        </section>

        <section id="businesses" className="dashboard-section page-section" aria-labelledby="businesses-title">
          <PageHeader titleId="businesses-title" eyebrow="BUSINESS ACCOUNTS" title="Your businesses" description="Each profile has its own buyer or supplier capability and internal review status." />
          {businesses.length > 0 ? <div className="business-list-grid">
            {businesses.map((business) => <Card key={business.id} className="business-card">
              <div className="business-card__heading"><div><h3>{business.name}</h3><p>{business.category}</p></div><StatusBadge status={business.verificationStatus} /></div>
              <div className="role-row"><RoleBadge role={business.businessRole} /><span className="business-location">{business.cityLga}, {business.state}</span></div>
              <p className="business-review-copy">{business.verificationStatus === "verified"
                ? "Internal review completed. This does not represent external CAC, identity, or address verification."
                : business.verificationStatus === "pending" ? "Your application is awaiting internal review."
                  : business.verificationStatus === "rejected" ? `Changes are needed before resubmission.${business.rejectionReason ? ` ${business.rejectionReason}` : ""}`
                    : "This profile has not been submitted for internal review."}</p>
              {(business.verificationStatus === "unsubmitted" || business.verificationStatus === "rejected") &&
                <Button variant="secondary" disabled={busy} onClick={() => void submitForReview(business.id)}>Submit for review</Button>}
            </Card>)}
          </div> : <Card><EmptyState title="No business profiles yet" description="Create a buyer, supplier, or dual-role business profile to connect it to your account." /></Card>}

          <Card className="form-card" id="add-business">
            <PageHeader eyebrow="NEW PROFILE" title="Add a business" description="Registration creates an unsubmitted profile. It does not verify the business." />
            <form onSubmit={(event) => void handleBusiness(event)} className="form-grid form-grid--two">
              <label>Business name<input name="name" required minLength={2} maxLength={160} /></label>
              <label>Business category<input name="category" placeholder="e.g. Retail grocery" required minLength={2} maxLength={100} /></label>
              <label>Contact person's name<input name="contactName" required minLength={2} maxLength={160} /></label>
              <label>Business email<input name="email" type="email" required maxLength={254} /></label>
              <label>Business phone<input name="phone" type="tel" placeholder="08012345678 or +2348012345678" required /></label>
              <label>Business role<select name="businessRole" defaultValue="buyer"><option value="buyer">Buyer</option><option value="supplier">Supplier</option><option value="both">Buyer and supplier</option></select></label>
              <label>State<input name="state" required /></label>
              <label>City / LGA<input name="cityLga" required /></label>
              <label className="field-wide">Business address<textarea name="address" required minLength={5} maxLength={300} rows={3} /></label>
              <label className="field-wide">Registration number <span className="optional">Optional</span><input name="registrationNumber" maxLength={80} /></label>
              <div className="form-actions field-wide"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Create business profile"}</Button></div>
            </form>
          </Card>
        </section>

        <section id="account" className="dashboard-section page-section" aria-labelledby="account-title">
          <PageHeader titleId="account-title" eyebrow="PERSONAL DETAILS" title="Account" description="Update the name associated with your TradeLoop login." />
          <Card className="account-form-card">
            <form onSubmit={(event) => void handleProfile(event)} className="form-grid">
              <label>Full name<input key={`${user.id}-${user.name}`} name="profileName" defaultValue={user.name} autoComplete="name" required minLength={2} maxLength={160} /></label>
              <label>Email<input value={user.email} readOnly aria-describedby="email-note" /></label>
              <small id="email-note">Email address changes are not available here.</small>
              <div><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button></div>
            </form>
            <div className="account-signout"><div><h3>Sign out</h3><p>End this session on the current device.</p></div><Button variant="quiet" onClick={() => void signOut()}>Sign out</Button></div>
          </Card>
        </section>

        {canReview && <section id="reviews" className="dashboard-section page-section" aria-labelledby="reviews-title">
          <PageHeader titleId="reviews-title" eyebrow="OPERATOR TOOLS" title="Review queue" description="Internal business profile submissions awaiting an operator decision." />
          {pending.length ? <div className="business-list-grid">{pending.map((business) => <Card key={business.id} className="business-card">
            <div className="business-card__heading"><div><h3>{business.name}</h3><p>{business.category} · {business.state}</p></div><StatusBadge status="pending" /></div>
            <div className="role-row"><RoleBadge role={business.businessRole} /><span className="business-location">Submitted {business.submittedAt ? new Date(business.submittedAt).toLocaleDateString("en-NG") : "date unavailable"}</span></div>
            <div className="form-actions"><Button variant="secondary" disabled={busy} onClick={() => void review(business.id, "verified")}>Approve internal review</Button><Button variant="danger" disabled={busy} onClick={() => void review(business.id, "rejected")}>Reject with reason</Button></div>
          </Card>)}</div> : <Card><EmptyState title="No profiles awaiting review" description="New submissions will appear here." /></Card>}
        </section>}

        <footer className="dashboard-footer">TradeLoop · Business workspace · {market.country} · {market.currency} · {market.timeZone}</footer>
      </main>
    </div>
  </div>;
}
