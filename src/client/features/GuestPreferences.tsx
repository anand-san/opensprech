import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@/design-system";
import type { Level, Talk } from "@/shared/api.ts";
import { LEVELS } from "@/shared/content/level-check.ts";
import { LANGUAGES, LANGUAGE_CODES, type LanguageCode } from "@/shared/languages.ts";

import { api, messageOf } from "../lib/api.ts";
import { practised, profileQuery, queryClient } from "../lib/queries.ts";

/** Nobody asked a guest anything, so what we assume is there to be changed. */
export function GuestPreferences({ talk }: { talk: Talk }) {
  const { data: profile } = useQuery(profileQuery);
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<Level>();
  const [language, setLanguage] = useState<LanguageCode>();
  const save = useMutation({
    mutationFn: () => api.saveProfile({ level, language }),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileQuery.queryKey, saved);
      practised();
      setOpen(false);
    },
  });
  if (!profile) return null;
  const known = profile.levelKnown ? profile.level : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (save.isPending) return;
        if (next) {
          setLevel(known);
          setLanguage(profile.language);
          save.reset();
        }
        setOpen(next);
      }}
    >
      <Text as="div" variant="subhead" className="mb-2">
        Your German: {known ?? talk.briefing.level} · Explanations in{" "}
        {LANGUAGES[profile.language].name} ·{" "}
        <DialogTrigger asChild>
          <Button variant="link">Change</Button>
        </DialogTrigger>
      </Text>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Level and language</DialogTitle>
        <Field label="Your German" id="guest-level">
          <Select value={level ?? ""} onValueChange={(value) => setLevel(value as Level)}>
            <SelectTrigger>
              <SelectValue placeholder={`${talk.briefing.level} for this scene`} />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Explanations in" id="guest-language">
          <Select value={language} onValueChange={(value) => setLanguage(value as LanguageCode)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANGUAGE_CODES.map((code) => (
                <SelectItem key={code} value={code}>
                  {LANGUAGES[code].own}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {save.error && (
          <Alert tone="danger">
            <AlertDescription>{messageOf(save.error)}</AlertDescription>
          </Alert>
        )}
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save
        </Button>
      </DialogContent>
    </Dialog>
  );
}
