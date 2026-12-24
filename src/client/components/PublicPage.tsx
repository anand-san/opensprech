import type { ReactNode } from "react";
import { Link } from "react-router";

import { Button, Text, cn } from "@/design-system";
import { HAS_OPERATOR, SOURCE_CODE } from "@/shared/app.ts";

import { authClient } from "../lib/auth.ts";
import { Brand } from "./Brand.tsx";

/** Header and footer around everything people see without an account. */
export function PublicPage({ children, className }: { children: ReactNode; className?: string }) {
  const { data: session } = authClient.useSession();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-8">
        <Brand />
        <nav className="flex items-center gap-1" aria-label="Main">
          <Button variant="plain" tone="neutral" asChild className="hidden sm:inline-flex">
            <Link to="/check">Level check</Link>
          </Button>
          <Button variant="plain" tone="neutral" asChild className="hidden sm:inline-flex">
            <a href="/#prices">Prices</a>
          </Button>
          <Button variant="tinted" tone="neutral" asChild>
            <Link to={session ? "/app" : "/sign-in"}>
              {session ? "Open OpenSprech" : "Sign in"}
            </Link>
          </Button>
        </nav>
      </header>
      <main className={cn("flex-1", className)}>{children}</main>
      <footer className="mt-16 border-t border-separator">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 md:px-8">
          <Text variant="caption" className="max-w-md">
            OpenSprech has no connection to the Goethe-Institut, telc or BAMF. The people you talk
            to are played by an AI.
          </Text>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
            {[
              { to: "/check", label: "Level check" },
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
          </nav>
        </div>
      </footer>
    </div>
  );
}
