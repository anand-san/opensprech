import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";

import { ConsentBanner } from "../components/ConsentBanner.tsx";
import { startAnalytics } from "../lib/analytics.ts";
import { configQuery } from "../lib/queries.ts";
import { titleOf } from "../lib/title.ts";

const FRONT = document.title;

/** Loads the deployment's config once and starts analytics from it. */
export function Root() {
  const { data: config } = useQuery(configQuery);
  const [analyticsOn, setAnalyticsOn] = useState(false);

  useEffect(() => {
    if (config) void startAnalytics(config).then(setAnalyticsOn);
  }, [config]);

  const { pathname } = useLocation();
  useEffect(() => {
    document.title = titleOf(pathname, FRONT);
  }, [pathname]);

  return (
    <>
      <Outlet />
      {analyticsOn && <ConsentBanner />}
    </>
  );
}
