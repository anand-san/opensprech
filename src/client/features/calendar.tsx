/** Into their own calendar: a file for Apple and Outlook, a filled-in form for Google. */
import { CalendarPlus } from "lucide-react";

import {
  Button,
  type ButtonProps,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/design-system";
import { type CalendarEvent, googleLink } from "@/shared/calendar.ts";

import { track } from "../lib/analytics.ts";

export function AddToCalendar({
  event,
  file,
  ...button
}: { event: CalendarEvent; file: string } & Pick<ButtonProps, "variant" | "tone" | "size">) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="tinted" {...button}>
          <CalendarPlus />
          Add to my calendar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem asChild>
          {/* In this tab, and not as a download: an iPhone asks right here which calendar it goes in */}
          <a href={file} onClick={() => track("added to calendar", { to: "file" })}>
            Apple or Outlook
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a
            href={googleLink(event)}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("added to calendar", { to: "google" })}
          >
            Google Calendar
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
