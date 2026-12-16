export type VerificationStatus = "unsubmitted" | "pending" | "verified" | "rejected";
export type MembershipRole = "owner" | "admin" | "member";

export function canAccessBusiness(isMember: boolean): boolean {
  return isMember;
}

export function canEditBusiness(role: MembershipRole): boolean {
  return role === "owner" || role === "admin";
}

export function canSubmitForReview(status: VerificationStatus, role: MembershipRole): boolean {
  return canEditBusiness(role) && (status === "unsubmitted" || status === "rejected");
}

export function canReviewBusiness(isOperator: boolean, status: VerificationStatus): boolean {
  return isOperator && status === "pending";
}
