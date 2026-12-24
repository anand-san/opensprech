import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { Button } from "@/design-system";

/** Only this text, into the app they need it in. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="tinted"
      className="self-start print:hidden"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          // No access to the clipboard: the text is on the page
          () => {},
        )
      }
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : label}
    </Button>
  );
}
