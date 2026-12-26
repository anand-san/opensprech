import { expect, it } from "vite-plus/test";

import { sharesToHome } from "@/client/lib/home-screen.ts";

const iPhone = (os: string, rest: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;

it.each([
  ["Safari", iPhone("18_7", "Version/26.1 Mobile/15E148 Safari/604.1"), true],
  ["Chrome on an iPhone", iPhone("18_4", "CriOS/140.0.0.0 Mobile/15E148 Safari/604.1"), true],
  ["the screen goes dark there", iPhone("18_3", "Version/18.3 Mobile/15E148 Safari/604.1"), false],
  ["an old one", iPhone("17_6", "Version/17.6 Mobile/15E148 Safari/604.1"), false],
  ["inside another app", iPhone("18_7", "Mobile/15E148 Instagram 400.0.0.0"), false],
  [
    "a Mac",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
    false,
  ],
  [
    "Android, which has a dialog of its own",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
    false,
  ],
])("knows where the Share menu leads to the home screen: %s", (_, userAgent, shares) => {
  expect(sharesToHome(userAgent)).toBe(shares);
});
