"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createAuthClient } from "better-auth/react";

const authClient = createAuthClient();
type Business = {
  id: string; name: string; category: string; contactName: string; email: string; phone: string;
  state: string; cityLga: string; address: string; registrationNumber: string | null;
  businessRole: "buyer" | "supplier" | "both"; verificationStatus: string; rejectionReason: string | null;
};

export default function AccountPage({ market }: { market: { country: string; currency: string; timeZone: string } }) {
  const [user, setUser] = useState<{ id: string; name: string; email: string } | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pick<Business, "id" | "name" | "category" | "state" | "businessRole" | "verificationStatus">[]>([]);

  async function refresh() {
    const session = await authClient.getSession();
    setUser(session.data?.user ?? null);
    if (session.data?.user) {
      const response = await fetch("/api/businesses");
      const data = await response.json();
      if (response.ok) setBusinesses(data.businesses);
      const operatorResponse = await fetch("/api/operator/businesses");
      if (operatorResponse.ok) {
        const operatorData = await operatorResponse.json();
        setPending(operatorData.businesses);
      } else setPending([]);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setBusy(true);
    const data = new FormData(event.currentTarget);
    const result = mode === "register"
      ? await authClient.signUp.email({ name: String(data.get("name")), email: String(data.get("email")), password: String(data.get("password")) })
      : await authClient.signIn.email({ email: String(data.get("email")), password: String(data.get("password")) });
    setBusy(false);
    if (result.error) setMessage(result.error.message ?? "Unable to authenticate. Check your details and try again.");
    else { setMessage(mode === "register" ? "Account created. Add a business profile below." : "You are signed in."); await refresh(); }
  }

  async function handleBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setBusy(true);
    const data = new FormData(event.currentTarget);
    const payload = Object.fromEntries(data.entries());
    const response = await fetch("/api/businesses", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json(); setBusy(false);
    if (!response.ok) setMessage(result.issues?.map((issue: { message: string }) => issue.message).join(" ") ?? result.error);
    else { setMessage("Business profile saved. It is unsubmitted until you request a review."); event.currentTarget.reset(); await refresh(); }
  }

  async function handleProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = await authClient.updateUser({ name: String(data.get("profileName")) });
    setBusy(false);
    if (result.error) setMessage(result.error.message ?? "Unable to update your profile.");
    else { setMessage("Profile updated."); await refresh(); }
  }

  async function submitForReview(id: string) {
    setBusy(true); setMessage("");
    const response = await fetch(`/api/businesses/${id}/submit`, { method: "POST" });
    const result = await response.json(); setBusy(false);
    setMessage(response.ok ? "Application sent for internal review." : result.error);
    await refresh();
  }

  async function signOut() {
    await authClient.signOut(); setUser(null); setBusinesses([]); setPending([]); setMessage("You are signed out.");
  }

  async function review(id: string, decision: "verified" | "rejected") {
    const reason = decision === "rejected" ? window.prompt("Enter the reason for rejection (required):") : undefined;
    if (decision === "rejected" && !reason) return;
    setBusy(true);
    const response = await fetch(`/api/operator/businesses/${id}/verification`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(decision === "rejected" ? { decision, reason } : { decision }) });
    const result = await response.json(); setBusy(false);
    setMessage(response.ok ? `Application marked ${decision}.` : result.error);
    await refresh();
  }

  return <main className="shell">
    <header className="topbar"><a className="wordmark" href="/" aria-label="TradeLoop home"><span className="logo-crop"><img src="/tradeloop-logo.png" alt="TradeLoop" /></span></a><span>Business accounts · Stage 1A</span></header>
    <section className="intro"><p className="eyebrow">NIGERIAN BUSINESS PROCUREMENT</p><h1>Set up your TradeLoop account</h1><p>Create a personal login, then connect one or more business profiles. Business review is an internal TradeLoop workflow.</p></section>
    {message && <p className="notice" role="status">{message}</p>}
    {!user ? <section className="card auth-card"><div className="tabs"><button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Create account</button><button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Sign in</button></div>
      <form onSubmit={handleAuth} className="form-grid">
        {mode === "register" && <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={160} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Password<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={12} maxLength={128} /><small>Use at least 12 characters.</small></label>
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
      </form></section> : <>
      <section className="welcome"><form onSubmit={handleProfile} className="profile-form"><p className="eyebrow">PERSONAL PROFILE</p><label>Full name<input name="profileName" defaultValue={user.name} autoComplete="name" required minLength={2} maxLength={160} /></label><p>{user.email}</p><button className="quiet" disabled={busy}>Save profile</button></form><button className="quiet" onClick={signOut}>Sign out</button></section>
      <section className="card"><h2>Add a business profile</h2><p>Your profile starts as unsubmitted. TradeLoop registration does not verify a business.</p>
        <form onSubmit={handleBusiness} className="form-grid two-col">
          <label>Business name<input name="name" required minLength={2} maxLength={160} /></label>
          <label>Business category<input name="category" placeholder="e.g. Retail grocery" required minLength={2} maxLength={100} /></label>
          <label>Contact person's name<input name="contactName" required minLength={2} maxLength={160} /></label>
          <label>Business email<input name="email" type="email" required maxLength={254} /></label>
          <label>Business phone<input name="phone" type="tel" placeholder="08012345678 or +2348012345678" required /></label>
          <label>Business role<select name="businessRole" defaultValue="buyer"><option value="buyer">Buyer</option><option value="supplier">Supplier</option><option value="both">Buyer and supplier</option></select></label>
          <label>State<input name="state" required /></label>
          <label>City / LGA<input name="cityLga" required /></label>
          <label className="wide">Business address<textarea name="address" required minLength={5} maxLength={300} rows={3} /></label>
          <label className="wide">Registration number <span className="optional">Optional</span><input name="registrationNumber" maxLength={80} /></label>
          <button className="primary wide" disabled={busy}>{busy ? "Saving…" : "Save business profile"}</button>
        </form>
      </section>
      {businesses.length > 0 && <section className="business-list"><h2>Your businesses</h2>{businesses.map((business) => <article className="card business" key={business.id}>
        <div className="business-heading"><div><h3>{business.name}</h3><p>{business.category} · {business.state} · {business.businessRole}</p></div><span className={`status status-${business.verificationStatus}`}>{business.verificationStatus}</span></div>
        {business.rejectionReason && <p className="reason">Review note: {business.rejectionReason}</p>}
        {(business.verificationStatus === "unsubmitted" || business.verificationStatus === "rejected") && <button className="secondary" disabled={busy} onClick={() => void submitForReview(business.id)}>Submit for review</button>}
        {business.verificationStatus === "verified" && <p className="review-note">Internal review completed. No external CAC, identity or address check is represented here.</p>}
      </article>)}</section>}
      {pending.length > 0 && <section className="business-list"><h2>Operator review queue</h2>{pending.map((business) => <article className="card business" key={business.id}>
        <div className="business-heading"><div><h3>{business.name}</h3><p>{business.category} · {business.state} · {business.businessRole}</p></div><span className="status status-pending">pending</span></div>
        <div className="actions"><button className="secondary" disabled={busy} onClick={() => void review(business.id, "verified")}>Mark internally reviewed</button><button className="reject" disabled={busy} onClick={() => void review(business.id, "rejected")}>Reject with reason</button></div>
      </article>)}</section>}
    </>}
    <footer>TradeLoop · Business account setup · {market.country} · {market.currency} · {market.timeZone}</footer>
  </main>;
}
