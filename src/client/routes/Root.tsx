import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";

import { ConsentBanner } from "../components/ConsentBanner.tsx";
import { startAnalytics } from "../lib/analytics.ts";
import { configQuery } from "../lib/queries.ts";
import { titleOf } from "../lib/title.ts";

/** Loads the deployment's config once and starts analytics from it. */
export function Root() {
  const { data: config } = useQuery(configQuery);
  const [analyticsOn, setAnalyticsOn] = useState(false);

  useEffect(() => {
    if (config) void startAnalytics(config).then(setAnalyticsOn);
  }, [config]);

  const { pathname } = useLocation();
  const before = useRef(pathname);
  useEffect(() => {
    document.title = titleOf(pathname);
    if (before.current === pathname) return;
    before.current = pathname;
    // Somebody listening to the page hears the new one, not silence. A field that wants focus keeps it
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) {
        if (!document.activeElement.closest("nav, a")) return;
      }
      const main = document.querySelector("main");
      if (!main) return;
      main.tabIndex = -1;
      main.style.outline = "none";
      main.focus({ preventScroll: true });
    });
  }, [pathname]);

  return (
    <>
      <Outlet />
      {analyticsOn && <ConsentBanner />}
    </>
  );
}
