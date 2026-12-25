import { useQuery } from "@tanstack/react-query";
import {
  ChartNoAxesColumn,
  CreditCard,
  Dumbbell,
  GraduationCap,
  House,
  LogOut,
  type LucideIcon,
  MailOpen,
  MessageCircle,
  Settings,
  UserPlus,
  WalletCards,
} from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, ScrollRestoration } from "react-router";
import { toast } from "sonner";

import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Text,
  cn,
  focusRing,
  textVariants,
} from "@/design-system";

import { Brand } from "../components/Brand.tsx";
import { PageSkeleton } from "../components/bits.tsx";
import { identify } from "../lib/analytics.ts";
import { authClient } from "../lib/auth.ts";
import { leave } from "../lib/leave.ts";
import { dueQuery, profileQuery } from "../lib/queries.ts";
import { warmUpWhenIdle } from "../pages.ts";

const NAV: { to: string; label: string; icon: LucideIcon; phone: boolean }[] = [
  { to: "/app", label: "Today", icon: House, phone: true },
  { to: "/app/speak", label: "Speak", icon: MessageCircle, phone: true },
  { to: "/app/train", label: "Train", icon: Dumbbell, phone: true },
  { to: "/app/words", label: "Words", icon: WalletCards, phone: true },
  { to: "/app/exam", label: "Exam", icon: GraduationCap, phone: true },
  { to: "/app/letters", label: "Letters", icon: MailOpen, phone: true },
];

/** Everyone under /app is signed in and has said who they are. */
export function RequireLearner({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const profile = useQuery({ ...profileQuery, enabled: Boolean(session) });
  useEffect(() => {
    if (session) identify(session.user);
  }, [session]);

  if ((isPending && !session) || (session && profile.isPending)) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-8">
        <PageSkeleton />
      </div>
    );
  }
  if (!session) return <Navigate to="/sign-in" replace />;
  if (profile.data && !profile.data.onboarded) return <Navigate to="/welcome" replace />;
  return children;
}

/** The signed-in shell: a bar on top, and one within reach of the thumb on a phone. */
export function AppLayout() {
  return (
    <RequireLearner>
      <Shell />
    </RequireLearner>
  );
}

const isGuest = (user?: object) =>
  (user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous === true;

function Shell() {
  const { data: session } = authClient.useSession();
  const { data: due } = useQuery({ ...dueQuery, staleTime: 60_000 });
  const count = due?.due ?? 0;
  useEffect(() => warmUpWhenIdle(), []);
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <ScrollRestoration />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-separator material print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-8 px-4 md:px-8">
          <Brand to="/app" short={isGuest(session?.user)} />
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/app"}
                className={({ isActive, isPending }) =>
                  cn(
                    textVariants({ variant: "subhead" }),
                    "relative flex h-14 items-center px-3 font-medium transition-colors duration-(--duration-fast) hover:text-ink",
                    isActive
                      ? "text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-0.75 after:bg-ink"
                      : isPending
                        ? "text-ink"
                        : "text-ink-secondary",
                    focusRing,
                  )
                }
              >
                {item.label}
                {item.to === "/app/words" && count > 0 && <DueDot count={count} />}
              </NavLink>
            ))}
          </nav>
          <AccountMenu />
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="outline-none mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 pb-28 pt-6 md:px-8 md:pb-16 md:pt-10"
      >
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-separator pb-[env(safe-area-inset-bottom)] material md:hidden print:hidden"
      >
        {NAV.filter((item) => item.phone).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/app"}
            className={({ isActive, isPending }) =>
              cn(
                textVariants({ variant: "caption" }),
                "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 font-medium",
                isActive || isPending ? "text-accent" : "text-ink-secondary",
                focusRing,
              )
            }
          >
            <item.icon aria-hidden className="size-5.5" />
            {item.label}
            {item.to === "/app/words" && count > 0 && (
              <span className="absolute left-1/2 top-1 ml-2">
                <DueDot count={count} />
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function DueDot({ count }: { count: number }) {
  return (
    <span className="ml-1.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-die px-1 text-caption font-semibold tabular-nums text-accent-foreground">
      <span className="sr-only">, </span>
      {count > 99 ? "99+" : count}
      <span className="sr-only"> due</span>
    </span>
  );
}

function AccountMenu() {
  const { data: session } = authClient.useSession();
  if (!session) return null;
  const { user } = session;

  async function signOut() {
    const { error } = await authClient.signOut().catch(() => ({ error: true }));
    // Leaving anyway would look signed out, and the next person at this computer would be in
    if (error) toast.error("You're still signed in: that didn't work. Try again in a minute.");
    else leave();
  }

  if (isGuest(user)) {
    return (
      <div className="ml-auto flex items-center gap-1">
        <Button size="sm" variant="tinted" asChild>
          <Link to="/sign-in">
            <UserPlus />
            Keep my progress
          </Link>
        </Button>
        <Button size="sm" variant="plain" tone="neutral" icon asChild>
          <Link to="/app/settings" aria-label="Settings">
            <Settings />
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="plain" tone="neutral" icon aria-label="Account" className="ml-auto">
          <Avatar name={user.name || user.email} src={user.image ?? undefined} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex flex-col">
          {user.name && (
            <Text as="span" variant="headline">
              {user.name}
            </Text>
          )}
          <Text as="span" variant="caption">
            {user.email}
          </Text>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="md:hidden">
          <Link to="/app/letters">
            <MailOpen />
            Letters
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/progress">
            <ChartNoAxesColumn />
            Progress
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/settings">
            <Settings />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/billing">
            <CreditCard />
            Free or Plus
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
