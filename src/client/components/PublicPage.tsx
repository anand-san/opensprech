import type { ReactNode } from "react";
import { Link } from "react-router";

import { Button, Text, cn } from "@/design-system";
import { APP, HAS_OPERATOR, SOURCE_CODE } from "@/shared/app.ts";
import { ARTICLES_PATH } from "@/shared/content/article-links.ts";
import { GUIDE_LINKS, guidePath } from "@/shared/content/guide-links.ts";

import { authClient } from "../lib/auth.ts";
import { Brand } from "./Brand.tsx";

/** Header and footer around everything people see without an account. */
export function PublicPage({ children, className }: { children: ReactNode; className?: string }) {
  const { data: session } = authClient.useSession();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-8 print:hidden">
        <Brand />
        <nav className="flex items-center gap-1" aria-label="Main">
          <Button variant="plain" tone="neutral" asChild className="hidden sm:inline-flex">
            <Link to="/check">Level check</Link>
          </Button>
          <Button variant="plain" tone="neutral" asChild className="hidden sm:inline-flex">
            <a href="/#prices">Prices</a>
          </Button>
          <Button variant="tinted" tone="neutral" asChild>
            <Link to={session ? "/app" : "/sign-in"}>{session ? "Open app" : "Sign in"}</Link>
          </Button>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={cn("flex-1 outline-none", className)}>
        {children}
      </main>
      <footer className="mt-16 border-t border-separator print:hidden">
        <nav
          aria-label="What to say"
          className="mx-auto flex w-full max-w-6xl flex-wrap items-baseline gap-x-5 gap-y-2 px-4 pt-8 md:px-8"
        >
          <Text variant="subhead" className="font-medium">
            What to say
          </Text>
          {GUIDE_LINKS.map(({ slug, label }) => (
            <Button key={slug} variant="link" tone="neutral" className="text-subhead" asChild>
              <Link to={guidePath(slug)}>{label}</Link>
            </Button>
          ))}
        </nav>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 md:px-8">
          <Text variant="caption" className="max-w-md">
            OpenSprech has no connection to the Goethe-Institut, telc or BAMF. The people you talk
            to are played by an AI.
          </Text>
          <nav aria-label="About" className="flex flex-wrap gap-x-5 gap-y-2">
            {[
              { to: "/check", label: "Level check" },
              { to: ARTICLES_PATH, label: "Articles" },
              { to: "/privacy", label: "Privacy" },
              ...(HAS_OPERATOR ? [{ to: "/imprint", label: "Imprint" }] : []),
            ].map((link) => (
              <Button key={link.to} variant="link" tone="neutral" className="text-subhead" asChild>
                <Link to={link.to}>{link.label}</Link>
              </Button>
            ))}
            <Button variant="link" tone="neutral" className="text-subhead" asChild>
              <a href={SOURCE_CODE}>Source code</a>
            </Button>
            <Button variant="link" tone="neutral" className="text-subhead" asChild>
              <a href="/licenses.txt">Licences</a>
            </Button>
            {APP.supportEmail && (
              <Button variant="link" tone="neutral" className="text-subhead" asChild>
                <a href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>
              </Button>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
