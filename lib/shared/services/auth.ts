import {
  clearCurrentUser,
  getAccounts,
  getCurrentUser,
  saveAccounts,
  saveCurrentUser,
} from "@/lib/shared/storage/accounts";
import type { DemoAccount, SafeUser, UserProfile } from "@/lib/shared/types/account";
import {
  normalizeName,
  type CreateAccountData,
} from "@/lib/shared/validations/create-account";
import { validateNewPassword } from "@/lib/users/validations/profile";
import { REGISTRATION_OFFICES } from "@/lib/shared/constants/account";
import { ACCOUNT_EMAIL_PATTERN, EMAIL_PATTERN } from "@/lib/shared/validations/patterns";
import { validateStrongPassword } from "@/lib/shared/validations/password";
import { getStudentDocuments } from "@/lib/users/storage/student-documents";

type ActionResult = { success: true } | { success: false; message: string };

function toSafeUser(account: DemoAccount): SafeUser {
  const { password: _password, ...safeUser } = account;
  return safeUser;
}

/** Saves a new account. Run validateCreateAccount on the form first. */
export function createAccount(form: CreateAccountData): ActionResult {
  if (form.accountType === "staff" && !(REGISTRATION_OFFICES as readonly string[]).includes(form.department)) {
    return { success: false, message: "Select an available office." };
  }

  const email = form.email.trim().toLowerCase();
  const username = form.username.trim();

  if (!EMAIL_PATTERN.test(email)) {
    return { success: false, message: "Enter a valid email address." };
  }

  const passwordError = validateStrongPassword(form.password);
  if (passwordError) return { success: false, message: passwordError };

  const accounts = getAccounts();

  let linkedStudentId: string | undefined;
  if (form.accountType === "student") {
    const matches = new Set(
      getStudentDocuments()
        .filter((document) =>
          document.email.trim().toLowerCase() === email &&
          (document.approvalStatus === undefined || document.approvalStatus === "approved")
        )
        .map((document) => document.studentId.trim().toUpperCase())
        .filter(Boolean),
    );

    if (matches.size === 0) {
      return {
        success: false,
        message: "This email is not linked to an approved student profile. Use the email encoded by the registrar.",
      };
    }
    if (matches.size > 1) {
      return {
        success: false,
        message: "This email matches more than one student profile. Please contact the registrar to correct the records.",
      };
    }
    linkedStudentId = Array.from(matches)[0];

  }

  const linkedProfile = linkedStudentId
    ? getStudentDocuments().find((document) =>
        document.studentId.trim().toUpperCase() === linkedStudentId &&
        document.email.trim().toLowerCase() === email &&
        (document.approvalStatus === undefined || document.approvalStatus === "approved"),
      )
    : undefined;

  const existingEmailIndex = accounts.findIndex((account) => account.email.trim().toLowerCase() === email);
  const existingEmailAccount = existingEmailIndex >= 0 ? accounts[existingEmailIndex] : undefined;

  if (existingEmailAccount && form.accountType !== "student") {
    return { success: false, message: "This email address is already registered." };
  }
  if (existingEmailAccount && existingEmailAccount.studentId && existingEmailAccount.studentId.trim().toUpperCase() !== linkedStudentId) {
    return { success: false, message: "This email is already linked to another student profile. Please contact the administrator." };
  }
  if (accounts.some((account, index) => index !== existingEmailIndex && account.username.toLowerCase() === username.toLowerCase())) {
    return { success: false, message: "This username is already taken." };
  }
  if (linkedStudentId && accounts.some((account, index) => index !== existingEmailIndex && account.studentId?.trim().toUpperCase() === linkedStudentId)) {
    return { success: false, message: "An account is already registered for this student profile." };
  }

  if (existingEmailAccount && linkedStudentId && linkedProfile) {
    accounts[existingEmailIndex] = {
      ...existingEmailAccount,
      fullName: linkedProfile.studentName.trim() || form.fullName.trim(),
      username,
      email,
      role: "",
      department: "",
      password: form.password,
      status: "pending",
      accountType: "student",
      studentId: linkedStudentId,
    };
    saveAccounts(accounts);
    return { success: true };
  }

  saveAccounts([
    ...accounts,
    {
      fullName: linkedProfile?.studentName.trim() || form.fullName.trim(),
      username,
      email,
      role: "",
      department: form.accountType === "staff" ? form.department : "",
      password: form.password,
      status: "pending",
      accountType: form.accountType,
      ...(linkedStudentId ? { studentId: linkedStudentId } : {}),
    },
  ]);

  return { success: true };
}

export function login(
  usernameOrEmail: string,
  password: string
):
  | { success: true; user: SafeUser }
  | { success: false; message: string } {
  const accounts = getAccounts();
  const enteredUsername = usernameOrEmail.trim().toLowerCase();

  const matchedAccount = accounts.find((account) => {
    return (
      account.username.toLowerCase() === enteredUsername ||
      account.email.toLowerCase() === enteredUsername
    );
  });

  if (!matchedAccount || matchedAccount.password !== password) {
    return {
      success: false,
      message: "Invalid username/email or password.",
    };
  }

  if (matchedAccount.status === "pending") {
    return {
      success: false,
      message: "Your account is waiting for administrator approval.",
    };
  }

  if (matchedAccount.status === "rejected") {
    return {
      success: false,
      message: "Your account request was not approved. Please contact the administrator.",
    };
  }

  const safeUser = toSafeUser(matchedAccount);

  saveCurrentUser(safeUser);

  return {
    success: true,
    user: safeUser,
  };
}

export function logout(): void {
  clearCurrentUser();
}

/** Saves profile changes. Run validateProfile on the form first. */
export function updateProfile(
  oldUsername: string,
  oldEmail: string,
  profile: UserProfile
): ActionResult {
  const accounts = getAccounts();

  const accountIndex = accounts.findIndex(
    (account) =>
      account.username === oldUsername && account.email === oldEmail
  );

  if (accountIndex === -1) {
    return {
      success: false,
      message: "Account not found. Please log in again.",
    };
  }

  const newName = normalizeName(profile.fullName);
  const newUsername = profile.username.trim();
  const newEmail = profile.email.trim().toLowerCase();

  if (!ACCOUNT_EMAIL_PATTERN.test(newEmail)) {
    return { success: false, message: "Only @gmail.com email addresses are accepted." };
  }

  // Full name, username and email must not belong to ANOTHER account.
  const others = accounts.filter((_, index) => index !== accountIndex);

  if (others.some((a) => normalizeName(a.fullName ?? "") === newName)) {
    return {
      success: false,
      message: "This full name is already used by another account.",
    };
  }

  if (
    others.some(
      (a) => (a.username ?? "").trim().toLowerCase() === newUsername.toLowerCase()
    )
  ) {
    return {
      success: false,
      message: "This username is already taken.",
    };
  }

  if (
    others.some((a) => (a.email ?? "").trim().toLowerCase() === newEmail)
  ) {
    return {
      success: false,
      message: "This email address is already registered.",
    };
  }

  accounts[accountIndex] = {
    ...accounts[accountIndex],
    ...profile,
    role: accounts[accountIndex].role,
    status: accounts[accountIndex].status ?? "approved",
  };

  saveAccounts(accounts);
  saveCurrentUser(toSafeUser(accounts[accountIndex]));

  return { success: true };
}

export function updatePassword(
  username: string,
  email: string,
  newPassword: string
): boolean {
  if (validateNewPassword(newPassword)) return false;

  const accounts = getAccounts();

  const accountIndex = accounts.findIndex(
    (account) => account.username === username && account.email === email
  );

  if (accountIndex === -1) return false;

  accounts[accountIndex].password = newPassword;
  saveAccounts(accounts);

  return true;
}

export function getAccountPassword(username: string, email: string): string {
  const account = getAccounts().find(
    (item) => item.username === username && item.email === email
  );

  return account?.password ?? "";
}

export function changePassword(
  username: string,
  email: string,
  currentPassword: string,
  newPassword: string
): ActionResult {
  const accounts = getAccounts();

  const account = accounts.find(
    (item) => item.username === username && item.email === email
  );

  if (!account) {
    return {
      success: false,
      message: "Account not found. Please log in again.",
    };
  }

  if (account.password !== currentPassword) {
    return { success: false, message: "Current password is incorrect." };
  }

  const passwordError = validateNewPassword(newPassword);

  if (passwordError) {
    return { success: false, message: passwordError };
  }

  account.password = newPassword;
  saveAccounts(accounts);

  return { success: true };
}

export function findAccountByEmail(email: string): SafeUser | null {
  const normalizedEmail = email.trim().toLowerCase();

  const account = getAccounts().find(
    (item) => item.email.toLowerCase() === normalizedEmail
  );

  return account ? toSafeUser(account) : null;
}

export function resetPasswordByEmail(
  email: string,
  newPassword: string
): ActionResult {
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { success: false, message: passwordError };

  const normalizedEmail = email.trim().toLowerCase();
  const accounts = getAccounts();

  const accountIndex = accounts.findIndex(
    (item) => item.email.toLowerCase() === normalizedEmail
  );

  if (accountIndex === -1) {
    return {
      success: false,
      message: "Account not found. Please start account recovery again.",
    };
  }

  accounts[accountIndex] = {
    ...accounts[accountIndex],
    password: newPassword,
  };

  saveAccounts(accounts);

  const currentUser = getCurrentUser();

  if (currentUser?.email.toLowerCase() === normalizedEmail) {
    saveCurrentUser(toSafeUser(accounts[accountIndex]));
  }

  return { success: true };
}
