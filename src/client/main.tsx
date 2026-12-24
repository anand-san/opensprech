import "./index.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { toast } from "sonner";

import { Toaster, TooltipProvider, useMediaQuery } from "@/design-system";

import { takeParting } from "./lib/leave.ts";
import { queryClient } from "./lib/queries.ts";
import { router } from "./router.tsx";

// Keep notifications clear of bottom-sheet actions on narrow screens.
function Notifications() {
  const narrow = useMediaQuery("(max-width: 767px)");
  useEffect(() => {
    const parting = takeParting();
    if (parting) toast(parting);
  }, []);
  return <Toaster position={narrow ? "top-center" : "bottom-right"} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <RouterProvider router={router} />
          <Notifications />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
