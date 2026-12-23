import { Volume2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps, cn } from "@/design-system";

import { sayGerman } from "../voice/speaker.ts";

/** Says something in German. */
export function SayButton({
  text,
  rate,
  label = "Listen",
  className,
  ...props
}: { text: string; rate?: number; label?: string } & Omit<ButtonProps, "children">) {
  const [playing, setPlaying] = useState(false);
  return (
    <Button
      variant="plain"
      tone="neutral"
      size="sm"
      icon
      aria-label={`${label}: ${text}`}
      className={cn("text-ink-secondary", playing && "text-accent", className)}
      onClick={async (event) => {
        event.stopPropagation();
        setPlaying(true);
        const spoke = await sayGerman(text, rate);
        setPlaying(false);
        if (!spoke) {
          toast("This device has no German voice", {
            description: "You can add one in its settings, under text to speech.",
          });
        }
      }}
      {...props}
    >
      <Volume2 />
    </Button>
  );
}
