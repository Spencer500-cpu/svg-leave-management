import "server-only";
import nodemailer from "nodemailer";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";

export async function queueEmails(
  client: PoolClient,
  recipients: string[],
  subject: string,
  body: string,
) {
  for (const recipient of [...new Set(recipients.filter(Boolean))]) {
    await client.query(
      "INSERT INTO email_outbox (recipient, subject, body) VALUES ($1, $2, $3)",
      [recipient, subject, body],
    );
  }
}

export async function deliverPendingEmails(limit = 10) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) return { sent: 0, pending: true };

  const transport = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD || "",
    } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const { rows } = await query<{ id: string; recipient: string; subject: string; body: string }>(
    `UPDATE email_outbox SET attempts = attempts + 1
      WHERE id IN (SELECT id FROM email_outbox WHERE sent_at IS NULL ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING id, recipient, subject, body`,
    [limit],
  );

  let sent = 0;
  for (const mail of rows) {
    try {
      await transport.sendMail({ from, to: mail.recipient, subject: mail.subject, text: mail.body });
      await query("UPDATE email_outbox SET sent_at = now(), last_error = NULL WHERE id = $1", [mail.id]);
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 1000) : "Email delivery failed";
      await query("UPDATE email_outbox SET last_error = $2 WHERE id = $1", [mail.id, message]);
    }
  }
  await transport.close();
  return { sent, pending: rows.length > sent };
}
