import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet } from "react-router";

import { ConsentBanner } from "../components/ConsentBanner.tsx";
import { startAnalytics } from "../lib/analytics.ts";
import { configQuery } from "../lib/queries.ts";

/** Loads the deployment's config once and starts analytics from it. */
export function Root() {
  const { data: config } = useQuery(configQuery);
  const [analyticsOn, setAnalyticsOn] = useState(false);

  useEffect(() => {
    if (config) void startAnalytics(config).then(setAnalyticsOn);
  }, [config]);

  return (
    <>
      <Outlet />
      {analyticsOn && <ConsentBanner />}
    </>
  );
}
