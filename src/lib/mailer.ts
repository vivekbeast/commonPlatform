import { getRuntimeEnv, isWorkersRuntime } from "@/lib/cf-env";

export interface MailAttachment {
  filename: string;
  /** base64, no data: prefix */
  content: string;
}

export type MailResult =
  | { delivered: true; mode: "resend-api" | "custom-smtp" }
  | { delivered: false; reason: "no-mail-service" | "rejected"; detail?: string };

/**
 * Sends one plain-text email. Resend's HTTPS API works on Cloudflare Workers;
 * SMTP is a local-Node fallback. No service configured = nothing sent, and we say so.
 */
export async function sendMail(params: {
  to: string;
  subject: string;
  text: string;
  attachment?: MailAttachment;
}): Promise<MailResult> {
  const resendKey = await getRuntimeEnv("RESEND_API_KEY");
  if (resendKey) {
    const from = (await getRuntimeEnv("RESEND_FROM")) || "CommonGround <onboarding@resend.dev>";
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        ...(params.attachment
          ? { attachments: [{ filename: params.attachment.filename, content: params.attachment.content }] }
          : {}),
      }),
    });
    if (r.ok) return { delivered: true, mode: "resend-api" };
    const detail = (await r.text().catch(() => "")).slice(0, 200);
    console.error("Resend rejected:", r.status, detail);
    return { delivered: false, reason: "rejected", detail };
  }

  if (!isWorkersRuntime()) {
    const host = await getRuntimeEnv("SMTP_HOST");
    const user = await getRuntimeEnv("SMTP_USER");
    const pass = await getRuntimeEnv("SMTP_PASS");
    if (host && user && pass) {
      const pkgName = "nodemailer";
      const nm = (await import(/* @vite-ignore */ /* webpackIgnore: true */ pkgName)) as {
        default: typeof import("nodemailer");
      };
      const port = Number((await getRuntimeEnv("SMTP_PORT")) || 587);
      await nm.default
        .createTransport({ host, port, secure: port === 465, auth: { user, pass } })
        .sendMail({
          from: (await getRuntimeEnv("SMTP_FROM")) || user,
          to: params.to,
          subject: params.subject,
          text: params.text,
          attachments: params.attachment
            ? [{ filename: params.attachment.filename, content: params.attachment.content, encoding: "base64" }]
            : undefined,
        });
      return { delivered: true, mode: "custom-smtp" };
    }
  }

  return { delivered: false, reason: "no-mail-service" };
}

/** Safe-mode copy: what the founder would get, delivered only to the user. */
export function testCopy(founderName: string, startupName: string, body: string, scheduledFor?: string) {
  const when = scheduledFor ? ` (scheduled for ${scheduledFor})` : "";
  return `Test copy${when}. In a real send this would go to ${founderName} at ${startupName}.\n\n---\n\n${body}`;
}
