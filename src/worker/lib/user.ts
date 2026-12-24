import type { User } from "./auth.ts";

/** Someone trying OpenSprech without an account (Better Auth's anonymous plugin). */
export function isGuest(user: User): boolean {
  return (user as User & { isAnonymous?: boolean | null }).isAnonymous === true;
}

export const asLearner = (user: User) => ({ id: user.id, guest: isGuest(user) });
