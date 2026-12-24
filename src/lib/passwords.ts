export const MIN_PASSWORD = 6;

// Server-side check for a new password: the same rules as the form (long
// enough, and typed the same twice). Returns the problem, or null.
export function newPasswordProblem(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password.`;
  if (password !== String(formData.get("password_confirm") ?? "")) return "The passwords don't match";
  return null;
}
