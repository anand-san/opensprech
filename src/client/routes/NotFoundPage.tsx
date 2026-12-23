import { Link } from "react-router";

import { Button, Text } from "@/design-system";

import { Portrait } from "../art/Portrait.tsx";

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas px-4 text-center">
      <Portrait
        person={{ seed: 110, gender: "female", age: 63, mood: "genervt" }}
        className="size-48 rounded-card"
      />
      <div className="flex flex-col gap-1">
        <Text variant="title-1" lang="de">
          Da sind Sie hier falsch.
        </Text>
        <Text tone="secondary">There's nothing at this address. Try the counter next door.</Text>
      </div>
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </main>
  );
}
