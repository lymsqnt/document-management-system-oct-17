export type AuditAction =
  | "Sign In"
  | "Sign Out"
  | "Account Created"
  | "Profile Updated"
  | "Password Changed"
  | "Password Reset"
  | "Document Uploaded"
  | "Document Updated"
  | "Student Deleted"
  | "Student Status Updated"
  | "Account Approved"
  | "Account Rejected"
  | "Student Encoding Approved"
  | "Student Encoding Rejected"
  | "Document Request Released"
  | "Document Request Approved"
  | "Document Request Rejected"
  | "Document Viewed"
  | "Document Downloaded"
  | "Role Created"
  | "Role Updated"
  | "Role Deleted";

export type AuditResourceType = "Account" | "Profile" | "Security" | "Document" | "Student" | "Approval" | "Role";

export type AuditLog = {
  id: string;
  timestamp: string;
  user: string;
  email: string;
  role: string;
  action: AuditAction;
  resourceType: AuditResourceType;
  resource: string;
  details: string;
};
