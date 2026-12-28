import nodemailer from "nodemailer";
import { createAdminClient } from "@/lib/supabase/admin";

// Emails from the app (new requests, delivered critiques, deadlines, badge
// reminders). Sent over SMTP: locally to Supabase's test inbox (Mailpit,
// http://127.0.0.1:54324, which listens for SMTP on 54325); when hosted, set
// SMTP_HOST and friends to the same SMTP server Supabase Auth uses.
// Looking up people's email addresses needs SUPABASE_SECRET_KEY. Without it,
// or if sending fails, nothing is sent and nothing breaks.

const host = process.env.SMTP_HOST || (process.env.NODE_ENV === "production" ? "" : "127.0.0.1");
const port = Number(process.env.SMTP_PORT || (process.env.SMTP_HOST ? 587 : 54325));
const from = process.env.EMAIL_FROM || "VirtuosoConnect <no-reply@virtuosoconnect.local>";
export const SITE_URL = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function mailer() {
  if (!host) return null;
  transport ??= nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
  });
  return transport;
}

export type Email = { subject: string; ko: string; en: string };

// People choose their language with a cookie we can't read here, so every
// email has Korean first, then English.
export async function emailUser(userId: string, email: Email) {
  const admin = createAdminClient();
  const send = mailer();
  if (!admin || !send) return false;
  try {
    const { data } = await admin.auth.admin.getUserById(userId);
    const to = data.user?.email;
    if (!to) return false;
    await send.sendMail({ from, to, subject: email.subject, text: `${email.ko}\n\n---\n\n${email.en}\n` });
    return true;
  } catch (e) {
    console.error("Email not sent:", (e as Error).message);
    return false;
  }
}

// For an address that may not have an account yet (a parent invitation).
export async function emailAddress(to: string, email: Email) {
  const send = mailer();
  if (!send) return false;
  try {
    await send.sendMail({ from, to, subject: email.subject, text: `${email.ko}\n\n---\n\n${email.en}\n` });
    return true;
  } catch (e) {
    console.error("Email not sent:", (e as Error).message);
    return false;
  }
}
