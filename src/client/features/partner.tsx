/** Your partner is the same person every time, so it should be the right one. Only this device knows. */
import { Tabs, TabsList, TabsTrigger } from "@/design-system";

import { settings, useSettings } from "../lib/settings.ts";

export function PartnerChoice({ className }: { className?: string }) {
  const { partner } = useSettings();
  return (
    <Tabs
      value={partner ?? ""}
      onValueChange={(chosen) => settings.set({ partner: chosen as "female" | "male" })}
    >
      <TabsList aria-label="Your partner" className={className}>
        <TabsTrigger value="female">A woman</TabsTrigger>
        <TabsTrigger value="male">A man</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
