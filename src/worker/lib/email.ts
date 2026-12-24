/**
 * Transactional email through Cloudflare Email Sending (the EMAIL binding).
 *
 * The sending domain has to be onboarded in Cloudflare first. On Workers Free
 * the binding only delivers to verified addresses; Workers Paid sends to
 * anyone (docs/setup.md). Until EMAIL_FROM is set, and always for example.com
 * addresses, messages are logged instead: that's how local development and
 * agents read sign-in codes.
 */
import { env } from "cloudflare:workers";

import { APP } from "@/shared/app.ts";

interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendEmail(message: Message) {
  const ours = message.to.toLowerCase().endsWith("@example.com");
  // Whoever asks for one gets none, and neither address nor code belongs in the logs
  if (env.APP_ENV === "production" && !env.EMAIL_FROM && !ours) {
    console.log("[email not sent: EMAIL_FROM is empty]");
    return;
  }
  // example.com is reserved: nobody receives mail there. Agents sign in as
  // agent@example.com and read the code from the logs (`npm run sign-in`),
  // which keeps working after EMAIL_FROM is set.
  const reason = !env.EMAIL_FROM ? "EMAIL_FROM is empty" : ours ? "example.com address" : undefined;
  if (reason) {
    console.log(
      `[email not sent: ${reason}] To ${message.to}: ${message.subject}\n${message.text}`,
    );
    return;
  }
  await env.EMAIL.send({ from: env.EMAIL_FROM, ...message });
}

export function signInCodeEmail(to: string, code: string): Message {
  const subject = `${code} is your ${APP.name} code`;
  const text = `Your sign-in code is ${code}. It expires in 5 minutes.\n\nIf you didn't ask for it, you can ignore this email.`;
  const html = `<p>Your sign-in code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It expires in 5 minutes. If you didn't ask for it, you can ignore this email.</p>`;
  return { to, subject, text, html };
}
