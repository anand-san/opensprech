import { Check, Copy, Printer, Share } from "lucide-react";
import { useState } from "react";

import { Button, useMediaQuery } from "@/design-system";

/** Into a message to oneself on a phone, to the clipboard elsewhere. */
export function TakeAlong({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const share = useMediaQuery("(pointer: coarse)") && "share" in navigator;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button
        variant="tinted"
        onClick={async () => {
          try {
            if (share) return await navigator.share({ text });
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            // Closed the share menu, or no access to the clipboard: the text is on the page
          }
        }}
      >
        {share ? <Share /> : copied ? <Check /> : <Copy />}
        {share ? "Send it to yourself" : copied ? "Copied" : "Copy it all"}
      </Button>
      <Button
        variant="plain"
        tone="neutral"
        className="pointer-coarse:hidden"
        onClick={() => print()}
      >
        <Printer />
        Print
      </Button>
    </div>
  );
}
