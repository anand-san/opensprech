import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { keepAwake } from "@/client/voice/awake.ts";

/** A phone: whether it allows it, whether somebody is looking, and which locks it has given. */
function phone() {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const locks: { released: boolean; release: () => Promise<void> }[] = [];
  const it = {
    allows: true,
    page,
    locks,
    held: () => locks.filter((lock) => !lock.released).length,
    look(visible: boolean) {
      page.visibilityState = visible ? "visible" : "hidden";
      // What the browser does by itself
      if (!visible) for (const lock of locks) lock.released = true;
      page.dispatchEvent(new Event("visibilitychange"));
    },
    tap: () => page.dispatchEvent(new Event("click")),
    request: vi.fn(async () => {
      if (!it.allows) throw new DOMException("Permission was denied", "NotAllowedError");
      const lock = {
        released: false,
        release: async () => {
          lock.released = true;
        },
      };
      locks.push(lock);
      return lock;
    }),
  };
  return it;
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("keeping the screen on", () => {
  let device: ReturnType<typeof phone>;
  beforeEach(() => {
    device = phone();
    vi.stubGlobal("document", device.page);
    vi.stubGlobal("navigator", { wakeLock: { request: device.request } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lasts until the conversation is over", async () => {
    const stop = keepAwake();
    // At once, because Safari only allows it right after a tap
    expect(device.request).toHaveBeenCalledTimes(1);
    await settled();
    device.tap();
    await settled();
    expect(device.request).toHaveBeenCalledTimes(1);
    expect(device.held()).toBe(1);
    stop();
    await settled();
    expect(device.held()).toBe(0);
    device.tap();
    device.look(true);
    await settled();
    expect(device.held()).toBe(0);
  });

  it("comes back after they've looked at something else", async () => {
    const stop = keepAwake();
    await settled();
    device.look(false);
    await settled();
    expect(device.held()).toBe(0);
    expect(device.request).toHaveBeenCalledTimes(1);
    device.look(true);
    await settled();
    expect(device.held()).toBe(1);
    stop();
  });

  it("asks again at the next tap when it was refused", async () => {
    device.allows = false;
    const stop = keepAwake();
    await settled();
    expect(device.held()).toBe(0);
    device.allows = true;
    device.tap();
    await settled();
    expect(device.held()).toBe(1);
    stop();
  });

  it("lets go of what arrives after the end", async () => {
    keepAwake()();
    await settled();
    expect(device.locks).toHaveLength(1);
    expect(device.held()).toBe(0);
  });

  it("does nothing in a browser that can't", async () => {
    vi.stubGlobal("navigator", {});
    const stop = keepAwake();
    await settled();
    device.tap();
    await settled();
    stop();
    expect(device.locks).toHaveLength(0);
  });
});
