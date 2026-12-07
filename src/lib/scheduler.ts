import { getFounderById, insertOutreachRecord } from "@/lib/db";
import { sendMail, testCopy } from "@/lib/mailer";
import { ensureAppSchema } from "@/lib/sessions";
import { ScheduledEmail, ScheduleStatus } from "@/types/outreach";

/**
 * Scheduled emails. In this demo (safe mode) a scheduled email is delivered at its time
 * as a TEST COPY to the user's own inbox, never to the founder. Due items are processed
 * whenever the user's app checks in (GET /api/schedule) and by a Cloudflare Cron Trigger
 * on the edge worker (cloudflare/app-worker), so they also go out while the tab is closed.
 */

function rowToScheduled(r: Record<string, unknown>): ScheduledEmail {
  return {
    id: String(r.id),
    founderId: String(r.founder_id),
    founderName: String(r.founder_name),
    startupName: String(r.startup_name),
    toEmail: String(r.to_email),
    testRecipient: String(r.test_recipient),
    subject: String(r.subject),
    body: String(r.body),
    sendAt: String(r.send_at),
    status: String(r.status) as ScheduleStatus,
    note: String(r.note || ""),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function listScheduled(userId: string): Promise<ScheduledEmail[]> {
  const db = await ensureAppSchema();
  const rows = await db.all<Record<string, unknown>>(
    `SELECT * FROM scheduled_emails WHERE user_id = ? AND status != 'cancelled' ORDER BY send_at ASC LIMIT 500`,
    userId
  );
  return rows.map(rowToScheduled);
}

export async function createScheduled(
  userId: string,
  items: { founderId: string; subject: string; body: string; sendAt: string }[]
): Promise<ScheduledEmail[]> {
  const db = await ensureAppSchema();
  // Test copies only ever go to the account's own sign-in email, never an editable field.
  const account = await db.get<{ email: string }>(`SELECT email FROM users WHERE id = ?`, userId);
  const now = new Date().toISOString();
  for (const it of items) {
    const f = await getFounderById(it.founderId);
    if (!f) continue;
    // Replace any pending schedule for the same person.
    await db.run(
      `UPDATE scheduled_emails SET status = 'cancelled', updated_at = ? WHERE user_id = ? AND founder_id = ? AND status IN ('scheduled','due')`,
      now, userId, f.id
    );
    await db.run(
      `INSERT INTO scheduled_emails (id, user_id, founder_id, founder_name, startup_name, to_email, test_recipient,
        subject, body, send_at, status, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', '', ?, ?)`,
      crypto.randomUUID(), userId, f.id, f.name, f.startupName, f.safeDemoEmail,
      account?.email || "", it.subject, it.body, it.sendAt, now, now
    );
  }
  return listScheduled(userId);
}

export async function updateScheduled(
  userId: string,
  id: string,
  patch: { sendAt?: string; status?: "cancelled" | "scheduled" }
): Promise<boolean> {
  const db = await ensureAppSchema();
  const sets: string[] = ["updated_at = ?"];
  const params: unknown[] = [new Date().toISOString()];
  if (patch.sendAt) {
    sets.push("send_at = ?", "status = 'scheduled'");
    params.push(patch.sendAt);
  }
  if (patch.status) {
    sets.push("status = ?");
    params.push(patch.status);
  }
  const res = await db.run(
    `UPDATE scheduled_emails SET ${sets.join(", ")} WHERE id = ? AND user_id = ? AND status != 'sent-test'`,
    ...params, id, userId
  );
  return res.changes > 0;
}

/** Sends this user's due items (or marks them "due" if no mail service is configured). */
export async function processDue(userId: string): Promise<number> {
  const db = await ensureAppSchema();
  const now = new Date();
  const due = await db.all<Record<string, unknown>>(
    `SELECT * FROM scheduled_emails WHERE user_id = ? AND status = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 10`,
    userId, now.toISOString()
  );
  let sent = 0;
  for (const raw of due) {
    const s = rowToScheduled(raw);
    // Claim the row first so the cron and the app never both send it.
    const claimed = await db.run(
      `UPDATE scheduled_emails SET status = 'sending', updated_at = ? WHERE id = ? AND status = 'scheduled'`,
      now.toISOString(), s.id
    );
    if (!claimed.changes) continue;

    const to = s.testRecipient.trim();
    const result = to
      ? await sendMail({
          to,
          subject: `[Test] ${s.subject}`,
          text: testCopy(s.founderName, s.startupName, s.body, new Date(s.sendAt).toUTCString()),
        })
      : ({ delivered: false, reason: "no-mail-service" } as const);

    const status: ScheduleStatus = result.delivered ? "sent-test" : result.reason === "rejected" ? "failed" : "due";
    const note = result.delivered
      ? `Test copy sent to ${to}`
      : result.reason === "rejected"
        ? "Mail service refused the send"
        : "No mail service on the server. Open it in Gmail to send.";
    await db.run(`UPDATE scheduled_emails SET status = ?, note = ?, updated_at = ? WHERE id = ?`, status, note, now.toISOString(), s.id);

    if (result.delivered) {
      sent += 1;
      const f = await getFounderById(s.founderId);
      await insertOutreachRecord(
        {
          id: crypto.randomUUID(),
          founderId: s.founderId,
          founderName: s.founderName,
          founderRole: f?.role ?? "",
          startupName: s.startupName,
          domain: f?.domain ?? "",
          safeTargetEmail: s.toEmail,
          testRecipientEmail: to,
          subject: s.subject,
          body: s.body,
          matchScore: 0,
          reasons: [],
          status: "Test Sent",
          sentAt: now.toISOString(),
          updatedAt: now.toISOString(),
          deliveryMode: result.mode,
          notes: "Sent on schedule",
        },
        userId
      );
    }
  }
  return sent;
}
