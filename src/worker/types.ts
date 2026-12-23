import type { Session, User } from "./lib/auth.ts";

/** Hono's context types: `c.get("user")` is set on every /api request, null when signed out. */
export interface AppEnv {
  Bindings: Env;
  Variables: {
    user: User | null;
    session: Session | null;
  };
}

/** Context variables after `requireUser`. */
export interface AuthedEnv extends AppEnv {
  Variables: { user: User; session: Session };
}
