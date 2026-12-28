import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, Volume2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  List,
  ListItem,
  ListSection,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
} from "@/design-system";
import { APP, HAS_OPERATOR } from "@/shared/app.ts";
import type { Profile, ProfileInput } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { needTitle } from "@/shared/content/needs.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { save as saveFile } from "../art/Poster.tsx";
import { PageSkeleton } from "../components/bits.tsx";
import { WriteToUs } from "../features/Feedback.tsx";
import { api, messageOf } from "../lib/api.ts";
import { leave } from "../lib/leave.ts";
import { authClient } from "../lib/auth.ts";
import { today } from "../lib/dates.ts";
import { practised, profileQuery, queryClient, todayQuery } from "../lib/queries.ts";
import { settings, useSettings } from "../lib/settings.ts";
import { loadVoices, quality } from "../voice/voices.ts";
import { sayGerman } from "../voice/speaker.ts";
import { GOALS, LEVEL_TEXT } from "./WelcomePage.tsx";

export function SettingsPage() {
  const { data: profile } = useQuery(profileQuery);
  if (!profile) return <PageSkeleton />;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <PageHeader title="Settings" />
      <Plan />
      <Learning profile={profile} />
      <Talking />
      <Voices />
      <ListSection
        title="Help make it better"
        footer={
          APP.supportEmail && (
            <>
              If you'd like an answer, write to{" "}
              <Button variant="link" className="text-caption" asChild>
                <a href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>
              </Button>
              .
            </>
          )
        }
      >
        <List>
          <ListItem
            title="Write to us"
            description="What's wrong, what's missing, what helped. It goes straight to whoever builds OpenSprech."
            trailing={<WriteToUs />}
          />
        </List>
      </ListSection>
      <Data />
      <nav aria-label="Legal" className="flex gap-5 px-4">
        {[
          { to: "/privacy", label: "Privacy" },
          ...(HAS_OPERATOR ? [{ to: "/imprint", label: "Imprint" }] : []),
        ].map((link) => (
          <Button key={link.to} variant="link" tone="neutral" className="text-subhead" asChild>
            <Link to={link.to}>{link.label}</Link>
          </Button>
        ))}
      </nav>
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | "";
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger aria-label={label} size="sm" className="w-40 sm:w-52">
        <SelectValue placeholder="Choose a level" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Plan() {
  const { data: today } = useQuery(todayQuery);
  const remove = useMutation({
    mutationFn: api.removePlan,
    onSuccess: () => {
      queryClient.setQueryData(todayQuery.queryKey, (t) => t && { ...t, learningPlan: null });
      practised();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  if (!today) return null;
  const plan = today.learningPlan;
  const { goal, examId } = today.profile;
  const need =
    plan && (plan.need === "exam" ? EXAM_BY_ID.get(examId!)?.name : needTitle(goal, plan.need));
  return (
    <ListSection
      title="Your learning plan"
      footer={
        remove.isSuccess && !plan ? (
          <span role="status">No plan any more. You can make one here any time.</span>
        ) : undefined
      }
    >
      <List>
        {plan ? (
          <>
            <ListItem
              title={`${GOALS.find((g) => g.id === goal)!.title}: ${need}`}
              description={`${plan.steps.filter((s) => s.done).length} of ${plan.steps.length} done`}
              trailing={
                <Button size="sm" variant="tinted" tone="neutral" asChild>
                  <Link to="/welcome">Change</Link>
                </Button>
              }
            />
            <ListItem
              title="Go without a plan"
              description="Today shows a new scene every day instead."
              trailing={
                <Button
                  size="sm"
                  variant="tinted"
                  tone="neutral"
                  loading={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  Remove
                </Button>
              }
            />
          </>
        ) : (
          <ListItem
            title="Make a learning plan"
            description="Three conversations, picked for you."
            trailing={
              <Button size="sm" variant="tinted" asChild>
                <Link to="/welcome">Start</Link>
              </Button>
            }
          />
        )}
      </List>
    </ListSection>
  );
}

function Learning({ profile }: { profile: Profile }) {
  const { data: today } = useQuery(todayQuery);
  const save = useMutation({
    mutationFn: (input: ProfileInput) => api.saveProfile(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileQuery.queryKey, saved);
      practised();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  // Shows the choice at once; the server's answer replaces it
  const shown = { ...profile, ...(save.isPending ? save.variables : {}) };
  return (
    <ListSection title="You">
      <List>
        <ListItem
          title="Level"
          trailing={
            <Choice
              label="Level"
              value={
                profile.levelKnown || (save.isPending && save.variables.level) ? shown.level : ""
              }
              options={(["A1", "A2", "B1", "B2"] as const).map((level) => ({
                value: level,
                label: `${level}, ${LEVEL_TEXT[level].name.toLowerCase()}`,
              }))}
              onChange={(level) => save.mutate({ level })}
            />
          }
        />
        {/* The plan says it */}
        {today && !today.learningPlan && (
          <ListItem
            title="German for"
            trailing={
              <Choice
                label="German for"
                value={shown.goal}
                options={GOALS.map(({ id, title }) => ({ value: id, label: title }))}
                onChange={(goal) => save.mutate({ goal })}
              />
            }
          />
        )}
        <ListItem
          title="Explanations in"
          trailing={
            <Choice
              label="Explanations in"
              value={shown.language}
              options={(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => ({
                value: code,
                label: LANGUAGES[code].own,
              }))}
              onChange={(language) => save.mutate({ language })}
            />
          }
        />
        <ListItem
          title="People speak"
          trailing={
            <Choice
              label="People speak"
              value={shown.pace}
              options={[
                { value: "patient", label: "Patiently" },
                { value: "real", label: "Like in real life" },
              ]}
              onChange={(pace) => save.mutate({ pace })}
            />
          }
        />
      </List>
    </ListSection>
  );
}

function Talking() {
  const { captions, turns, patience, sounds } = useSettings();
  return (
    <ListSection title="In a conversation" footer="These are for this device.">
      <List>
        <ListItem
          title="Captions"
          description="Off: you listen first and tap to read."
          trailing={
            <Switch
              aria-label="Captions"
              checked={captions === "on"}
              onCheckedChange={(on) => settings.set({ captions: on ? "on" : "tap" })}
            />
          }
        />
        <ListItem
          title="Hands-free"
          description="Off: you tap when you start and when you're done."
          trailing={
            <Switch
              aria-label="Hands-free"
              checked={turns === "auto"}
              onCheckedChange={(on) => settings.set({ turns: on ? "auto" : "button" })}
            />
          }
        />
        {turns === "auto" && (
          <ListItem
            title="Wait for me through"
            trailing={
              <Choice
                label="Wait for me through"
                value={String(patience)}
                options={[
                  { value: "1", label: "Short pauses" },
                  { value: "1.6", label: "Normal pauses" },
                  { value: "2.6", label: "Long pauses" },
                  { value: "4", label: "Very long pauses" },
                ]}
                onChange={(value) => settings.set({ patience: Number(value) })}
              />
            }
          />
        )}
        <ListItem
          title="Sounds"
          trailing={
            <Switch
              aria-label="Sounds"
              checked={sounds}
              onCheckedChange={(on) => settings.set({ sounds: on })}
            />
          }
        />
      </List>
    </ListSection>
  );
}

/**
 * Live calls bring their own voices. Everything else is read out by the device,
 * and most devices have much better voices waiting to be downloaded.
 */
function Voices() {
  const { rate } = useSettings();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>();
  useEffect(() => {
    void loadVoices().then(setVoices);
  }, []);
  const best = voices?.[0];
  const basic = voices && (!best || quality(best) < 2);
  return (
    <div className="flex flex-col gap-3">
      <ListSection title="Voices">
        <List>
          <ListItem
            title="German voices on this device"
            description={
              voices
                ? voices.length
                  ? `${voices.length}, the best is ${best!.name}`
                  : "None"
                : "Looking"
            }
            trailing={
              <Button
                size="sm"
                variant="tinted"
                tone="neutral"
                disabled={!voices?.length}
                onClick={() =>
                  void sayGerman("Hallo! Schön, dass du da bist. Worüber reden wir heute?", rate)
                }
              >
                <Volume2 />
                Listen
              </Button>
            }
          />
          <ListItem
            title="Speed"
            trailing={
              <Choice
                label="Speed"
                value={String(rate)}
                options={[
                  { value: "0.8", label: "Slow" },
                  { value: "1", label: "Normal" },
                  { value: "1.15", label: "Fast" },
                ]}
                onChange={(value) => settings.set({ rate: Number(value) })}
              />
            }
          />
        </List>
      </ListSection>
      <Text variant="caption">
        Your device reads out words and drills, and takes over when a live call isn't possible. Live
        calls have voices of their own; the speed counts for both.
      </Text>
      {basic && (
        <Alert tone="info">
          <AlertDescription>{betterVoices()}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function betterVoices(): string {
  const agent = navigator.userAgent;
  if (/iPhone|iPad/.test(agent)) {
    return "Your phone has far better voices, free. Settings, Accessibility, Spoken Content, Voices, German: download one marked Premium or Enhanced.";
  }
  if (/Macintosh/.test(agent)) {
    return "Your Mac has far better voices, free. System Settings, Accessibility, Spoken Content, System Voice, Manage Voices, German: download one marked Premium or Enhanced, then reload this page.";
  }
  if (/Windows/.test(agent)) {
    return "Microsoft Edge comes with natural German voices. Open OpenSprech there, or add a German voice under Windows Settings, Time and Language, Speech.";
  }
  if (/Android/.test(agent)) {
    return "Better voices are free: Settings, search for Text to speech, Google engine, Install voice data, German.";
  }
  return "Chrome and Edge come with better German voices than this browser has.";
}

function Data() {
  const { data: session } = authClient.useSession();
  const exporting = useMutation({
    mutationFn: api.exportAll,
    onSuccess: (data) =>
      saveFile(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
        `opensprech-${today()}.json`,
      ),
    onError: (error) => toast.error(messageOf(error)),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = session?.user.isAnonymous
        ? await authClient.deleteAnonymousUser()
        : await authClient.deleteUser();
      if (error) {
        throw new Error(
          error.code === "SESSION_EXPIRED"
            ? "To be safe, sign out and in again first, then delete your account."
            : "That didn't work. Try again in a minute.",
        );
      }
    },
    onSuccess: () => leave("Your account and everything in it is gone"),
    onError: (error) => toast.error(error.message),
  });
  return (
    <ListSection title="Your data">
      <List>
        <ListItem
          title="Take it with you"
          description="Conversations, cards and results, as one file."
          trailing={
            <Button
              size="sm"
              variant="tinted"
              tone="neutral"
              loading={exporting.isPending}
              onClick={() => exporting.mutate()}
            >
              <Download />
              Export
            </Button>
          }
        />
        <ListItem
          title={session?.user.isAnonymous ? "Leave and delete" : "Delete your account"}
          description={
            session?.user.isAnonymous
              ? "Everything you did as a guest goes, right away. Do this if others use this device."
              : "Everything goes, right away. An active subscription ends with it."
          }
          trailing={
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="tinted" tone="danger">
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {session?.user.isAnonymous ? "Delete everything?" : "Delete your account?"}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    Your conversations, cards and results are deleted now and can't be brought back.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction onClick={() => remove.mutate()}>
                    Delete everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          }
        />
      </List>
    </ListSection>
  );
}
