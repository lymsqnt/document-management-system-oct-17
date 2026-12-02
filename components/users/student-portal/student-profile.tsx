"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { BookOpen, CalendarDays, Check, Download, Eye, FileText, GraduationCap, Mail, Upload, UserRound } from "lucide-react";
import Sidebar from "@/components/users/layout/sidebar";
import Topbar from "@/components/shared/layout/topbar";
import { getCurrentUser } from "@/lib/shared/storage/accounts";
import { logActivity } from "@/lib/shared/storage/audit-logs";
import { COURSE_LABELS, DOCUMENT_TYPES } from "@/lib/users/constants/student";
import { getStudentDocuments, saveStudentDocuments, STUDENT_DOCUMENTS_UPDATED_EVENT } from "@/lib/users/storage/student-documents";
import type { StudentDocument } from "@/lib/users/types/student";
import { validateRequirementFile } from "@/lib/shared/validations/files";

const normalizeId = (value: string | undefined) => value?.trim().toUpperCase() ?? "";

function toDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Unable to read file."));
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.readAsDataURL(file);
  });
}

export default function StudentProfile() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [records, setRecords] = useState<StudentDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busyDocument, setBusyDocument] = useState("");

  useEffect(() => {
    setSidebarOpen(window.innerWidth >= 1024);
    const user = getCurrentUser();
    setStudentId(normalizeId(user?.studentId));
    setStudentName(user?.fullName ?? "");
    setStudentEmail(user?.email ?? "");

    const refresh = () => setRecords(getStudentDocuments());
    refresh();
    setLoading(false);
    window.addEventListener("storage", refresh);
    window.addEventListener(STUDENT_DOCUMENTS_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(STUDENT_DOCUMENTS_UPDATED_EVENT, refresh);
    };
  }, []);

  const myDocuments = useMemo(
    () => records.filter((document) => normalizeId(document.studentId) === studentId),
    [records, studentId],
  );
  const profile = myDocuments.find((document) => document.approvalStatus === undefined || document.approvalStatus === "approved") ?? myDocuments[0];
  const documentsByType = useMemo(() => {
    const map = new Map<string, StudentDocument>();
    myDocuments.forEach((document) => map.set(document.documentType, document));
    return map;
  }, [myDocuments]);
  const lastActivity = myDocuments.reduce((latest, document) => {
    const current = document.encodedAt || document.dateSubmitted;
    return !latest || new Date(current).getTime() > new Date(latest).getTime() ? current : latest;
  }, "");

  const formatDate = (value?: string) => {
    if (!value) return "—";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const handleUpload = async (documentType: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setNotice("");
    setError("");
    if (!file || !profile || !studentId) return;
    const fileError = validateRequirementFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    setBusyDocument(documentType);
    try {
      const fileData = await toDataUrl(file);
      const now = new Date().toISOString();
      const existing = documentsByType.get(documentType);
      let updated: StudentDocument[];
      if (existing?.approvalStatus === "pending") {
        updated = records.map((item) => item.id === existing.id ? {
          ...item,
          fileName: file.name,
          fileData,
          dateSubmitted: now,
          encodedAt: now,
          approvalReviewedAt: undefined,
          approvalReviewedBy: undefined,
          remarks: "Uploaded by student for administrator review.",
        } : item);
      } else {
        const submission: StudentDocument = {
          ...profile,
          id: crypto.randomUUID(),
          documentType,
          dateSubmitted: now,
          encodedAt: now,
          approvalStatus: "pending",
          approvalReviewedAt: undefined,
          approvalReviewedBy: undefined,
          encodedBy: studentName || "Student",
          encodedByEmail: studentEmail.trim().toLowerCase(),
          remarks: "Uploaded by student for administrator review.",
          fileName: file.name,
          fileData,
        };
        updated = [...records, submission];
      }

      const allRecords = getStudentDocuments();
      const updatedIds = new Set(updated.map((document) => document.id));
      const otherStudents = allRecords.filter((document) => normalizeId(document.studentId) !== studentId);
      const ownRecords = allRecords.filter((document) => normalizeId(document.studentId) === studentId && !updatedIds.has(document.id));
      saveStudentDocuments([...otherStudents, ...ownRecords, ...updated.filter((document) => normalizeId(document.studentId) === studentId)]);
      setRecords(getStudentDocuments());
      setNotice(`${documentType} submitted for administrator review.`);
      logActivity({
        action: "Document Uploaded",
        resourceType: "Document",
        resource: `${documentType} - ${profile.studentName}`,
        details: `Student ${profile.studentName} (${profile.studentId}) uploaded ${file.name} for review.`,
      });
    } catch {
      setError("Unable to save this file. Please choose a smaller file and try again.");
    } finally {
      setBusyDocument("");
    }
  };

  const openDocument = (document: StudentDocument) => {
    if (document.fileData) window.open(document.fileData, "_blank", "noopener,noreferrer");
  };
  const downloadDocument = (document: StudentDocument) => {
    if (!document.fileData) return;
    const link = window.document.createElement("a");
    link.href = document.fileData;
    link.download = document.fileName || document.documentType;
    link.click();
  };

  return (
    <div className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className={`min-h-screen transition-[margin] duration-300 ${sidebarOpen ? "lg:ml-[275px]" : ""}`}>
        <Topbar title="My Student Profile" onToggleSidebar={() => setSidebarOpen((open) => !open)} />
        <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
          {loading ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">Loading your student profile…</section>
          ) : !profile ? (
            <section className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
              <UserRound className="mx-auto text-amber-600" size={28} />
              <h1 className="mt-3 text-lg font-semibold">Student profile unavailable</h1>
              <p className="mt-1 text-sm text-slate-500">Contact the registrar to verify that your approved student profile is linked to your account.</p>
            </section>
          ) : (
            <>
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-5 p-5 sm:p-6">
                  <div className="flex items-center gap-4">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-blue-50 text-blue-700">
                      {profile.profileImage ? <img src={profile.profileImage} alt="" className="h-full w-full object-cover" /> : <UserRound size={34} />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Student account</p>
                      <h1 className="mt-1 truncate text-xl font-bold text-slate-900 sm:text-2xl">{profile.studentName || studentName}</h1>
                      <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-[11px] font-semibold ${profile.enrollmentStatus === "Graduated" ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"}`}>{profile.enrollmentStatus || "Enrolled"}</span>
                    </div>
                  </div>
                  <div className="grid gap-px overflow-hidden rounded-xl bg-slate-200 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    {[
                      { label: "Student Number", value: profile.studentId, Icon: FileText },
                      { label: "Course", value: `${profile.course ? COURSE_LABELS[profile.course] ?? profile.course : "—"}${profile.major && profile.major !== "N/A" ? ` · ${profile.major}` : ""}`, Icon: GraduationCap },
                      { label: "Year Level", value: profile.yearLevel || "—", Icon: BookOpen },
                      { label: "School Year", value: profile.schoolYear || "—", Icon: CalendarDays },
                      { label: "Email Address", value: profile.email || studentEmail || "—", Icon: Mail },
                      { label: "Last Activity", value: formatDate(lastActivity || profile.dateSubmitted), Icon: CalendarDays },
                    ].map(({ label, value, Icon }) => (
                      <div key={label} className="flex min-w-0 items-center gap-3 bg-[#f5f7ff] p-4">
                        <span className="rounded-full bg-white p-2 text-blue-700"><Icon size={17} /></span>
                        <div className="min-w-0"><p className="text-[10px] font-semibold text-slate-600">{label}</p><p className="mt-1 truncate text-xs text-slate-700" title={value}>{value}</p></div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div><h2 className="text-lg font-semibold text-slate-900">My Credentials</h2><p className="mt-1 text-sm text-slate-500">Upload or resubmit documents for administrator review.</p></div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{documentsByType.size} of {DOCUMENT_TYPES.length} submitted</span>
                </div>
                {(notice || error) && <p role={error ? "alert" : "status"} className={`mx-5 mt-4 rounded-lg px-3 py-2 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{error || notice}</p>}
                <div className="overflow-x-auto p-5 pt-4">
                  <table className="w-full min-w-[760px] text-left">
                    <thead><tr className="bg-slate-50 text-xs text-slate-600"><th className="rounded-l-lg px-4 py-3 font-semibold">Document</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Date Submitted</th><th className="rounded-r-lg px-4 py-3 font-semibold">Actions</th></tr></thead>
                    <tbody>{DOCUMENT_TYPES.map((documentType) => {
                      const document = documentsByType.get(documentType);
                      const status = document?.approvalStatus ?? (document ? "approved" : undefined);
                      const statusText = status === "pending" ? "Pending Review" : status === "rejected" ? "Needs Resubmission" : document ? "Approved" : "Not Submitted";
                      const statusClass = status === "pending" ? "bg-amber-50 text-amber-700" : status === "rejected" ? "bg-rose-50 text-rose-700" : document ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500";
                      const inputId = `student-credential-${documentType.replace(/\W+/g, "-").toLowerCase()}`;
                      return <tr key={documentType} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileText size={17} /></span><div><p className="text-sm font-semibold text-slate-800">{documentType}</p>{document && <p className="mt-0.5 max-w-56 truncate text-xs text-slate-500" title={document.fileName}>{document.fileName}</p>}</div></div></td>
                        <td className="px-4 py-4"><span className={`inline-flex rounded-full px-3 py-1.5 text-[11px] font-semibold ${statusClass}`}>{status === "approved" && <Check className="mr-1" size={13} />}{statusText}</span></td>
                        <td className="px-4 py-4 text-sm text-slate-600">{formatDate(document?.dateSubmitted)}</td>
                        <td className="px-4 py-4"><div className="flex flex-wrap items-center gap-2"><label htmlFor={inputId} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Upload size={14} />{busyDocument === documentType ? "Saving…" : status === "pending" ? "Replace" : status === "rejected" ? "Resubmit" : document ? "Replace" : "Upload"}<input id={inputId} type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="hidden" disabled={busyDocument === documentType} onChange={(event) => void handleUpload(documentType, event)} /></label>{document?.fileData && <><button type="button" onClick={() => openDocument(document)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"><Eye size={14} />View</button><button type="button" onClick={() => downloadDocument(document)} className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"><Download size={14} />Download</button></>}</div></td>
                      </tr>;
                    })}</tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
