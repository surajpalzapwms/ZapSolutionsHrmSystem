// utils/mailer.js
//
// Sends e-mail through SMTP (nodemailer). Set these in the backend .env:
//   EMAIL_HOST   (default smtp.gmail.com)
//   EMAIL_PORT   (default 587; use 465 for SSL)
//   EMAIL_USER   the sending mailbox, e.g. zapsolutionz@gmail.com
//   EMAIL_PASS   its password — for Gmail an "App password"
//                (Google Account → Security → 2-Step Verification → App passwords)
//   EMAIL_FROM   optional "Name <address>"; defaults to EMAIL_USER
//
// Without EMAIL_USER / EMAIL_PASS nothing can be sent: in development the
// message is printed in the server console instead, in production the caller
// gets { sent: false } and tells the user e-mail is not set up.
import nodemailer from "nodemailer";
import { env } from "../config.js";

let transporter = null;

export const mailConfigured = () => Boolean(env.email.user && env.email.pass);

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.email.host,
      port: env.email.port,
      secure: env.email.port === 465,
      auth: { user: env.email.user, pass: env.email.pass },
    });
  }
  return transporter;
};

/** @returns {Promise<{sent: boolean, reason?: string}>} */
export const sendMail = async ({ to, subject, text, html }) => {
  if (!mailConfigured()) {
    if (env.nodeEnv !== "production") {
      console.log(`\n[mail not configured — printed instead]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
      return { sent: true, reason: "console" };
    }
    return { sent: false, reason: "not_configured" };
  }
  try {
    await getTransporter().sendMail({
      from: process.env.EMAIL_FROM || env.email.user,
      to,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Could not send e-mail:", err.message);
    return { sent: false, reason: "send_failed" };
  }
};
