/**
 * Hackathon email stub. No SMTP — the trigger and payload are the point.
 */
export function sendEmail(payload: {
  to: string;
  subject: string;
  body: string;
}): string {
  const line = `[email-stub] to=${payload.to} subject=${payload.subject} body=${payload.body}`;
  console.log(line);
  return line;
}
