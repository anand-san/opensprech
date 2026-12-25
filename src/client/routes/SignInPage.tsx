import { useQuery } from "@tanstack/react-query";
import { CircleAlert, LockKeyhole, Mail } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Separator,
  Skeleton,
  Text,
} from "@/design-system";
import { APP } from "@/shared/app.ts";

import { LoadError } from "../components/bits.tsx";
import { Brand } from "../components/Brand.tsx";
import { track } from "../lib/analytics.ts";
import { afterSignIn } from "../lib/answers.ts";
import { authClient } from "../lib/auth.ts";
import { messageOf } from "../lib/api.ts";
import { leaveAsGuest } from "../lib/leave.ts";
import { configQuery, queryClient, todayQuery } from "../lib/queries.ts";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Two steps: an email address, then the 6-digit code sent to it. Or Google.
 * Shows only the methods /api/config says are on.
 */
export function SignInPage() {
  const navigate = useNavigate();
  const { data: config, error, refetch } = useQuery(configQuery);
  const { data: session } = authClient.useSession();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const emailOn = config?.auth.emailOtp ?? false;
  const googleOn = config?.auth.google ?? false;

  // A guest is signed in too, but came here to get an account of their own
  const guest =
    (session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous === true;

  const { data: today } = useQuery({ ...todayQuery, enabled: guest });

  // Whichever hears of it first. Clearing again would take the data from under the next page
  const arrived = useRef(false);
  const arrive = useCallback(() => {
    if (arrived.current) return;
    arrived.current = true;
    queryClient.clear();
    void navigate(afterSignIn(), { replace: true });
  }, [navigate]);
  useEffect(() => {
    if (session && !guest) arrive();
  }, [session, guest, arrive]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  // A code can take a moment. Asking twice at once would only make the first one useless
  const [mayResend, setMayResend] = useState(false);
  const [sent, setSent] = useState(0);
  useEffect(() => {
    if (!sent) return;
    setMayResend(false);
    const timer = setTimeout(() => setMayResend(true), 30_000);
    return () => clearTimeout(timer);
  }, [sent]);

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const address = email.trim();
    if (!emailPattern.test(address)) {
      setFieldError("Enter an email address, like ada@example.com");
      inputRef.current?.focus();
      return;
    }
    setLoading(true);
    setFormError(undefined);
    const { error } = await authClient.emailOtp.sendVerificationOtp({
      email: address,
      type: "sign-in",
    });
    setLoading(false);
    if (error) {
      setFormError(error.message ?? "We couldn't send a code. Try again in a minute.");
      return;
    }
    setEmail(address);
    setSent((n) => n + 1);
    setStep("code");
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setFieldError("Enter the 6 digits from the email");
      inputRef.current?.focus();
      return;
    }
    setLoading(true);
    setFormError(undefined);
    const { error } = await authClient.signIn.emailOtp({ email, otp: code });
    setLoading(false);
    if (error) {
      setFieldError(
        error.status === 429
          ? "Too many tries. Wait a minute, then ask for a new code."
          : "That code isn't right, or it has expired.",
      );
      return;
    }
    track("signed in", { method: "email", guest });
    arrive();
  }

  async function signInWithGoogle() {
    setFormError(undefined);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: afterSignIn(),
    });
    if (error) setFormError(error.message ?? "Google sign-in didn't start. Try again.");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto w-full max-w-5xl px-4 py-3 md:px-8">
        <Brand />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col items-center gap-1 text-center">
            <Text variant="title-1">
              {step === "email"
                ? guest
                  ? "Keep what you've done"
                  : `Sign in to ${APP.name}`
                : "Check your email"}
            </Text>
            {(emailOn || googleOn) && (
              <Text tone="secondary">
                {step === "email"
                  ? guest
                    ? today?.learningPlan
                      ? "Your learning plan, your conversation, its corrections and your cards move into your account."
                      : "Your conversation, its corrections and your cards move into your account."
                    : "New here? The same steps create your account."
                  : `We sent a 6-digit code to ${email}.`}
              </Text>
            )}
          </div>

          {formError && (
            <Alert tone="danger">
              <CircleAlert />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <Card>
            {error && <LoadError error={error} retry={() => void refetch()} />}
            {!error && !config && <Skeleton className="h-32" />}
            {config && !emailOn && !googleOn && (
              <EmptyState
                icon={<LockKeyhole />}
                title="Sign-in isn't open yet"
                description="Check back soon."
              />
            )}

            {emailOn && step === "email" && (
              <form noValidate onSubmit={sendCode} className="flex flex-col gap-4">
                <Field label="Email" id="sign-in-email" error={fieldError}>
                  <Input
                    ref={inputRef}
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setFieldError(undefined);
                    }}
                  />
                </Field>
                <Button type="submit" loading={loading} className="w-full">
                  <Mail />
                  Email me a code
                </Button>
              </form>
            )}
            {emailOn && step === "code" && (
              <form noValidate onSubmit={verifyCode} className="flex flex-col gap-4">
                <Field label="Code" id="sign-in-code" error={fieldError}>
                  <Input
                    ref={inputRef}
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value.replace(/\D/g, ""));
                      setFieldError(undefined);
                    }}
                  />
                </Field>
                <Button type="submit" loading={loading} className="w-full">
                  Sign in
                </Button>
                {mayResend ? (
                  <Text variant="subhead" tone="secondary" className="text-center" role="status">
                    Nothing there? Look in spam, or{" "}
                    <Button variant="link" disabled={loading} onClick={() => void sendCode()}>
                      send it again
                    </Button>
                    .
                  </Text>
                ) : (
                  sent > 1 && (
                    <Text variant="subhead" tone="secondary" className="text-center" role="status">
                      A new code is on its way.
                    </Text>
                  )
                )}
                <Button
                  variant="plain"
                  tone="neutral"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setFieldError(undefined);
                  }}
                >
                  Use a different email
                </Button>
              </form>
            )}

            {googleOn && step === "email" && (
              <>
                {emailOn && (
                  <div className="flex items-center gap-3">
                    <Separator className="flex-1" />
                    <Text as="span" variant="caption">
                      or
                    </Text>
                    <Separator className="flex-1" />
                  </div>
                )}
                <Button
                  variant="tinted"
                  tone="neutral"
                  className="w-full"
                  onClick={signInWithGoogle}
                >
                  Continue with Google
                </Button>
              </>
            )}
          </Card>

          {guest && (
            <Text variant="caption" className="text-center">
              Was that somebody else on this device?{" "}
              <Button
                variant="link"
                tone="neutral"
                onClick={() =>
                  void leaveAsGuest().catch((error: unknown) => setFormError(messageOf(error)))
                }
              >
                Delete it and start fresh
              </Button>
            </Text>
          )}
          <Text variant="caption" className="text-center">
            OpenSprech is made for adults.
          </Text>
          <Text variant="caption" className="text-center">
            <Button variant="link" tone="neutral" className="text-ink-secondary" asChild>
              <Link to="/">Back to the home page</Link>
            </Button>
          </Text>
        </div>
      </main>
    </div>
  );
}
