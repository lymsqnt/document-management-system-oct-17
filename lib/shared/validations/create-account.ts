import {
  EMAIL_PATTERN,
  FULL_NAME_PATTERN,
  USERNAME_PATTERN,
} from "@/lib/shared/validations/patterns";
import { REGISTRATION_OFFICES } from "@/lib/shared/constants/account";
import { validateStrongPassword } from "@/lib/shared/validations/password";

export type CreateAccountData = {
  accountType: "student" | "staff";
  fullName: string;
  username: string;
  email: string;
  department: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
};

export type CreateAccountErrors = Partial<
  Record<keyof CreateAccountData, string>
>;

/* Helpers for the duplicate full-name check                           */


/** Trim, collapse repeated spaces, ignore letter case. */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}


function isFullNameTaken(
  fullName: string,
  existingAccounts: { fullName?: string }[]
): boolean {
  const entered = normalizeName(fullName);

  return existingAccounts.some(
    (account) => normalizeName(account.fullName ?? "") === entered
  );
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export function validateCreateAccount(
  data: CreateAccountData,
  existingAccounts: { fullName?: string }[]
): CreateAccountErrors {
  const errors: CreateAccountErrors = {};

  if (data.accountType !== "student" && data.accountType !== "staff") {
    errors.accountType = "Choose an account type.";
  }

  /* Full Name */

  if (!data.fullName.trim()) {
    errors.fullName = "Full name is required.";
  } else if (!FULL_NAME_PATTERN.test(data.fullName.trim())) {
    errors.fullName =
      "Full name must contain letters only (no numbers or symbols).";
  } else if (data.accountType === "staff" && isFullNameTaken(data.fullName, existingAccounts)) {
    errors.fullName = "This full name is already registered.";
  }

  /* Username */

  const username = data.username.trim();

  if (!username) {
    errors.username = "Username is required.";
  } else if (username.length < 3) {
    errors.username = "Username must be at least 3 characters.";
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username =
      "Username must contain letters and special characters (e.g. @, _, ., -).";
  }

  /* Email */

  const email = data.email.trim();

  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Please enter a valid email address.";
  }

  /* Department */

  if (data.accountType === "staff") {
    if (!data.department) {
      errors.department = "Please select a department.";
    } else if (!(REGISTRATION_OFFICES as readonly string[]).includes(data.department)) {
      errors.department = "Please select an available office.";
    }
  }

  /* Password */

  if (!data.password) {
    errors.password = "Password is required.";
  } else {
    const passwordError = validateStrongPassword(data.password);
    if (passwordError) errors.password = passwordError;
  }

  /* Confirm Password */

  if (!data.confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (data.password !== data.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  /* Terms */

  if (!data.acceptedTerms) {
    errors.acceptedTerms =
      "Please agree to the Terms and Conditions and Data Privacy Policy.";
  }

  return errors;
}
