"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { DashboardRequestError, errorMessage, isRecord, requestDashboardJson } from "./dashboard-api";

const kinds = [
  { id: "category", label: "Product categories" },
  { id: "unit", label: "Units of measurement" },
  { id: "currency", label: "Currencies" },
  { id: "pricing_basis", label: "Pricing bases" },
] as const;
type Kind = typeof kinds[number]["id"];
type Term = { id: string; kind: Kind; code: string; label: string; active: boolean; createdAt: string; updatedAt: string };
type TermEvent = { id: string; eventType: string; snapshot: Record<string, unknown>; createdAt: string };
type LoadState = "loading" | "available" | "empty" | "error" | "unavailable";
const isTerms = (value: unknown): value is { terms: Term[] } => isRecord(value) && Array.isArray(value.terms);
const isEvents = (value: unknown): value is { events: TermEvent[] } => isRecord(value) && Array.isArray(value.events);
const dateLabel = (value: string) => new Date(value).toLocaleString("en-NG");

export function OperatorCatalogue() {
  const [kind, setKind] = useState<Kind>("category");
  const [terms, setTerms] = useState<Term[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [events, setEvents] = useState<TermEvent[]>([]);
  const [eventsFor, setEventsFor] = useState("");
  const [editing, setEditing] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setState("loading");
    try {
      const result = await requestDashboardJson(`/api/operator/catalogue/terms?kind=${kind}`, { cache: "no-store" }, isTerms);
      setTerms(result.terms);
      setState(result.terms.length ? "available" : "empty");
    } catch (error) {
      setState(error instanceof DashboardRequestError && (error.kind === "authentication" || error.kind === "authorization") ? "unavailable" : "error");
      setMessage(errorMessage(error, "Catalogue terms could not be loaded."));
    }
  }, [kind]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function createTerm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = { kind, code: String(form.get("code") ?? "").trim().toUpperCase(), label: String(form.get("label") ?? "").trim() };
    setBusy(true); setMessage("");
    try {
      await requestDashboardJson("/api/operator/catalogue/terms", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      }, (value): value is { term: Term } => isRecord(value) && isRecord(value.term));
      formElement.reset();
      setMessage("Catalogue term created and recorded in history.");
      await refresh();
    } catch (error) { setMessage(errorMessage(error, "Catalogue term could not be created.")); }
    finally { setBusy(false); }
  }

  async function saveLabel(termId: string) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      await requestDashboardJson(`/api/operator/catalogue/terms/${termId}`, {
        method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ label: label.trim() }),
      }, (value): value is { term: Term } => isRecord(value) && isRecord(value.term));
      setEditing("");
      setMessage("Catalogue term updated and recorded in history.");
      await refresh();
    } catch (error) { setMessage(errorMessage(error, "Catalogue term could not be updated.")); }
    finally { setBusy(false); }
  }

  async function setActive(term: Term) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      await requestDashboardJson(`/api/operator/catalogue/terms/${term.id}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: !term.active }),
      }, (value): value is { term: Term } => isRecord(value) && isRecord(value.term));
      setMessage(term.active ? "Term deactivated. New product publications cannot use it." : "Term activated for new product publications.");
      await refresh();
    } catch (error) { setMessage(errorMessage(error, "Catalogue term status could not be changed.")); }
    finally { setBusy(false); }
  }

  async function toggleHistory(termId: string) {
    if (eventsFor === termId) { setEventsFor(""); return; }
    setEventsFor(termId); setEvents([]); setMessage("");
    try {
      const result = await requestDashboardJson(`/api/operator/catalogue/terms/${termId}`, { cache: "no-store" }, isEvents);
      setEvents(result.events);
    } catch (error) { setMessage(errorMessage(error, "Term history could not be loaded.")); }
  }

  return <section className="operator-catalogue page-section" aria-labelledby="operator-catalogue-title">
    <PageHeader titleId="operator-catalogue-title" eyebrow="OPERATOR TOOLS" title="Catalogue terms" description="Manage the vocabulary suppliers use on product listings. Term codes stay fixed; labels can change only before a term is used by product history." />
    {message && <p className="toast supplier-message" role="status">{message}</p>}
    <Card className="operator-catalogue__create">
      <h3>Add {kinds.find((item) => item.id === kind)?.label.toLowerCase().replace(/s$/, "")}</h3>
      <form onSubmit={(event) => void createTerm(event)} className="form-grid form-grid--two">
        <label>Term code<input name="code" required minLength={1} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" aria-describedby="operator-term-code-note" /></label>
        <label>Display label<input name="label" required minLength={1} maxLength={120} /></label>
        <small id="operator-term-code-note" className="field-wide">Codes are stable identifiers. Currency codes use three letters, such as NGN.</small>
        <div className="form-actions field-wide"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Add term"}</Button></div>
      </form>
    </Card>
    <Card className="operator-catalogue__terms">
      <div className="operator-catalogue__toolbar">
        <label>Term type<select value={kind} onChange={(event) => { setKind(event.currentTarget.value as Kind); setMessage(""); }}>
          {kinds.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <Button variant="secondary" disabled={state === "loading"} onClick={() => void refresh()}>{state === "loading" ? "Refreshing…" : "Refresh terms"}</Button>
      </div>
      {state === "loading" ? <p className="inline-loading" role="status">Loading catalogue terms…</p>
        : state === "error" || state === "unavailable" ? <EmptyState title={state === "unavailable" ? "Operator access required" : "Terms unavailable"} description={message || "The catalogue term service could not be reached."} action={<Button variant="secondary" onClick={() => void refresh()}>Retry</Button>} />
          : state === "empty" ? <EmptyState title="No terms in this group" description="Add a term above. New terms become available for supplier listings while active." />
            : <ul className="operator-catalogue__list">{terms.map((term) => <li key={term.id} className="operator-catalogue__row">
              <div className="operator-catalogue__identity"><code>{term.code}</code>{editing === term.id
                ? <form className="operator-catalogue__rename" onSubmit={(event) => { event.preventDefault(); void saveLabel(term.id); }}>
                  <label className="visually-hidden" htmlFor={`term-label-${term.id}`}>Display label for {term.code}</label>
                  <input id={`term-label-${term.id}`} value={label} onChange={(event) => setLabel(event.currentTarget.value)} maxLength={120} required />
                  <Button type="submit" disabled={busy}>Save</Button><Button type="button" variant="quiet" disabled={busy} onClick={() => setEditing("")}>Cancel</Button>
                </form> : <strong>{term.label}</strong>}
                <StatusBadge status={term.active ? "active" : "inactive"} />
              </div>
              <div className="operator-catalogue__actions">
                <Button variant="quiet" disabled={busy || editing === term.id} onClick={() => { setEditing(term.id); setLabel(term.label); }}>Edit label</Button>
                <Button variant={term.active ? "secondary" : "primary"} disabled={busy} onClick={() => void setActive(term)}>{term.active ? "Deactivate" : "Activate"}</Button>
                <Button variant="quiet" disabled={busy} aria-expanded={eventsFor === term.id} onClick={() => void toggleHistory(term.id)}>{eventsFor === term.id ? "Hide history" : "History"}</Button>
              </div>
              {eventsFor === term.id && <ol className="operator-catalogue__history">{events.length ? events.map((item) => <li key={item.id}><strong>{item.eventType.replaceAll("_", " ")}</strong><time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time><span>{String(item.snapshot.label ?? "")}</span></li>) : <li>No recorded term events.</li>}</ol>}
            </li>)}</ul>}
      <p className="catalogue-note">Inactive terms remain attached to existing listings and history. New publications require active terms. Terms cannot be deleted; create a replacement term when a used label needs a different meaning.</p>
    </Card>
  </section>;
}
