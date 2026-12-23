/**
 * Better Auth's browser client: session, sign-in by emailed code or Google,
 * sign-out, and Polar checkout and customer portal.
 *
 *   authClient.useSession()
 *   authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" })
 *   authClient.signIn.emailOtp({ email, otp })
 *   authClient.signIn.social({ provider: "google", callbackURL: "/app" })
 *   authClient.checkout({ slug: "plus" })        → redirects to Polar
 *   authClient.customer.portal()                → redirects to Polar
 */
import { polarClient } from "@polar-sh/better-auth/client";
import { anonymousClient, emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [emailOTPClient(), anonymousClient(), polarClient()],
});

export type SessionUser = NonNullable<ReturnType<typeof authClient.useSession>["data"]>["user"];
