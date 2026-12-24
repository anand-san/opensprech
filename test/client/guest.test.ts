import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/client/lib/auth.ts", () => ({ authClient: { getSession } }));

import { sessionNow } from "@/client/features/guest.ts";

type Known = Parameters<typeof sessionNow>[0];
const somebody = { user: { id: "u1" } } as NonNullable<Known["data"]>;
const offline = { status: 503 } as NonNullable<Known["error"]>;

describe("who's here", () => {
  beforeEach(() => getSession.mockReset());

  it("believes the page when it knows", async () => {
    expect(await sessionNow({ data: somebody, error: null, isPending: false })).toBe(somebody);
    expect(await sessionNow({ data: null, error: null, isPending: false })).toBeNull();
    expect(getSession).not.toHaveBeenCalled();
  });

  it("asks when the page doesn't know yet, or couldn't find out", async () => {
    getSession.mockResolvedValue({ data: somebody, error: null });
    expect(await sessionNow({ data: null, error: null, isPending: true })).toBe(somebody);
    expect(await sessionNow({ data: null, error: offline, isPending: false })).toBe(somebody);
  });

  it("never takes an error for nobody: a guest account would sign them out", async () => {
    getSession.mockResolvedValue({ data: null, error: offline });
    await expect(sessionNow({ data: null, error: null, isPending: true })).rejects.toThrow(
      "Try again",
    );
  });
});
