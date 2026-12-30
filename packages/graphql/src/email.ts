/**
 * Outgoing email, through Resend's REST API with plain fetch: it is one POST,
 * which is not worth a dependency.
 *
 * Off until RESEND_API_KEY and EMAIL_FROM are both set, and everything that
 * needs email hides itself while it is off. See `.env.example`.
 */
export interface Email {
  to: string;
  subject: string;
  text: string;
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail({ to, subject, text }: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) throw new Error("Email is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(8_000),
  });
  // The status only: the body can quote the address back into the logs.
  if (!response.ok) throw new Error(`Resend responded ${response.status}`);
}
