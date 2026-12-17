"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createAuthClient } from "better-auth/react";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { DashboardRequestError, errorMessage, isRecord, requestDashboardJson } from "./dashboard-api";
import { SupplierWorkspace } from "./supplier-workspace";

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
  membershipRole?: "owner" | "admin" | "member";
  verificationStatus: "unsubmitted" | "pending" | "verified" | "rejected";
  rejectionReason: string | null;
};

type PendingBusiness = Pick<Business, "id" | "name" | "category" | "state" | "businessRole" | "verificationStatus"> & { submittedAt: string | null };
type ReviewEvent = { id: string; fromStatus: string; toStatus: string; note: string | null; createdAt: string; actorId: string; actorName: string };
type ReviewDetail = { business: Business & { countryCode: string; submittedAt: string | null; reviewedAt: string | null }; events: ReviewEvent[] };
type User = { id: string; name: string; email: string };
type Section = "overview" | "businesses" | "account" | "reviews" | "suppliers";
type LoadState = "loading" | "available" | "empty" | "error" | "unavailable";

function isBusinessList(value: unknown): value is { businesses: Business[] } {
  return isRecord(value) && Array.isArray(value.businesses) && value.businesses.every((item) => isRecord(item)
    && typeof item.id === "string" && typeof item.name === "string" && typeof item.category === "string"
    && typeof item.contactName === "string" && typeof item.email === "string" && typeof item.phone === "string"
    && typeof item.state === "string" && typeof item.cityLga === "string" && typeof item.address === "string"
    && typeof item.countryCode === "string"
    && (typeof item.registrationNumber === "string" || item.registrationNumber === null)
    && ["buyer", "supplier", "both"].includes(String(item.businessRole))
    && (item.membershipRole === undefined || ["owner", "admin", "member"].includes(String(item.membershipRole)))
    && ["unsubmitted", "pending", "verified", "rejected"].includes(String(item.verificationStatus))
    && (typeof item.rejectionReason === "string" || item.rejectionReason === null)
    && (typeof item.submittedAt === "string" || item.submittedAt === null)
    && (typeof item.reviewedAt === "string" || item.reviewedAt === null)
    && (typeof item.reviewedBy === "string" || item.reviewedBy === null)
    && typeof item.createdAt === "string" && typeof item.updatedAt === "string");
}

function isPendingList(value: unknown): value is { businesses: PendingBusiness[] } {
  return isRecord(value) && Array.isArray(value.businesses) && value.businesses.every((item) => isRecord(item)
    && typeof item.id === "string" && typeof item.name === "string" && typeof item.category === "string"
    && typeof item.state === "string" && item.verificationStatus === "pending"
    && ["buyer", "supplier", "both"].includes(String(item.businessRole))
    && (typeof item.submittedAt === "string" || item.submittedAt === null));
}

function isReviewDetail(value: unknown): value is ReviewDetail {
  return isRecord(value) && isBusinessList({ businesses: [value.business] }) && isRecord(value.business)
    && typeof value.business.countryCode === "string"
    && (typeof value.business.submittedAt === "string" || value.business.submittedAt === null)
    && (typeof value.business.reviewedAt === "string" || value.business.reviewedAt === null)
    && Array.isArray(value.events)
    && value.events.every((event) => isRecord(event) && typeof event.id === "string"
      && typeof event.fromStatus === "string" && typeof event.toStatus === "string"
      && (typeof event.note === "string" || event.note === null) && typeof event.createdAt === "string"
      && typeof event.actorId === "string" && typeof event.actorName === "string");
}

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

function Icon({ name }: { name: "overview" | "businesses" | "account" | "reviews" | "suppliers" | "marketplace" }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    businesses: <><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5" /><path d="M9 9h.01M15 9h.01" /></>,
    account: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    reviews: <><path d="M4 5h16v14H4z" /><path d="m8 12 2.5 2.5L16 9" /></>,
    suppliers: <><path d="M3 20h18M5 20V8l7-5 7 5v12" /><path d="M9 20v-6h6v6M9 9h.01M15 9h.01" /></>,
    marketplace: <><path d="M4 7h16l1 4H3l1-4Z" /><path d="M5 11v9h14v-9M9 20v-5h6v5" /><path d="M7 7V4h10v3" /></>,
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
  const [sessionError, setSessionError] = useState("");
  const [businessLoad, setBusinessLoad] = useState<LoadState>("loading");
  const [reviewLoad, setReviewLoad] = useState<LoadState>("loading");
  const [detailLoad, setDetailLoad] = useState<LoadState>("unavailable");
  const [reviewDetail, setReviewDetail] = useState<ReviewDetail | null>(null);
  const [selectedReviewId, setSelectedReviewId] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async (authenticatedUser?: User) => {
    setSessionError("");
    setBusinessLoad("loading");
    setReviewLoad("loading");
    try {
      const session = authenticatedUser ? null : await authClient.getSession({ query: { disableCookieCache: true } });
      if (session?.error) throw new Error(session.error.message ?? "We could not check your session. Try again.");
      const currentUser = authenticatedUser ?? session?.data?.user as User | undefined;
      setUser(currentUser ?? null);
      if (!currentUser) {
        setBusinesses([]);
        setPending([]);
        setCanReview(false);
        setSelectedBusinessId("");
        setSelectedReviewId("");
        setBusinessLoad("empty");
        setReviewLoad("unavailable");
        setReviewDetail(null);
        return;
      }

      const [businessResult, operatorResult] = await Promise.allSettled([
        requestDashboardJson("/api/businesses", { cache: "no-store" }, isBusinessList),
        requestDashboardJson("/api/operator/businesses", { cache: "no-store" }, isPendingList),
      ]);
      if (businessResult.status === "fulfilled") {
        const nextBusinesses = businessResult.value.businesses;
        setBusinesses(nextBusinesses);
        setBusinessLoad(nextBusinesses.length ? "available" : "empty");
        setSelectedBusinessId((current) => nextBusinesses.some((business) => business.id === current)
          ? current : nextBusinesses[0]?.id ?? "");
      } else {
        setBusinessLoad("error");
        setMessage(errorMessage(businessResult.reason, "We could not load your businesses. Try again."));
        if (businessResult.reason instanceof DashboardRequestError && businessResult.reason.kind === "authentication") setUser(null);
      }

      if (operatorResult.status === "fulfilled") {
        const nextPending = operatorResult.value.businesses;
        setPending(nextPending);
        setCanReview(true);
        setReviewLoad(nextPending.length ? "available" : "empty");
        setSelectedReviewId((current) => current || nextPending[0]?.id || "");
      } else if (operatorResult.reason instanceof DashboardRequestError && operatorResult.reason.kind === "authorization") {
        setPending([]);
        setCanReview(false);
        setReviewLoad("unavailable");
      } else {
        setCanReview(true);
        setReviewLoad("error");
        setMessage(errorMessage(operatorResult.reason, "We could not load the review queue. Try again."));
        if (operatorResult.reason instanceof DashboardRequestError && operatorResult.reason.kind === "authentication") setUser(null);
      }
    } catch (error) {
      const message = errorMessage(error, "We could not check your session. Try again.");
      setSessionError(message);
      setMessage(message);
      setBusinessLoad("error");
      setReviewLoad("error");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshQueue = useCallback(async () => {
    setReviewLoad("loading");
    try {
      const result = await requestDashboardJson("/api/operator/businesses", { cache: "no-store" }, isPendingList);
      setPending(result.businesses);
      setCanReview(true);
      setReviewLoad(result.businesses.length ? "available" : "empty");
      setSelectedReviewId((current) => current || result.businesses[0]?.id || "");
    } catch (error) {
      if (error instanceof DashboardRequestError && error.kind === "authentication") {
        setUser(null);
        setMessage(errorMessage(error));
      } else if (error instanceof DashboardRequestError && error.kind === "authorization") {
        setCanReview(false);
        setPending([]);
        setReviewLoad("unavailable");
      } else {
        setReviewLoad("error");
        setMessage(errorMessage(error, "We could not load the review queue. Try again."));
      }
    }
  }, []);

  async function loadReviewDetail(id: string) {
    setMessage("");
    setSelectedReviewId(id);
    setReviewDetail(null);
    setRejectReason("");
    setDetailLoad("loading");
    try {
      const detail = await requestDashboardJson(`/api/operator/businesses/${id}`, { cache: "no-store" }, isReviewDetail);
      setReviewDetail(detail);
      setDetailLoad("available");
    } catch (error) {
      setDetailLoad("error");
      setMessage(errorMessage(error, "We could not load this application. Try again."));
      if (error instanceof DashboardRequestError && (error.kind === "authentication" || error.kind === "authorization")) {
        if (error.kind === "authentication") setUser(null);
        setCanReview(false);
        setPending([]);
        setReviewDetail(null);
      }
    }
  }

  function retryAccountLoad() {
    setMessage("");
    void refresh();
  }

  function retryReviewQueue() {
    setMessage("");
    void refreshQueue();
  }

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
    if (busy) return;
    setMessage("");
    setBusy(true);
    try {
      const data = new FormData(event.currentTarget);
      const result = mode === "register"
        ? await authClient.signUp.email({ name: String(data.get("name")), email: String(data.get("email")), password: String(data.get("password")) })
        : await authClient.signIn.email({ email: String(data.get("email")), password: String(data.get("password")) });
      if (result.error) setMessage(result.error.message ?? "Unable to authenticate. Check your details and try again.");
      else {
        if (!result.data || !("user" in result.data) || !isRecord(result.data.user)
          || typeof result.data.user.id !== "string" || typeof result.data.user.name !== "string" || typeof result.data.user.email !== "string") {
          throw new DashboardRequestError("The authentication service returned an unexpected response. Try again.", "invalid");
        }
        setMessage(mode === "register" ? "Your account is ready. Add a business profile to continue." : "You are signed in.");
        const signedInUser = result.data && "user" in result.data ? result.data.user as User : undefined;
        await refresh(signedInUser);
      }
    } catch (error) {
      setMessage(errorMessage(error, "Unable to authenticate. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  async function handleBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const result = await requestDashboardJson("/api/businesses", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      }, (value): value is { business: Business } => isRecord(value) && isBusinessList({ businesses: [value.business] }));
      setSelectedBusinessId(result.business.id);
      setMessage("Business profile saved. It is unsubmitted until you request internal review.");
      form.reset();
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error, "We could not save this business."));
    } finally {
      setBusy(false);
    }
  }

  async function handleProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const data = new FormData(event.currentTarget);
      const result = await authClient.updateUser({ name: String(data.get("profileName")) });
      if (result.error) setMessage(result.error.message ?? "Unable to update your profile.");
      else {
        if (!result.data || result.data.status !== true) {
          throw new DashboardRequestError("The profile service returned an unexpected response. Try again.", "invalid");
        }
        setMessage("Profile updated.");
        await refresh();
      }
    } catch (error) {
      setMessage(errorMessage(error, "Unable to update your profile. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  async function submitForReview(id: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/businesses/${id}/submit`, { method: "POST" },
        (value): value is { business: { id: string; verificationStatus: "pending"; submittedAt: string } } => isRecord(value)
          && isRecord(value.business) && typeof value.business.id === "string"
          && value.business.verificationStatus === "pending" && typeof value.business.submittedAt === "string");
      setMessage("Application sent for internal review.");
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error, "We could not submit the application."));
    } finally {
      setBusy(false);
    }
  }

  async function review(id: string, decision: "verified" | "rejected") {
    if (reviewSubmitting || !reviewDetail || reviewDetail.business.verificationStatus !== "pending") return;
    const reason = rejectReason.trim();
    if (decision === "rejected" && reason.length < 5) {
      setMessage("Enter a rejection reason of at least 5 characters.");
      return;
    }
    const action = decision === "verified" ? "verify this business application" : "reject this business application";
    if (!window.confirm(`Are you sure you want to ${action}?`)) return;
    setReviewSubmitting(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/operator/businesses/${id}/verification`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "rejected" ? { decision, reason } : { decision }),
      }, (value): value is { business: ReviewDetail["business"] } => isRecord(value)
        && isBusinessList({ businesses: [value.business] }) && isRecord(value.business)
        && typeof value.business.countryCode === "string"
        && (typeof value.business.submittedAt === "string" || value.business.submittedAt === null)
        && (typeof value.business.reviewedAt === "string" || value.business.reviewedAt === null));
      setMessage(`Application marked ${decision}.`);
      const detailResult = requestDashboardJson(`/api/operator/businesses/${id}`, { cache: "no-store" }, isReviewDetail);
      const queueResult = refreshQueue();
      try {
        const detail = await detailResult;
        setReviewDetail(detail);
        setDetailLoad("available");
      } catch (error) {
        setDetailLoad("error");
        setMessage(`Decision saved. ${errorMessage(error, "Application details could not be refreshed.")}`);
      }
      await queueResult;
    } catch (error) {
      setMessage(errorMessage(error, "We could not save this review decision."));
      if (error instanceof DashboardRequestError && (error.kind === "authentication" || error.kind === "authorization")) {
        if (error.kind === "authentication") setUser(null);
        setCanReview(false);
        setPending([]);
        setReviewDetail(null);
      }
      if (error instanceof DashboardRequestError && error.status === 409) {
        try {
          const detail = await requestDashboardJson(`/api/operator/businesses/${id}`, { cache: "no-store" }, isReviewDetail);
          setReviewDetail(detail);
          setDetailLoad("available");
          await refreshQueue();
        } catch { /* Keep the decision error visible; the details panel can be retried. */ }
      }
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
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
      setSelectedReviewId("");
      setReviewDetail(null);
      setMessage("You are signed out.");
    } catch (error) {
      setMessage(errorMessage(error, "Unable to sign out. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  function navigateTo(target: Section) {
    setSection(target);
    setMobileNavOpen(false);
  }

  if (loading) return <main className="auth-shell">
    <header className="auth-topbar"><BrandLogo /><span>Business workspace</span></header>
    <div className="loading-state" role="status"><span className="spinner" aria-hidden="true" />Loading your TradeLoop account…</div>
  </main>;

  if (sessionError && !user) return <main className="auth-shell">
    <header className="auth-topbar"><BrandLogo /><span>Business workspace</span></header>
    <section className="session-error" aria-labelledby="session-error-title">
      <h1 id="session-error-title">We could not load your account</h1>
      <p role="alert">{sessionError}</p>
      <Button disabled={loading} onClick={() => { setMessage(""); setLoading(true); void refresh(); }}>{loading ? "Checking…" : "Try again"}</Button>
    </section>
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

  const canManageSupplier = Boolean(selectedBusiness
    && selectedBusiness.membershipRole !== "member"
    && (selectedBusiness.businessRole === "supplier" || selectedBusiness.businessRole === "both"));
  const navItems: { id: Section; label: string; icon: "overview" | "businesses" | "account" | "reviews" | "suppliers" }[] = [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "businesses", label: "Businesses", icon: "businesses" },
    ...((canManageSupplier || canReview) ? [{ id: "suppliers" as const, label: "Supplier workspace", icon: "suppliers" as const }] : []),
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
          <Icon name={item.icon} /><span>{item.label}</span>{item.id === "reviews" && reviewLoad === "available" && pending.length > 0 && <span className="nav-count">{pending.length}</span>}
        </a>)}
        <a href="/marketplace"><Icon name="marketplace" /><span>Discover products</span></a>
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-account">
        <span className="avatar avatar--sidebar" aria-hidden="true">{initials(user.name)}</span>
        <div><strong>{user.name}</strong><span>{businessLoad === "error" ? "Business data unavailable" : businessLoad === "loading" ? "Loading businesses…" : `${businesses.length} ${businesses.length === 1 ? "business" : "businesses"}`}</span></div>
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
            <Card className="stat-card"><span className="stat-label">Business accounts</span><strong className="stat-value">{businessLoad === "available" || businessLoad === "empty" ? businesses.length.toString().padStart(2, "0") : "—"}</strong><span className="stat-caption">Connected to your account</span></Card>
            <Card className="stat-card"><span className="stat-label">Supplier capability</span><strong className="stat-value">{businessLoad === "available" || businessLoad === "empty" ? supplierCount.toString().padStart(2, "0") : "—"}</strong><span className="stat-caption">Supplier or dual-role businesses</span></Card>
            <Card className="stat-card"><span className="stat-label">Needs your attention</span><strong className="stat-value">{businessLoad === "available" || businessLoad === "empty" ? needsAttentionCount.toString().padStart(2, "0") : "—"}</strong><span className="stat-caption">Not submitted or needs changes</span></Card>
          </div>

          <div className="overview-grid">
            <Card className="selected-business-card">
              {businessLoad === "error" ? <EmptyState title="Business data unavailable" description="We could not load your business profiles. Your account summary will update after a successful retry." action={<Button variant="secondary" onClick={retryAccountLoad}>Retry loading</Button>} />
                : businessLoad === "loading" ? <div className="inline-loading" role="status"><span className="spinner" aria-hidden="true" />Loading business profiles…</div>
                  : selectedBusiness ? <>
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
          {businessLoad === "error" ? <Card><EmptyState title="Business profiles could not be loaded" description="Check your connection or try again. A failed request is not treated as an empty list." action={<Button variant="secondary" onClick={retryAccountLoad}>Retry</Button>} /></Card>
            : businessLoad === "loading" ? <p className="inline-loading" role="status"><span className="spinner" aria-hidden="true" />Loading business profiles…</p>
              : businesses.length > 0 ? <div className="business-list-grid">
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

        {(canManageSupplier || canReview) && <SupplierWorkspace
          business={selectedBusiness ? {
            id: selectedBusiness.id,
            name: selectedBusiness.name,
            businessRole: selectedBusiness.businessRole,
            verificationStatus: selectedBusiness.verificationStatus,
            membershipRole: selectedBusiness.membershipRole ?? "member",
          } : null}
          canReview={canReview}
        />}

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
          <PageHeader titleId="reviews-title" eyebrow="OPERATOR TOOLS" title="Review queue" description="Internal business profile submissions awaiting an operator decision. Review the full application and history before deciding." action={<Button variant="secondary" disabled={reviewLoad === "loading"} onClick={retryReviewQueue}>{reviewLoad === "loading" ? "Refreshing…" : "Refresh queue"}</Button>} />
          {reviewLoad === "error" ? <Card><EmptyState title="Review queue unavailable" description="The request failed. It was not treated as an empty queue." action={<Button variant="secondary" onClick={retryReviewQueue}>Retry</Button>} /></Card>
            : reviewLoad === "loading" ? <p className="inline-loading" role="status"><span className="spinner" aria-hidden="true" />Loading review queue…</p>
              : reviewLoad === "empty" ? <Card><EmptyState title="No profiles awaiting review" description="New submissions will appear here." /></Card>
                : pending.length ? <div className="business-list-grid">{pending.map((business) => <Card key={business.id} className="business-card">
            <div className="business-card__heading"><div><h3>{business.name}</h3><p>{business.category} · {business.state}</p></div><StatusBadge status="pending" /></div>
            <div className="role-row"><RoleBadge role={business.businessRole} /><span className="business-location">Submitted {business.submittedAt ? new Date(business.submittedAt).toLocaleDateString("en-NG") : "date unavailable"}</span></div>
            <Button variant="secondary" disabled={detailLoad === "loading"} onClick={() => void loadReviewDetail(business.id)}>{selectedReviewId === business.id && detailLoad === "available" && reviewDetail?.business.id === business.id ? "Refresh application details" : "View application"}</Button>
          </Card>)}</div> : <Card><EmptyState title="No profiles awaiting review" description="New submissions will appear here." /></Card>}

          {selectedReviewId && <div className="review-detail-wrap" aria-live="polite">
            {detailLoad === "loading" && <p className="inline-loading" role="status"><span className="spinner" aria-hidden="true" />Loading application details…</p>}
            {detailLoad === "error" && <Card><EmptyState title="Application details unavailable" description="We could not retrieve this application. The queue remains available." action={<Button variant="secondary" onClick={() => void loadReviewDetail(selectedReviewId)}>Retry</Button>} /></Card>}
            {detailLoad === "available" && reviewDetail && <Card className="review-detail" aria-labelledby="review-detail-title">
              <div className="review-detail__heading"><div><p className="eyebrow">APPLICATION DETAILS</p><h2 id="review-detail-title">{reviewDetail.business.name}</h2></div><StatusBadge status={reviewDetail.business.verificationStatus} /></div>
              <dl className="review-fields">
                <div><dt>Category</dt><dd>{reviewDetail.business.category}</dd></div>
                <div><dt>Business capability</dt><dd>{roleNames[reviewDetail.business.businessRole]}</dd></div>
                <div><dt>Contact person</dt><dd>{reviewDetail.business.contactName}</dd></div>
                <div><dt>Contact email</dt><dd>{reviewDetail.business.email}</dd></div>
                <div><dt>Contact phone</dt><dd>{reviewDetail.business.phone}</dd></div>
                <div><dt>Country</dt><dd>{reviewDetail.business.countryCode}</dd></div>
                <div><dt>State</dt><dd>{reviewDetail.business.state}</dd></div>
                <div><dt>City / LGA</dt><dd>{reviewDetail.business.cityLga}</dd></div>
                <div className="review-field-wide"><dt>Business address</dt><dd>{reviewDetail.business.address}</dd></div>
                <div><dt>Registration number</dt><dd>{reviewDetail.business.registrationNumber || "Not provided"}</dd></div>
                <div><dt>Submitted</dt><dd>{reviewDetail.business.submittedAt ? new Date(reviewDetail.business.submittedAt).toLocaleString("en-NG") : "Not submitted"}</dd></div>
                {reviewDetail.business.reviewedAt && <div><dt>Last reviewed</dt><dd>{new Date(reviewDetail.business.reviewedAt).toLocaleString("en-NG")}</dd></div>}
              </dl>
              <div className="review-history">
                <h3>Verification history</h3>
                {reviewDetail.events.length ? <ol>{reviewDetail.events.map((item) => <li key={item.id}>
                  <div><strong>{item.fromStatus} → {item.toStatus}</strong><span>{new Date(item.createdAt).toLocaleString("en-NG")}</span></div>
                  <p>{item.actorName} {item.note ? `· ${item.note}` : "· No note"}</p>
                </li>)}</ol> : <p>No verification events recorded.</p>}
              </div>
              {reviewDetail.business.verificationStatus === "pending" && <div className="review-actions">
                <label>Rejection reason (required to reject)<textarea value={rejectReason} onChange={(event) => setRejectReason(event.currentTarget.value)} required minLength={5} maxLength={1000} rows={3} /></label>
                <div className="form-actions">
                  <Button variant="secondary" disabled={reviewSubmitting} onClick={() => void review(reviewDetail.business.id, "verified")}>{reviewSubmitting ? "Saving…" : "Verify application"}</Button>
                  <Button variant="danger" disabled={reviewSubmitting || rejectReason.trim().length < 5} onClick={() => void review(reviewDetail.business.id, "rejected")}>{reviewSubmitting ? "Saving…" : "Reject application"}</Button>
                </div>
              </div>}
            </Card>}
          </div>}
        </section>}

        <footer className="dashboard-footer">TradeLoop · Business workspace · {market.country} · {market.currency} · {market.timeZone}</footer>
      </main>
    </div>
  </div>;
}
