/** Only a credential rejection establishes that the entered password is wrong. */
export function passwordVerificationMessage(error: { code?: string; status?: number }) {
  if (error.code === "invalid_credentials") return "Your current password is incorrect.";
  if (error.code === "over_request_rate_limit" || error.status === 429)
    return "Too many attempts. Try again later.";
  return "Could not verify your current password. Try again.";
}
