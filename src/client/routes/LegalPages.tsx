import type { ReactNode } from "react";

import { Button, Text } from "@/design-system";
import { APP, HAS_OPERATOR, OPERATOR } from "@/shared/app.ts";

import { PublicPage } from "../components/PublicPage.tsx";
import { NotFoundPage } from "./NotFoundPage.tsx";

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PublicPage className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 md:py-16">
      <Text variant="title-1">{title}</Text>
      {children}
    </PublicPage>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Text variant="title-2">{title}</Text>
      {children}
    </section>
  );
}

function Operator() {
  return (
    <address className="flex flex-col text-body not-italic">
      <span>{OPERATOR.name}</span>
      <span>{OPERATOR.street}</span>
      <span>{OPERATOR.city}</span>
      <span>{OPERATOR.country}</span>
      <Button variant="link" className="mt-2 self-start" asChild>
        <a href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>
      </Button>
      {OPERATOR.vatId && <span className="mt-2">VAT ID: {OPERATOR.vatId}</span>}
    </address>
  );
}

export function ImprintPage() {
  if (!HAS_OPERATOR) return <NotFoundPage />;
  return (
    <Page title="Imprint">
      <Part title="Angaben gemäß § 5 DDG">
        <Operator />
      </Part>
      <Part title="Independence">
        <Text>
          OpenSprech is an independent product. Goethe-Zertifikat and telc are names of their
          owners, used here only to say which exam a task prepares for. All tasks are our own.
        </Text>
      </Part>
    </Page>
  );
}

/** What is stored, where, and for how long. Keep it true: change it when the code changes. */
export function PrivacyPage() {
  return (
    <Page title="Privacy">
      <Text>
        The short version: we don't sell your data, advertise with it or train AI with it. We don't
        keep recordings of your voice. You can take everything with you or delete it, any time, in
        the settings.
      </Text>
      {HAS_OPERATOR && (
        <Part title="Who is responsible">
          <Operator />
        </Part>
      )}
      <Part title="What OpenSprech stores">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>Your email address, and your name if you sign in with Google.</li>
          <li>We keep your IP address and browser with your sign-in session.</li>
          <li>
            What you tell it about your German: level, goal, language, exam and its date, what's
            coming up for you, how speaking feels, and the learning plan made from that.
          </li>
          <li>
            The text of your conversations, their reviews, your cards, exam tasks and drill results.
          </li>
          <li>When the real conversations you rehearse for are, and how they went.</li>
          <li>What you write to us, and whether a review helped you.</li>
          <li>Which plan you have. Card details stay with the payment provider.</li>
        </ul>
        <Text>
          It stays until you delete it, one by one or with your account. We need it to provide the
          service (Art. 6 (1) (b) GDPR).
        </Text>
        <Text>
          So that nobody can use up what's there for everybody, we count calls and sign-ins for
          about a day under a scrambled form of your IP or email address, also after you delete your
          account. Nobody can read the address from it.
        </Text>
      </Part>
      <Part title="How AI is involved">
        <Text>
          The people you talk to, the reviews, the scores and the explanations are made by AI. It
          can be wrong, and it doesn't decide anything about you.
        </Text>
        <Text>
          For that, what you say and write is processed by our AI providers, some of them outside
          the EU. We don't give them your email address. Recordings are dropped once they've been
          turned into text.
        </Text>
        <Text>
          Live calls run over an outside call service. Your browser connects to it directly, already
          while you read the task, so the call starts faster. The service sees your IP address.
        </Text>
      </Part>
      <Part title="Who else is involved">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>Cloudflare: hosting, database and email.</li>
          <li>Polar: payments and invoices, if you buy a plan.</li>
          <li>
            Google: if you sign in with Google.
            {APP.supportEmail &&
              " Emails to our support address also arrive in a mailbox there. Tell us if we should delete yours."}
          </li>
          <li>
            PostHog, in the EU: counts visits, errors and what is used, such as conversations
            started, without cookies. Cookies are only set if you agree in the banner; then it also
            knows your account's ID. It never gets what you say or write.
          </li>
        </ul>
      </Part>
      <Part title="Who it's for">
        <Text>OpenSprech is made for adults.</Text>
      </Part>
      <Part title="Guests">
        <Text>
          If you try OpenSprech without an account, a guest account keeps your conversation and your
          learning plan. They move into your account when you create one. If you don't, they're
          deleted after 30 days.
        </Text>
      </Part>
      <Part title="Your rights">
        <Text>
          You can see, correct, export and delete your data, object to its use, and complain to a
          data protection authority. Export and deletion are in the settings, and so is a way to
          write to us.
          {APP.supportEmail && (
            <>
              {" "}
              You can also send an email to{" "}
              <Button variant="link" asChild>
                <a href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>
              </Button>
              .
            </>
          )}
        </Text>
      </Part>
    </Page>
  );
}
