"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { SupplierCatalogue } from "./supplier-catalogue";
import { OperatorCatalogue } from "./operator-catalogue";
import { DashboardRequestError, errorMessage, isRecord, requestDashboardJson } from "./dashboard-api";

type BusinessContext = {
  id: string;
  name: string;
  businessRole: "buyer" | "supplier" | "both";
  verificationStatus: "unsubmitted" | "pending" | "verified" | "rejected";
  membershipRole: "owner" | "admin" | "member";
};
type ServiceArea = { state: string; areas: string[] };
type EvidenceDeclaration = { type: string; description: string };
type SupplierApplication = {
  id: string;
  businessId: string;
  revision: number;
  status: "pending" | "action_required" | "approved" | "rejected";
  description: string;
  serviceCoverage: ServiceArea[];
  requestedCategories: string[];
  fulfilmentCapabilities: string[];
  evidenceDeclarations: EvidenceDeclaration[];
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  rejectionReason: string | null;
};
type SupplierProfile = {
  businessId: string;
  description: string;
  serviceCoverage: ServiceArea[];
  fulfilmentCapabilities: string[];
  activatedAt: string;
  updatedAt: string;
};
type SupplierEvent = {
  id: string;
  applicationId: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  actorId: string;
  createdAt: string;
};
type SupplierApplicationData = { applications: SupplierApplication[]; profile: SupplierProfile | null; events: SupplierEvent[] };
type QueueApplication = {
  id: string;
  businessId: string;
  revision: number;
  submittedAt: string;
  businessName: string;
  category: string;
  state: string;
  cityLga: string;
  businessRole: "supplier" | "both";
};
type OperatorDetail = {
  application: SupplierApplication;
  business: { name: string; category: string; contactName: string; email: string; phone: string; state: string; cityLga: string; address: string; registrationNumber: string | null; verificationStatus: string };
  applicantName: string;
  events: Array<SupplierEvent & { actorName: string }>;
};
type ViewState = "loading" | "available" | "empty" | "error" | "unavailable";

function isApplicationData(value: unknown): value is SupplierApplicationData {
  return isRecord(value) && Array.isArray(value.applications) && Array.isArray(value.events)
    && (value.profile === null || isRecord(value.profile));
}
function isQueue(value: unknown): value is { applications: QueueApplication[] } {
  return isRecord(value) && Array.isArray(value.applications) && value.applications.every((item) => isRecord(item)
    && typeof item.id === "string" && typeof item.businessId === "string" && typeof item.businessName === "string"
    && typeof item.submittedAt === "string" && (item.businessRole === "supplier" || item.businessRole === "both"));
}
function isOperatorDetail(value: unknown): value is OperatorDetail {
  return isRecord(value) && isRecord(value.application) && isRecord(value.business)
    && Array.isArray(value.events) && typeof value.applicantName === "string";
}
function displayDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("en-NG") : "—";
}
function joinCoverage(items: ServiceArea[] | undefined) {
  return (items ?? []).map((item) => `${item.state}: ${item.areas.join(", ")}`).join("\n");
}
function joinList(items: string[] | undefined) { return (items ?? []).join(", "); }

function parseApplicationForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const coverage = String(data.get("serviceCoverage")).split(/\r?\n/).map((line) => {
    const [state, ...areas] = line.split(":");
    return { state: state.trim(), areas: areas.join(":").split(",").map((area) => area.trim()).filter(Boolean) };
  }).filter((item) => item.state && item.areas.length);
  const evidenceDeclarations = String(data.get("evidenceDeclarations")).split(/\r?\n/).map((line) => {
    const [type, ...description] = line.split(":");
    return { type: type.trim(), description: description.join(":").trim() };
  }).filter((item) => item.type && item.description);
  return {
    description: String(data.get("description")),
    serviceCoverage: coverage,
    requestedCategories: String(data.get("requestedCategories")).split(",").map((item) => item.trim()).filter(Boolean),
    fulfilmentCapabilities: String(data.get("fulfilmentCapabilities")).split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    evidenceDeclarations,
    responseToRequest: String(data.get("responseToRequest") ?? "").trim() || undefined,
  };
}

export function SupplierWorkspace({ business, canReview }: { business: BusinessContext | null; canReview: boolean }) {
  const [applicationData, setApplicationData] = useState<SupplierApplicationData | null>(null);
  const [applicationState, setApplicationState] = useState<ViewState>("unavailable");
  const [queue, setQueue] = useState<QueueApplication[]>([]);
  const [queueState, setQueueState] = useState<ViewState>(canReview ? "loading" : "unavailable");
  const [selectedId, setSelectedId] = useState("");
  const [operatorDetail, setOperatorDetail] = useState<OperatorDetail | null>(null);
  const [detailState, setDetailState] = useState<ViewState>("unavailable");
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [message, setMessage] = useState("");

  const canManage = Boolean(business && business.membershipRole !== "member"
    && (business.businessRole === "supplier" || business.businessRole === "both"));
  const canApply = Boolean(canManage && business?.verificationStatus === "verified");

  const refreshQueue = useCallback(async () => {
    if (!canReview) return;
    setQueueState("loading");
    try {
      const result = await requestDashboardJson("/api/operator/supplier-applications", { cache: "no-store" }, isQueue);
      setQueue(result.applications);
      setQueueState(result.applications.length ? "available" : "empty");
      setSelectedId((current) => result.applications.some((item) => item.id === current) ? current : result.applications[0]?.id ?? "");
    } catch (error) {
      if (error instanceof DashboardRequestError && error.kind === "authentication") setQueueState("unavailable");
      else if (error instanceof DashboardRequestError && error.kind === "authorization") setQueueState("unavailable");
      else {
        setQueueState("error");
        setMessage(errorMessage(error, "We could not load supplier applications."));
      }
    }
  }, [canReview]);

  const refreshApplicationData = useCallback(async () => {
    if (!business || !canApply) {
      setApplicationData(null);
      setApplicationState("unavailable");
      return;
    }
    setApplicationState("loading");
    try {
      const result = await requestDashboardJson(`/api/businesses/${business.id}/supplier-application`, { cache: "no-store" }, isApplicationData);
      setApplicationData(result);
      setApplicationState(result.applications.length || result.profile ? "available" : "empty");
    } catch (error) {
      setApplicationState("error");
      setMessage(errorMessage(error, "We could not load this supplier application."));
    }
  }, [business, canApply]);

  useEffect(() => { void refreshApplicationData(); }, [refreshApplicationData]);
  useEffect(() => { void refreshQueue(); }, [refreshQueue]);

  async function loadOperatorDetail(id: string) {
    setSelectedId(id);
    setOperatorDetail(null);
    setDetailState("loading");
    setMessage("");
    try {
      const detail = await requestDashboardJson(`/api/operator/supplier-applications/${id}`, { cache: "no-store" }, isOperatorDetail);
      setOperatorDetail(detail);
      setDetailState("available");
      setRejectReason("");
    } catch (error) {
      setDetailState("error");
      setMessage(errorMessage(error, "We could not load this supplier application."));
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || submitting || !canApply || applicationData?.applications[0]?.status === "pending"
      || applicationData?.applications[0]?.status === "approved") return;
    const payload = parseApplicationForm(event.currentTarget);
    setSubmitting(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/businesses/${business.id}/supplier-application`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      }, (value): value is { application: SupplierApplication } => isRecord(value) && isRecord(value.application));
      setMessage("Supplier application submitted for operator review.");
      await Promise.all([refreshApplicationData(), refreshQueue()]);
    } catch (error) {
      setMessage(errorMessage(error, "We could not submit the supplier application."));
    } finally { setSubmitting(false); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || savingProfile || !canApply || !applicationData?.profile) return;
    const payload = parseApplicationForm(event.currentTarget);
    const profilePayload = {
      description: payload.description,
      serviceCoverage: payload.serviceCoverage,
      fulfilmentCapabilities: payload.fulfilmentCapabilities,
    };
    setSavingProfile(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/businesses/${business.id}/supplier-profile`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(profilePayload),
      }, (value): value is { profile: SupplierProfile } => isRecord(value) && isRecord(value.profile));
      setMessage("Supplier profile saved.");
      await refreshApplicationData();
    } catch (error) {
      setMessage(errorMessage(error, "We could not save the supplier profile."));
    } finally { setSavingProfile(false); }
  }

  async function decide(id: string, decision: "approved" | "rejected" | "request_information") {
    if (reviewing || !operatorDetail || operatorDetail.application.id !== id || operatorDetail.application.status !== "pending") return;
    const reason = rejectReason.trim();
    if (decision !== "approved" && reason.length < 5) {
      setMessage("Enter a meaningful review note of at least five characters.");
      return;
    }
    const action = decision === "approved" ? "approve and activate this supplier"
      : decision === "rejected" ? "reject this supplier application" : "request additional information from this applicant";
    if (!window.confirm(`Are you sure you want to ${action}?`)) return;
    setReviewing(true);
    setMessage("");
    try {
      await requestDashboardJson(`/api/operator/supplier-applications/${id}/decision`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "approved" ? { decision } : { decision, reason }),
      }, (value): value is { application: SupplierApplication } => isRecord(value) && isRecord(value.application));
      await Promise.all([loadOperatorDetail(id), refreshQueue(), refreshApplicationData()]);
      setMessage(decision === "approved" ? "Supplier approved and activated."
        : decision === "rejected" ? "Supplier application rejected." : "Additional information requested from the applicant.");
    } catch (error) {
      setMessage(errorMessage(error, "We could not save this supplier decision."));
      if (error instanceof DashboardRequestError && error.status === 409) {
        await Promise.all([loadOperatorDetail(id), refreshQueue()]);
      }
    } finally { setReviewing(false); }
  }

  const latest = applicationData?.applications[0];
  const formSource = applicationData?.profile ?? (latest?.status === "rejected" || latest?.status === "action_required" ? latest : null);
  const initialValues = formSource ? {
    description: formSource.description,
    serviceCoverage: joinCoverage(formSource.serviceCoverage),
    requestedCategories: joinList("requestedCategories" in formSource ? formSource.requestedCategories : undefined),
    fulfilmentCapabilities: formSource.fulfilmentCapabilities.join("\n"),
    evidenceDeclarations: latest?.evidenceDeclarations.map((item) => `${item.type}: ${item.description}`).join("\n") ?? "",
  } : { description: "", serviceCoverage: "", requestedCategories: "", fulfilmentCapabilities: "", evidenceDeclarations: "" };

  return <section id="suppliers" className="dashboard-section page-section" aria-labelledby="suppliers-title">
    <PageHeader titleId="suppliers-title" eyebrow="SUPPLIER MANAGEMENT" title="Supplier workspace" description="Supplier approval is separate from business verification and requires an operator decision." action={canManage && business ? <span className="role-badge">{business.name}</span> : undefined} />
    {message && <p className="toast supplier-message" role="status">{message}</p>}

    {business && canManage && <Card className="form-card supplier-application-card">
      {business.verificationStatus !== "verified" ? <EmptyState title="Business verification required" description="Complete the existing business verification process before applying for supplier approval." />
        : applicationState === "loading" ? <p className="inline-loading" role="status">Loading supplier application…</p>
          : applicationState === "error" ? <EmptyState title="Supplier application unavailable" description="The request failed and was not treated as an empty application." action={<Button variant="secondary" onClick={() => void refreshApplicationData()}>Retry</Button>} />
            : applicationData?.profile ? <>
              <div className="business-card__heading"><div><p className="eyebrow">APPROVED SUPPLIER</p><h3>Supplier profile</h3></div><StatusBadge status="approved" /></div>
              <p className="business-review-copy">Activated {displayDate(applicationData.profile.activatedAt)}. Manage supplier profile details and product listings below.</p>
              <form key={`${business.id}-profile-${applicationData.profile.updatedAt}`} onSubmit={(event) => void saveProfile(event)} className="form-grid">
                <label>Business description<textarea name="description" defaultValue={initialValues.description} required minLength={20} maxLength={3000} rows={4} /></label>
                <label>States and LGAs served<textarea name="serviceCoverage" defaultValue={initialValues.serviceCoverage} required rows={4} aria-describedby="coverage-format" /></label>
                <small id="coverage-format">Enter one area per line as State: LGA, LGA.</small>
                <label>General fulfilment capabilities<textarea name="fulfilmentCapabilities" defaultValue={initialValues.fulfilmentCapabilities} required rows={3} /></label>
                <div><Button type="submit" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save supplier profile"}</Button></div>
              </form>
            </>
              : latest?.status === "pending" ? <>
                <div className="business-card__heading"><div><p className="eyebrow">APPLICATION {latest.revision}</p><h3>Awaiting operator review</h3></div><StatusBadge status="pending" /></div>
                <p className="business-review-copy">Submitted {displayDate(latest.submittedAt)}. Five business days is the review target, not a guaranteed response time. This submission is locked while it is under review.</p>
                <Button variant="secondary" onClick={() => void refreshApplicationData()}>Refresh application</Button>
              </>
                : <>
                  <div className="business-card__heading"><div><p className="eyebrow">{latest ? `RESUBMISSION ${latest.revision + 1}` : "NEW APPLICATION"}</p><h3>{latest?.status === "action_required" ? "Respond to operator request" : latest?.status === "rejected" ? "Correct and resubmit" : "Apply for supplier approval"}</h3></div>{latest && <StatusBadge status={latest.status} />}</div>
                  {latest?.status === "action_required" && <>
                    <p className="rejection-notice"><strong>Operator request:</strong> {applicationData?.events.find((event) => event.applicationId === latest.id && event.eventType === "information_requested")?.reason ?? "Review the request in your application history."}</p>
                    <p className="business-review-copy">Update the requested details and submit a new revision. Your previous submission and the operator request remain in the review history.</p>
                  </>}
                  {latest?.status === "rejected" && <p className="rejection-notice"><strong>Reason:</strong> {latest.rejectionReason}</p>}
                  {applicationState === "empty" && <p className="business-review-copy">The business profile supplies verified business identity and operating location. Add service coverage and supplier-specific details below.</p>}
                  <form key={`${business.id}-application-${latest?.revision ?? 0}`} onSubmit={(event) => void submitApplication(event)} className="form-grid">
                    <label>Business description<textarea name="description" defaultValue={initialValues.description} required minLength={20} maxLength={3000} rows={4} /></label>
                    <label>States and LGAs served<textarea name="serviceCoverage" defaultValue={initialValues.serviceCoverage} required rows={4} aria-describedby="supplier-coverage-format" /></label>
                    <small id="supplier-coverage-format">Enter one area per line as State: LGA, LGA.</small>
                    <label>Product categories<input name="requestedCategories" defaultValue={initialValues.requestedCategories} required aria-describedby="supplier-category-note" /></label>
                    <small id="supplier-category-note">List the categories you supply, separated by commas. These are application details, not a marketplace taxonomy.</small>
                    <label>General fulfilment capabilities<textarea name="fulfilmentCapabilities" defaultValue={initialValues.fulfilmentCapabilities} required rows={3} /></label>
                    {latest?.status === "action_required" && <label>Response to operator request<textarea name="responseToRequest" required minLength={5} maxLength={2000} rows={3} aria-describedby="supplier-response-note" /></label>}
                    {latest?.status === "action_required" && <small id="supplier-response-note">Explain how the requested corrections or information are addressed.</small>}
                    <label>Evidence you can provide <span className="optional">Optional</span><textarea name="evidenceDeclarations" defaultValue={initialValues.evidenceDeclarations} rows={3} aria-describedby="supplier-evidence-note" /></label>
                    <small id="supplier-evidence-note">List type and short description per line. File uploads are not available. Do not enter identity or account numbers here.</small>
                    <div className="form-actions"><Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : latest ? "Submit corrected application" : "Submit supplier application"}</Button></div>
                  </form>
                </>}
      {applicationData?.events && applicationData.events.length > 0 && <div className="review-history">
        <h3>Application history</h3><ol>{applicationData.events.map((event) => <li key={event.id}>
          <div><strong>{event.eventType.replaceAll("_", " ")}</strong><span>{displayDate(event.createdAt)}</span></div>
          {event.reason && <p>{event.reason}</p>}
        </li>)}</ol>
      </div>}
    </Card>}

    {business && !canManage && <Card><EmptyState title="Supplier management unavailable" description="Supplier applications are managed by business owners or administrators for businesses with supplier capability." /></Card>}

    {business && (business.businessRole === "supplier" || business.businessRole === "both") && <SupplierCatalogue
      businessId={business.id} canManage={business.membershipRole === "owner" || business.membershipRole === "admin"}
    />}

    {canReview && <div className="supplier-review-section">
      <PageHeader eyebrow="OPERATOR TOOLS" title="Supplier application review" description="Review private application details. Approval activates supplier access; it does not complete external verification." action={<Button variant="secondary" disabled={queueState === "loading"} onClick={() => void refreshQueue()}>{queueState === "loading" ? "Refreshing…" : "Refresh queue"}</Button>} />
      {queueState === "loading" ? <p className="inline-loading" role="status">Loading supplier applications…</p>
        : queueState === "error" ? <Card><EmptyState title="Supplier queue unavailable" description="The failed request was not treated as an empty queue." action={<Button variant="secondary" onClick={() => void refreshQueue()}>Retry</Button>} /></Card>
          : queueState === "empty" || queue.length === 0 ? <Card><EmptyState title="No supplier applications awaiting review" description="New verified-business applications will appear here." /></Card>
            : <div className="business-list-grid">{queue.map((item) => <Card key={item.id} className="business-card">
              <div className="business-card__heading"><div><h3>{item.businessName}</h3><p>{item.category} · {item.cityLga}, {item.state}</p></div><StatusBadge status="pending" /></div>
              <p className="business-location">Revision {item.revision} · Submitted {displayDate(item.submittedAt)}</p>
              <Button variant="secondary" disabled={detailState === "loading"} onClick={() => void loadOperatorDetail(item.id)}>View supplier application</Button>
            </Card>)}</div>}
      {selectedId && <div className="review-detail-wrap" aria-live="polite">
        {detailState === "loading" && <p className="inline-loading" role="status">Loading supplier application details…</p>}
        {detailState === "error" && <Card><EmptyState title="Application details unavailable" description="The review queue remains available." action={<Button variant="secondary" onClick={() => void loadOperatorDetail(selectedId)}>Retry</Button>} /></Card>}
        {detailState === "available" && operatorDetail && <Card className="review-detail">
          <div className="review-detail__heading"><div><p className="eyebrow">SUPPLIER APPLICATION · REVISION {operatorDetail.application.revision}</p><h2>{operatorDetail.business.name}</h2></div><StatusBadge status={operatorDetail.application.status} /></div>
          <dl className="review-fields">
            <div><dt>Business category</dt><dd>{operatorDetail.business.category}</dd></div><div><dt>Business capability</dt><dd>{operatorDetail.business.verificationStatus} · supplier</dd></div>
            <div><dt>Contact person</dt><dd>{operatorDetail.business.contactName}</dd></div><div><dt>Contact email</dt><dd>{operatorDetail.business.email}</dd></div>
            <div><dt>Contact phone</dt><dd>{operatorDetail.business.phone}</dd></div><div><dt>Operating state</dt><dd>{operatorDetail.business.state}</dd></div>
            <div><dt>City / LGA</dt><dd>{operatorDetail.business.cityLga}</dd></div><div className="review-field-wide"><dt>Operating address (private)</dt><dd>{operatorDetail.business.address}</dd></div>
            <div><dt>Registration number</dt><dd>{operatorDetail.business.registrationNumber || "Not provided"}</dd></div>
            <div><dt>Submitted by</dt><dd>{operatorDetail.applicantName} · {displayDate(operatorDetail.application.submittedAt)}</dd></div>
            <div className="review-field-wide"><dt>Business description</dt><dd>{operatorDetail.application.description}</dd></div>
            <div className="review-field-wide"><dt>States and LGAs served</dt><dd>{joinCoverage(operatorDetail.application.serviceCoverage).split("\n").map((line) => <span key={line} className="supplier-list-line">{line}</span>)}</dd></div>
            <div><dt>Requested product categories</dt><dd>{operatorDetail.application.requestedCategories.join(", ")}</dd></div>
            <div><dt>General fulfilment capabilities</dt><dd>{operatorDetail.application.fulfilmentCapabilities.join(", ")}</dd></div>
            <div className="review-field-wide"><dt>Evidence declarations (no files attached)</dt><dd>{operatorDetail.application.evidenceDeclarations.length ? operatorDetail.application.evidenceDeclarations.map((item, index) => <span key={`${item.type}-${index}`} className="supplier-list-line">{item.type}: {item.description}</span>) : "None declared. File uploads are not enabled."}</dd></div>
          </dl>
          <div className="review-history"><h3>Supplier application history</h3>{operatorDetail.events.length ? <ol>{operatorDetail.events.map((event) => <li key={event.id}>
            <div><strong>{event.eventType.replaceAll("_", " ")} · {event.fromStatus ?? "—"} → {event.toStatus}</strong><span>{displayDate(event.createdAt)}</span></div>
            <p>{event.actorName}{event.reason ? ` · ${event.reason}` : ""}</p>
          </li>)}</ol> : <p>No supplier review events recorded.</p>}</div>
          {operatorDetail.application.status === "pending" && <div className="review-actions">
            <label>Rejection reason or requested changes<textarea value={rejectReason} onChange={(event) => setRejectReason(event.currentTarget.value)} minLength={5} maxLength={1000} rows={3} aria-describedby="supplier-review-note" /></label>
            <small id="supplier-review-note">Required for rejection or a request for additional information. Optional for approval.</small>
            <div className="form-actions">
              <Button variant="secondary" disabled={reviewing} onClick={() => void decide(operatorDetail.application.id, "approved")}>{reviewing ? "Saving…" : "Approve and activate"}</Button>
              <Button variant="danger" disabled={reviewing || rejectReason.trim().length < 5} onClick={() => void decide(operatorDetail.application.id, "rejected")}>{reviewing ? "Saving…" : "Reject application"}</Button>
              <Button variant="quiet" disabled={reviewing || rejectReason.trim().length < 5} onClick={() => void decide(operatorDetail.application.id, "request_information")}>{reviewing ? "Saving…" : "Request changes"}</Button>
            </div>
          </div>}
        </Card>}
      </div>}
    </div>}
    {canReview && <OperatorCatalogue />}
  </section>;
}
