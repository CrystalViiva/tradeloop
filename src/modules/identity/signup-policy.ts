const privilegeFields = ["role", "roles", "isAdmin", "isOperator", "isSupplier", "platformRole", "permissions"] as const;

/** Remove privilege-shaped input before the public sign-up request reaches Better Auth. */
export function stripPublicPrivilegeFields(body: Record<string, unknown>): void {
  for (const field of privilegeFields) delete body[field];
}
