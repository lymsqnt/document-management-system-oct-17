import type { DocumentRequest } from "@/lib/shared/types/request";
import { REQUESTABLE_DOCUMENT_TYPES } from "@/lib/users/constants/student";
import { getDocumentsByStudentId } from "@/lib/users/storage/student-documents";

export const DOCUMENT_REQUESTS_KEY = "demo-document-requests";
export const DOCUMENT_REQUESTS_UPDATED_EVENT = "document-requests-updated";

export function getDocumentRequests(): DocumentRequest[] {
  if (typeof window === "undefined") return [];

  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(DOCUMENT_REQUESTS_KEY) || "[]"
    );
    if (!Array.isArray(value)) return [];

    return value.filter((entry): entry is DocumentRequest => {
      if (typeof entry !== "object" || entry === null) return false;

      const request = entry as Partial<DocumentRequest>;
      return (
        typeof request.id === "string" &&
        typeof request.studentId === "string" &&
        typeof request.studentName === "string" &&
        typeof request.documentType === "string" &&
        ["Pending Admin Review", "Approved", "Rejected", "Ready for Download"].includes(
          request.status ?? ""
        )
      );
    });
  } catch {
    return [];
  }
}

export function saveDocumentRequest(request: DocumentRequest): void {
  const requests = getDocumentRequests();
  localStorage.setItem(
    DOCUMENT_REQUESTS_KEY,
    JSON.stringify([request, ...requests])
  );
  window.dispatchEvent(new Event(DOCUMENT_REQUESTS_UPDATED_EVENT));
}

export function reviewDocumentRequest(
  id: string,
  status: Extract<DocumentRequest["status"], "Approved" | "Rejected">,
  reviewedBy: string
): boolean {
  const requests = getDocumentRequests();
  const requestIndex = requests.findIndex((request) => request.id === id);
  if (requestIndex === -1 || requests[requestIndex].status !== "Pending Admin Review") {
    return false;
  }

  if (status === "Approved") {
    const request = requests[requestIndex];
    const studentProfile = getDocumentsByStudentId(request.studentId)[0];
    if (
      studentProfile?.enrollmentStatus !== "Graduated" ||
      !REQUESTABLE_DOCUMENT_TYPES.includes(request.documentType as typeof REQUESTABLE_DOCUMENT_TYPES[number])
    ) {
      return false;
    }
  }

  requests[requestIndex] = {
    ...requests[requestIndex],
    status,
    reviewedAt: new Date().toISOString(),
    reviewedBy,
  };
  localStorage.setItem(DOCUMENT_REQUESTS_KEY, JSON.stringify(requests));
  window.dispatchEvent(new Event(DOCUMENT_REQUESTS_UPDATED_EVENT));
  return true;
}


/** Makes an approved request's uploaded credential available to its requester. */
export function releaseDocumentRequest(
  id: string,
  releasedBy: string,
  releasedDocumentId: string,
): boolean {
  const requests = getDocumentRequests();
  const requestIndex = requests.findIndex((request) => request.id === id);
  if (requestIndex === -1 || requests[requestIndex].status !== "Approved") return false;

  requests[requestIndex] = {
    ...requests[requestIndex],
    status: "Ready for Download",
    releasedAt: new Date().toISOString(),
    releasedBy,
    releasedDocumentId,
  };
  localStorage.setItem(DOCUMENT_REQUESTS_KEY, JSON.stringify(requests));
  window.dispatchEvent(new Event(DOCUMENT_REQUESTS_UPDATED_EVENT));
  return true;
}
