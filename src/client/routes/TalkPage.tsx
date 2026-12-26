/**
 * The conversation itself: somebody on a stage, and you. Everything else stays
 * out of the way until it's needed.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Captions,
  CaptionsOff,
  Check,
  Hand,
  Keyboard,
  Languages,
  LifeBuoy,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Rabbit,
  SendHorizontal,
  SlidersHorizontal,
  Snail,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  type MotionValue,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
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
  Button,
  Field,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  cn,
  focusRing,
  pressable,
  springs,
  textVariants,
} from "@/design-system";
import type { LiveAnswer, Pace, Talk, TalkWord, Turn } from "@/shared/api.ts";
import { WHEN_STUCK } from "@/shared/content/phrases.ts";
import { usesEntry } from "@/shared/german/used.ts";
import { canReview } from "@/shared/review.ts";

import { Portrait, stageOf } from "../art/Portrait.tsx";
import { German } from "../art/gender.tsx";
import {
  AllowanceNote,
  Explained,
  LevelBadge,
  LoadError,
  MODE_NAMES,
} from "../components/bits.tsx";
import { GuestPreferences } from "../features/GuestPreferences.tsx";
import { MyLine } from "../features/MyLine.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { SpeakIt } from "../components/SpeakIt.tsx";
import { Words } from "../components/Words.tsx";
import { track } from "../lib/analytics.ts";
import {
  api,
  ApiRequestError,
  isDeaf,
  isLimited,
  isRefused,
  messageOf,
  sendTurn,
} from "../lib/api.ts";
import { withStorage } from "../lib/leave.ts";
import { practised, queryClient, talkQuery, todayQuery } from "../lib/queries.ts";
import { settings, useSettings } from "../lib/settings.ts";
import { useAwake } from "../voice/awake.ts";
import { Conversation, type ConversationState, type Talking } from "../voice/conversation.ts";
import { LOUDEST } from "../voice/ears.ts";
import { latestOnly } from "../voice/latest-only.ts";
import { type Dial, dialVapi, warmLine } from "../voice/line.ts";
import { LiveCall } from "../voice/live-call.ts";
import {
  listenAround,
  Mic as Microphone,
  type MicProblem,
  openMicrophone,
  type Recent,
  watch,
} from "../voice/mic.ts";
import { dial, hangUp, ring } from "../voice/sounds.ts";
import { Speaker, hush } from "../voice/speaker.ts";
import { RequireLearner } from "./AppLayout.tsx";

export function TalkPage() {
  return (
    <RequireLearner>
      <TalkLoader />
    </RequireLearner>
  );
}

// New turns start at the end of the saved transcript. Refresh it once, before resuming.
export const activeTalkQuery = (id: string) => ({
  ...talkQuery(id),
  staleTime: Number.POSITIVE_INFINITY,
  refetchOnMount: "always" as const,
});

function TalkLoader() {
  const { id = "" } = useParams();
  const { data: talk, error, isFetchedAfterMount } = useQuery(activeTalkQuery(id));
  if (error) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-4 p-8">
        <LoadError error={error} />
        <Button variant="tinted" asChild className="self-start">
          <Link to="/app/speak">Back to the scenes</Link>
        </Button>
      </div>
    );
  }
  if (!talk || !isFetchedAfterMount) return <Skeleton className="h-dvh w-full rounded-none" />;
  if (talk.status === "done") return <Navigate to={`/app/talk/${talk.id}`} replace />;
  if (talk.status === "empty") return <Navigate to="/app/speak" replace />;
  return <TalkStage key={talk.id} talk={talk} />;
}

/** The scripted line of the dev server's fake mode (e2e). Not part of the built app. */
const dialler = async (
  { url, asides }: Extract<LiveAnswer, { url: string }>,
  stream: MediaStream,
): Promise<Dial> =>
  import.meta.env.DEV && url === "fake:"
    ? (await import("../voice/line-fake.ts")).dialNobody
    : latestOnly(dialVapi(stream.getAudioTracks()[0]!), asides.answerAll);

const NO_CALL = {
  off: null,
  used: "Your minutes of live calls are used up",
  busy: "No live call right now",
};

/** Others were talking, but not just now while we listened. */
const FAINT_TALK = 0.01;

function TalkStage({ talk }: { talk: Talk }) {
  const mouth = useMotionValue(0);
  const level = useMotionValue(0);
  const [conversation, setConversation] = useState<Talking>();
  const current = useRef<Talking>(undefined);
  const monologue = talk.briefing.exam?.kind === "monologue";

  const take = useCallback((next: Talking) => {
    current.current?.close();
    current.current = next;
    setConversation(next);
    return next;
  }, []);

  /** Turn by turn, with this device's voice: always possible. */
  const byTurns = useCallback(
    (turns: Turn[]) => {
      const { patience, turns: turnsEnd, rate } = settings.get();
      const speaker = new Speaker(mouth);
      speaker.rate = rate * (talk.pace === "patient" ? 0.9 : 1);
      return new Conversation({
        person: talk.person,
        turns,
        send: (input, options) => sendTurn(talk.id, input, options),
        openMic: (handlers, seconds) => Microphone.open(handlers, seconds),
        speaker,
        onLevel: (value) => level.set(value),
        turnsEnd: monologue ? "button" : turnsEnd,
        patience: patience + (talk.pace === "patient" ? 0.4 : 0),
        nudgeAfter: monologue ? null : talk.pace === "patient" ? 30 : 16,
        failed: messageOf,
        refused: isRefused,
        limited: isLimited,
        deaf: isDeaf,
      });
    },
    [talk, monologue, mouth, level],
  );

  useEffect(() => {
    take(byTurns(talk.turns));
    return () => {
      current.current?.close();
      current.current = undefined;
    };
  }, [talk, byTurns, take]);

  // It's big, and until they've read what to do there's time
  useEffect(() => {
    if (talk.live || (talk.live === 0 && talk.turns.length)) warmLine();
  }, [talk.live, talk.turns.length]);

  const tone = talk.briefing.mode === "outgoing-call" && settings.get().sounds ? dial : undefined;

  /**
   * As a call with a natural voice. false: not possible right now.
   * `carryOn`: what was said on a call that broke off, for the next one. That filters what others say.
   */
  const byCall = useCallback(
    async (carryOn?: Turn[]): Promise<boolean> => {
      const turns = carryOn ?? talk.turns;
      // Connecting takes seconds. Whoever leaves meanwhile must not end up on a call
      const before = current.current;
      const gone = () =>
        !before || current.current !== before || before.getState().phase === "over";
      if (gone()) return true;
      hush();
      let stream: MediaStream;
      try {
        stream = await openMicrophone();
      } catch {
        if (gone()) return true;
        toast("We couldn't use your microphone. You can type instead.");
        await (carryOn ? take(byTurns(turns)) : current.current)?.begin("text");
        return true;
      }
      const { patience, turns: turnsEnd, rate } = settings.get();
      const release = () => {
        for (const track of stream.getTracks()) track.stop();
      };
      if (gone()) {
        release();
        return true;
      }
      let connecting: LiveCall | undefined;
      try {
        const room = (await listenAround(stream)) || (carryOn?.length ? FAINT_TALK : 0);
        if (room) track("live call in a loud room");
        if (gone()) {
          release();
          return true;
        }
        // It rings while the other side gets ready
        if (!carryOn) void tone?.();
        const answer = await api.goLive(talk.id, {
          patience: turnsEnd === "button" ? 4 : patience + (talk.pace === "patient" ? 0.4 : 0),
          rate,
          noisy: room > 0,
        });
        if (gone()) {
          release();
          return true;
        }
        if (answer.url === null) {
          release();
          const title = NO_CALL[answer.reason];
          if (title)
            toast(title, { description: "You're talking with your device's voice instead." });
          if (carryOn) take(byTurns(turns));
          return false;
        }
        const dial = await dialler(answer, stream);
        if (gone()) {
          release();
          return true;
        }
        let recent: Recent | undefined;
        const call = new LiveCall({
          answer,
          turns,
          dial: async (url, on) => {
            const line = await dial(url, on);
            const microphone = watch(stream, (value) => {
              level.set(value);
              call.hears(value);
            });
            recent = microphone.recent;
            return {
              ...line,
              mute: (on) => {
                line.mute(on);
                microphone.recent.paused = on;
              },
              hangUp: () => {
                line.hangUp();
                microphone.stop();
                release();
              },
            };
          },
          save: async (turns) => {
            try {
              await api.saveTurns(talk.id, turns);
            } catch (error) {
              // Retrying a full transcript would keep the review waiting forever.
              if (!(error instanceof ApiRequestError) || error.code !== "talk_long") throw error;
              toast("That's a long conversation. Let's review what's saved.");
              call.end();
            }
          },
          // In a loud room it would write down what others say
          ...(!room && {
            listenAgain: async (from, until) => {
              const wav = recent?.between(from, until);
              if (!wav) return null;
              const text = await api.listenAgain(talk.id, wav);
              track("lost sentence listened to again", { found: text !== "" });
              return text;
            },
          }),
          room: room * LOUDEST,
          onLoudness: (value) => mouth.set(value),
          turnsEnd,
          dropped: (input, why) => {
            if (current.current !== call) return;
            if (why === "noise") {
              track("live call started again with a filter");
              toast("Others are talking around you", {
                description: "One moment. We're calling again and filter them out.",
              });
              const { transcript } = call;
              void again.current?.(transcript).then((called) => {
                if (!called) void current.current?.begin(input);
              });
              return;
            }
            const { turns } = call.getState();
            // They never said a word. A second try nearly always gets through
            if (!carryOn && !turns.length && input === "voice") {
              track("live call started again");
              toast("Nobody picked up", { description: "One moment. We're calling again." });
              void again.current?.([]).then((called) => {
                if (!called) void current.current?.begin(input);
              });
              return;
            }
            track("live call dropped");
            toast(
              input === "text"
                ? "The call dropped, so you can type with the microphone off."
                : "The call dropped, so replies now use your device's voice.",
            );
            void take(byTurns(turns)).begin(input);
          },
        });
        connecting = call;
        take(call);
        await call.begin();
        return true;
      } catch (error) {
        console.warn("No live call", error);
        release();
        // Gone meanwhile: nothing to carry on with
        if (
          current.current !== (connecting ?? before) ||
          current.current?.getState().phase === "over"
        )
          return true;
        if (connecting?.fallbackInput === "text") {
          toast("The call couldn't connect, so you can type with the microphone off.");
          await take(byTurns(connecting.getState().turns)).begin("text");
          return true;
        }
        toast("No live call right now", {
          description: "You're talking with your device's voice instead.",
        });
        take(byTurns(turns));
        return false;
      }
    },
    [talk, byTurns, take, mouth, level, tone],
  );
  const again = useRef(byCall);
  useEffect(() => {
    again.current = byCall;
  }, [byCall]);

  const start = useCallback(
    async (input: "voice" | "text") => {
      // A call that broke off still holds its minutes until the next one starts, so ask
      const callable = talk.live !== null && (talk.live > 0 || talk.turns.length > 0);
      if (input === "voice" && callable && (await byCall())) return;
      await current.current?.begin(input, callable ? undefined : tone);
    },
    [talk, byCall, tone],
  );

  if (!conversation) return null;
  return <Live talk={talk} conversation={conversation} start={start} mouth={mouth} level={level} />;
}

function Live({
  talk,
  conversation,
  start,
  mouth,
  level,
}: {
  talk: Talk;
  conversation: Talking;
  start: (input: "voice" | "text") => Promise<void>;
  mouth: MotionValue<number>;
  level: MotionValue<number>;
}) {
  const state = useSyncExternalStore(conversation.subscribe, conversation.getState);
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const finish = useMutation({
    mutationFn: async (anyway: boolean) => {
      if (!anyway) await conversation.saved();
      setSaved(true);
      return api.finishTalk(talk.id);
    },
    onSuccess: (done) => {
      queryClient.setQueryData(talkQuery(talk.id).queryKey, done);
      practised("talks", "scenes", "cards", "exams");
      if (done.status === "empty") {
        toast("This conversation didn't count.");
        void navigate("/app/speak", { replace: true });
      } else void navigate(`/app/talk/${talk.id}`, { replace: true });
    },
  });
  const { mutate: finishNow } = finish;

  const call = talk.briefing.mode !== "in-person";
  const leave = useCallback(() => {
    if (call && state.sound !== "silent" && settings.get().sounds) hangUp();
    conversation.end();
  }, [call, state.sound, conversation]);

  // From the tap on: it can take longer to connect than Safari remembers that tap
  const [starting, setStarting] = useState(false);
  const begin = async (input: "voice" | "text") => {
    setStarting(input === "voice");
    await start(input);
    setStarting(false);
  };
  // However it ended, the review comes next
  const over = state.phase === "over";
  const running = starting || state.phase !== "ready";
  useAwake(running && !over && state.input === "voice", state.turns);
  useEffect(() => {
    if (over) finishNow(false);
  }, [over, finishNow]);

  // Somebody starts talking to you, and you find out what it's about
  const [params] = useSearchParams();
  const blind = params.has("blind");
  const { background, ink } = stageOf(talk.person);
  // On a phone the words need the room more than the face does
  const [reading, setReading] = useState(false);
  const [notes, setNotes] = useState(() =>
    talk.briefing.exam?.kind === "monologue"
      ? (withStorage("sessionStorage", (store) => store.getItem(`notes:${talk.id}`)) ?? "")
      : "",
  );
  const typing = state.input === "text" && state.phase !== "ready" && !over;
  return (
    <main className="flex min-h-dvh flex-col md:grid md:h-dvh md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div
        className={cn(
          "relative flex shrink-0 flex-col justify-end overflow-hidden transition-[height] duration-300 md:h-auto",
          typing ? "h-19" : reading ? "h-[17dvh]" : "h-[34dvh]",
        )}
        style={{ backgroundColor: background, color: ink }}
      >
        {!blind && <NameTag talk={talk} state={state} short={typing} />}
        {state.phase === "ready" && call && <Rings />}
        <motion.div
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...springs.momentum, visualDuration: 0.6 }}
          className={cn(
            "mx-auto aspect-square h-[88%] max-h-[40rem] max-w-full md:h-[72%]",
            typing && "max-md:hidden",
          )}
        >
          <Portrait
            person={talk.person}
            bare
            mouth={mouth}
            attentive={state.phase === "hearing"}
            className="size-full"
          />
        </motion.div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col bg-canvas md:overflow-y-auto">
        {over ? (
          <Reviewing
            turns={state.turns}
            saved={saved}
            error={finish.error}
            retry={() => finishNow(false)}
            anyway={() => finishNow(true)}
          />
        ) : state.phase === "ready" ? (
          <Briefing talk={talk} begin={begin} blind={blind} notes={notes} onNotes={setNotes} />
        ) : (
          <Panel
            talk={talk}
            notes={notes}
            state={state}
            conversation={conversation}
            level={level}
            leave={leave}
            blind={blind}
            onReading={setReading}
          />
        )}
      </div>
    </main>
  );
}

function NameTag({
  talk,
  state,
  short,
}: {
  talk: Talk;
  state: ConversationState;
  /** One line for the role, where the face has made room for the keyboard. */
  short: boolean;
}) {
  const status = {
    ready: "",
    thinking: "…",
    speaking: "",
    listening: "",
    hearing: "hört zu",
    over: "",
  }[state.phase];
  return (
    <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 px-5 py-3 md:p-8">
      <div lang="de" className="flex min-w-0 flex-col">
        <Text as="p" variant="title-2">
          {talk.person.name}
        </Text>
        <Text
          as="p"
          variant="subhead"
          className={cn("max-w-64 text-balance", short && "max-md:max-w-none max-md:truncate")}
        >
          {talk.person.role}
        </Text>
      </div>
      {status && (
        <Text as="p" variant="subhead" lang="de" aria-hidden>
          {status}
        </Text>
      )}
    </div>
  );
}

/** A phone ringing, as circles. */
function Rings() {
  return (
    <div aria-hidden className="absolute inset-0 flex items-center justify-center">
      {[0, 0.7, 1.4].map((delay) => (
        <motion.span
          key={delay}
          className="absolute size-72 rounded-full border-2 border-current"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 2, opacity: [0, 0.35, 0] }}
          transition={{ duration: 2.1, delay, repeat: Infinity, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

/* ── before ─────────────────────────────────────────────────────────────── */

/** Whether the browser is going to ask before it opens the microphone. */
async function asksForMic() {
  try {
    return (await navigator.permissions.query({ name: "microphone" })).state === "prompt";
  } catch {
    // A browser that doesn't say asks as well
    return true;
  }
}

function useWillAskForMic() {
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    let here = true;
    void asksForMic().then((answer) => here && setAsks(answer));
    return () => {
      here = false;
    };
  }, []);
  return asks;
}

function Briefing({
  talk,
  begin,
  blind,
  notes,
  onNotes,
}: {
  talk: Talk;
  begin: (input: "voice" | "text") => Promise<void>;
  blind: boolean;
  notes: string;
  onNotes: (notes: string) => void;
}) {
  const { briefing } = talk;
  const { sounds } = useSettings();
  const [starting, setStarting] = useState(false);
  const changing = useRef<Promise<void>>(undefined);
  const incoming = briefing.mode === "incoming-call";
  const resuming = talk.turns.length > 0;
  const willAsk = useWillAskForMic();

  useEffect(() => {
    if (!incoming || !sounds || starting) return;
    return ring();
  }, [incoming, sounds, starting]);

  async function start(input: "voice" | "text") {
    setStarting(true);
    await changing.current;
    track("talk opened", { kind: talk.kind, input });
    await begin(input);
    setStarting(false);
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-7 p-6 md:p-10">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <LevelBadge level={briefing.level} />
          <Text as="span" variant="subhead" tone="secondary">
            {briefing.exam
              ? `${briefing.exam.minutes} minutes in the real exam`
              : MODE_NAMES[briefing.mode]}
          </Text>
        </div>
        <Text variant="title-1" lang={blind ? undefined : "de"}>
          {blind ? (incoming ? "Your phone is ringing" : "Somebody turns to you") : briefing.title}
        </Text>
        {blind ? (
          <Text tone="secondary">
            Who is it, where are you, what do they want? Listen, and work it out.
          </Text>
        ) : briefing.exam ? (
          <ExamTask exam={briefing.exam} />
        ) : (
          <Task talk={talk} />
        )}
      </div>
      {talk.words.length > 0 && (
        <div className="flex flex-col gap-2">
          <Text variant="headline">Try to say these</Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {talk.words.map((word) => (
              <li key={word.id} className="flex items-center gap-3 py-2">
                <Text as="span" variant="headline" className="flex-1">
                  <German text={word.de} />
                </Text>
                <Explained as="span" variant="subhead" tone="secondary">
                  {word.meaning}
                </Explained>
                <SayButton text={word.de} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {!blind && !resuming && briefing.openers && (
        <div className="flex flex-col gap-2">
          <Text variant="headline">Warm up: say these out loud</Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {briefing.openers.map(([de, en]) => (
              <li key={de} className="flex flex-col items-start gap-2 py-3">
                <div className="flex w-full items-center gap-3">
                  <div className="flex-1">
                    <Text variant="headline" lang="de">
                      {de}
                    </Text>
                    <Text variant="subhead" tone="secondary">
                      {en}
                    </Text>
                  </div>
                  <SayButton text={de} />
                </div>
                {/* The phone is ringing, and it would only hear that */}
                {!incoming && <SpeakIt target={de} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!blind && briefing.keyVocab.length > 0 && (
        <div className="flex flex-col gap-2">
          <Text variant="headline">You might need</Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {briefing.keyVocab.map((word) => (
              <li key={word} className="flex items-center gap-3 py-0.5">
                <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <Text as="span">
                    <German text={word} />
                  </Text>
                  <Text as="span" variant="subhead" tone="secondary">
                    {briefing.glosses?.[word]}
                  </Text>
                </span>
                <SayButton text={word} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {!blind && briefing.level === "A1" && !briefing.exam && (
        <div className="flex flex-col gap-2">
          <Text variant="headline">If you get stuck</Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {WHEN_STUCK.map(({ de, en }) => (
              <li key={de} className="flex items-center gap-3 py-0.5">
                <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <Text as="span" lang="de">
                    {de}
                  </Text>
                  <Text as="span" variant="subhead" tone="secondary">
                    {en}
                  </Text>
                </span>
                <SayButton text={de} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {briefing.exam?.kind === "monologue" && (
        <Field
          label="Notes"
          id="talk-notes"
          hint="Only for you, as in the exam. They stay visible while you talk."
        >
          <Textarea
            rows={4}
            value={notes}
            onChange={(event) => {
              const text = event.target.value;
              onNotes(text);
              withStorage("sessionStorage", (store) => store.setItem(`notes:${talk.id}`, text));
            }}
          />
        </Field>
      )}
      {talk.kind !== "exam" && !resuming && !blind && (
        <PaceSwitch
          talk={talk}
          disabled={starting}
          onChange={(saved) => {
            changing.current = saved;
          }}
        />
      )}
      <div className="contents md:flex md:flex-col md:gap-3">
        <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center gap-2 bg-canvas px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:p-0">
          {willAsk && !resuming && (
            <Text variant="subhead" className="basis-full">
              Next, your browser asks for the microphone.
            </Text>
          )}
          <Button size="lg" loading={starting} onClick={() => void start("voice")}>
            {briefing.mode === "in-person" ? <Mic /> : <Phone />}
            {resuming
              ? "Carry on"
              : incoming
                ? "Pick up"
                : briefing.mode === "outgoing-call"
                  ? "Call"
                  : "Start talking"}
          </Button>
          <Button
            size="lg"
            variant="plain"
            tone="neutral"
            disabled={starting}
            onClick={() => void start("text")}
          >
            <Keyboard />
            Type instead
          </Button>
        </div>
        {!resuming && <Counts talk={talk} />}
        <Text variant="caption">
          {blind ? "The person" : talk.person.name} is played by an AI.{" "}
          {talk.live
            ? "This is a live call: your voice goes to our call service while you talk, and no recording is kept."
            : "What you say is turned into text and the recording is deleted right away."}
        </Text>
        {talk.live === 0 && !resuming && (
          <Text variant="caption">
            Live calls are unavailable right now, so you'll take turns with your device's voice.
          </Text>
        )}
        {talk.live !== null && talk.live > 0 && talk.live < 5 && (
          <Text variant="caption">
            You have {talk.live} {talk.live === 1 ? "minute" : "minutes"} of live calls left.
          </Text>
        )}
      </div>
      <Button variant="link" tone="neutral" className="self-start text-ink-secondary" asChild>
        {talk.kind === "exam" ? (
          <Link to="/app/exam">Another exam or task</Link>
        ) : (
          <Link to="/app/speak">Not now</Link>
        )}
      </Button>
    </div>
  );
}

/** What to get done, then the situation in German. */
function Task({ talk }: { talk: Talk }) {
  const { briefing } = talk;
  const meaning = useMutation({ mutationFn: () => api.translateBriefing(talk.id) });
  return (
    <>
      {briefing.mission && (
        <Text variant="title-3" as="p" className="text-pretty font-normal">
          {briefing.mission}
        </Text>
      )}
      <Text tone="secondary">
        <Words text={briefing.situation} source={`talk:${talk.id}`} />
      </Text>
      {meaning.data ? (
        <Explained variant="subhead">{meaning.data.meaning}</Explained>
      ) : (
        <Button
          size="sm"
          variant="plain"
          tone="neutral"
          className="-ml-3 self-start"
          loading={meaning.isPending}
          onClick={() => meaning.mutate()}
        >
          <Languages />
          What does this mean?
        </Button>
      )}
      {meaning.error && (
        <Text variant="subhead" role="status">
          {messageOf(meaning.error)}
        </Text>
      )}
    </>
  );
}

const PACE_TEXT: Record<Pace, string> = {
  patient: "Short sentences, common words, all the time you need.",
  real: "The way people talk, slang and impatience included.",
};

function PaceSwitch({
  talk,
  disabled,
  onChange,
}: {
  talk: Talk;
  disabled: boolean;
  /** Resolves once it's saved, or taken back. The conversation starts after that. */
  onChange: (saved: Promise<void>) => void;
}) {
  const change = useMutation({
    mutationFn: (pace: Pace) => api.setPace(talk.id, pace),
    onMutate: (pace) =>
      queryClient.setQueryData(talkQuery(talk.id).queryKey, { ...talk, pace }) && talk.pace,
    onError: (error, _, before) => {
      queryClient.setQueryData(talkQuery(talk.id).queryKey, { ...talk, pace: before ?? talk.pace });
      toast.error(messageOf(error));
    },
  });
  return (
    <div className="flex flex-col gap-2">
      <Tabs
        value={talk.pace}
        onValueChange={(pace) =>
          onChange(
            change.mutateAsync(pace as Pace).then(
              () => {},
              () => {},
            ),
          )
        }
      >
        <TabsList aria-label="How they speak" className="w-full sm:w-64">
          <TabsTrigger value="patient" disabled={disabled}>
            Patient
          </TabsTrigger>
          <TabsTrigger value="real" disabled={disabled}>
            Real
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <Text variant="caption">{PACE_TEXT[talk.pace]}</Text>
    </div>
  );
}

/** Looking around is free. */
function Counts({ talk }: { talk: Talk }) {
  const { data: today } = useQuery(todayQuery);
  if (!today) return null;
  const exam = talk.kind === "exam";
  return (
    <div className="flex flex-col">
      {today.guest && !exam && <GuestPreferences talk={talk} />}
      <AllowanceNote
        allowance={today.allowance[exam ? "exam" : "talk"]}
        one={exam ? "exam task" : "conversation"}
        many={exam ? "exam tasks" : "conversations"}
      />
      <Text variant="caption">It only counts once you've said something.</Text>
    </div>
  );
}

function ExamTask({ exam }: { exam: NonNullable<Talk["briefing"]["exam"]> }) {
  return (
    <div className="flex flex-col gap-3" lang="de">
      <Text>{exam.task}</Text>
      <ul className="flex flex-col gap-1.5">
        {exam.points.map((point) => (
          <li key={point} className="flex gap-2.5">
            <span aria-hidden className="mt-[0.45em] size-2 shrink-0 bg-die" />
            <Text as="span">{point}</Text>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Your own words, ticked off the moment you say them. */
function WordTicks({ words, state }: { words: TalkWord[]; state: ConversationState }) {
  const said = state.turns.filter((t) => t.role === "learner").map((t) => t.text);
  return (
    <ul aria-label="Words to use" className="flex flex-wrap gap-2">
      {words.map((word) => {
        const used = said.some((text) => usesEntry(word.de, text));
        return (
          <motion.li
            key={word.id}
            animate={{ scale: used ? [1, 1.12, 1] : 1 }}
            transition={{ duration: 0.35 }}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-subhead transition-colors",
              used ? "bg-das text-art-coal" : "bg-fill text-ink",
            )}
          >
            {used && <Check aria-label="Said" className="size-3.5" />}
            <span lang="de">{word.de}</span>
          </motion.li>
        );
      })}
    </ul>
  );
}

/* ── during ─────────────────────────────────────────────────────────────── */

/** What to get done. Once the talking has begun, a phone needs the room for what's said. */
function Mission({ text, short }: { text: string; short: boolean }) {
  const [open, setOpen] = useState(false);
  const cut = short && !open;
  return (
    <>
      <Text variant="subhead" tone="secondary" className={cn(cut && "max-md:line-clamp-2")}>
        {text}
      </Text>
      {short && (
        <Button
          variant="link"
          tone="neutral"
          className="self-start text-subhead text-ink-secondary md:hidden"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Less" : "All of it"}
        </Button>
      )}
    </>
  );
}

function Panel({
  talk,
  notes,
  state,
  conversation,
  level,
  leave,
  blind,
  onReading,
}: {
  talk: Talk;
  notes: string;
  state: ConversationState;
  conversation: Talking;
  level: MotionValue<number>;
  leave: () => void;
  blind: boolean;
  onReading: (reading: boolean) => void;
}) {
  const { briefing } = talk;
  const { captions } = useSettings();
  // Both read the conversation on the server, so it has to be there
  const help = useMutation({
    mutationFn: () => conversation.saved().then(() => api.help(talk.id)),
  });
  const meaning = useMutation({
    mutationFn: () => conversation.saved().then(() => api.translateTalk(talk.id)),
  });
  const { reset: resetHelp } = help;
  const { reset: resetMeaning } = meaning;

  // What you've answered in writing is done. When you talk, a pause may only look like an answer
  const answered =
    state.input === "text" && state.phase === "thinking" && state.turns.at(-1)?.role === "learner";
  const partner =
    state.live || (!answered && state.turns.findLast((t) => t.role === "partner")?.text) || "";
  const mine = state.saying || state.turns.findLast((t) => t.role === "learner")?.text;
  const partnerLines = state.turns.filter((t) => t.role === "partner").length;
  // What was asked about one line is no use for the next
  const [revealed, setRevealed] = useState(-1);
  useEffect(() => {
    resetHelp();
    resetMeaning();
  }, [state.turns.length, resetHelp, resetMeaning]);

  const helping = help.isPending || Boolean(help.data) || Boolean(help.error);
  useEffect(() => {
    onReading(helping);
    return () => onReading(false);
  }, [helping, onReading]);
  // On a small phone a long answer would end up behind the buttons
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (partner) line.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [partner]);
  const ideas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!helping) return;
    // Once the face has made room
    const timer = setTimeout(
      () => ideas.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      320,
    );
    return () => clearTimeout(timer);
  }, [helping, help.data]);

  const speaking = state.phase === "speaking" || (state.phase === "thinking" && state.live !== "");
  const visible =
    captions === "on" || !state.audible || state.sound === "silent" || revealed === partnerLines;
  const yours = state.phase === "listening" || state.phase === "hearing";

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-5 md:p-10">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
          <Text variant="headline" as="h1" lang={blind ? undefined : "de"}>
            {blind ? "Where are you?" : briefing.title}
          </Text>
          {!blind && briefing.mission && <Mission text={briefing.mission} short={Boolean(mine)} />}
        </div>
        <LeaveButton talk={talk} state={state} leave={leave} />
      </div>
      {briefing.exam && (
        <div className="rounded-card bg-surface p-4">
          <ExamTask exam={briefing.exam} />
          <Notes notes={notes} />
        </div>
      )}

      {talk.words.length > 0 && <WordTicks words={talk.words} state={state} />}

      <div
        ref={line}
        className="flex min-h-40 flex-1 scroll-mb-40 flex-col justify-center gap-4 md:scroll-mb-0"
      >
        {/* It takes seconds until they answer, and nobody has said anything yet */}
        {!blind && !partner && !mine && state.phase === "thinking" && !talk.words.length && (
          <LastLook briefing={briefing} />
        )}
        <MyLine state={state} conversation={conversation} mode={briefing.mode} />
        {/* Once and whole, not word by word as it comes in */}
        <p className="sr-only" lang="de" aria-live="polite">
          {visible && !speaking ? partner : ""}
        </p>
        <AnimatePresence mode="wait" initial={false}>
          {visible ? (
            <motion.div
              key={speaking ? "live" : partnerLines}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <Text as="div" variant="title-1" className="text-pretty font-medium">
                {speaking ? (
                  <span lang="de">{partner}</span>
                ) : (
                  <Words
                    text={partner}
                    source={`talk:${talk.id}`}
                    onLookup={() => conversation.waitAgain()}
                  />
                )}
              </Text>
            </motion.div>
          ) : (
            <motion.div key="hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Button
                variant="tinted"
                tone="neutral"
                disabled={speaking || state.phase === "thinking"}
                onClick={() => setRevealed(partnerLines)}
              >
                <Captions />
                Show what they said
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
        {meaning.data && (
          <Explained tone="secondary" role="status">
            {meaning.data.meaning}
          </Explained>
        )}
        {yours && partner && (
          <div className="-ml-3 flex flex-wrap items-center">
            {state.sound !== "silent" && (
              <Button
                size="sm"
                variant="plain"
                tone="neutral"
                disabled={!state.audible || state.phase !== "listening"}
                onClick={() => void conversation.repeat()}
              >
                <Snail />
                Again, slower
              </Button>
            )}
            {/* Whoever types may be sitting on a train */}
            {conversation instanceof Conversation &&
              state.audible &&
              (state.sound === "silent" || state.input === "text") && (
                <Button
                  size="sm"
                  variant="plain"
                  tone="neutral"
                  onClick={() => conversation.setReplies(state.sound === "silent")}
                >
                  {state.sound === "silent" ? <Volume2 /> : <VolumeX />}
                  {state.sound === "silent" ? "Hear replies" : "Mute replies"}
                </Button>
              )}
            {!meaning.data && (
              <Button
                size="sm"
                variant="plain"
                tone="neutral"
                loading={meaning.isPending}
                onClick={() => {
                  conversation.waitAgain();
                  meaning.mutate();
                }}
              >
                <Languages />
                {meaning.error ? "Try again" : "What does that mean?"}
              </Button>
            )}
          </div>
        )}
        {meaning.error && (
          <Alert tone="danger">
            <AlertDescription>We couldn't translate that line.</AlertDescription>
          </Alert>
        )}
        {state.notice && (
          <Alert tone="warning">
            <AlertDescription>{state.notice}</AlertDescription>
          </Alert>
        )}
      </div>

      <AnimatePresence>
        {helping && (
          <motion.div
            ref={ideas}
            className="scroll-mb-52 md:scroll-mb-4"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.12 } }}
            transition={springs.default}
          >
            <Ideas
              ideas={help.data?.ideas}
              error={help.error}
              onSay={state.input === "text" ? (text) => void conversation.say(text) : undefined}
              onClose={() => help.reset()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <Controls
        state={state}
        conversation={conversation}
        level={level}
        helping={helping}
        monologue={briefing.exam?.kind === "monologue"}
        onHelp={
          talk.kind === "exam"
            ? undefined
            : () => {
                conversation.waitAgain();
                help.mutate();
              }
        }
      />
    </div>
  );
}

/** The words of the scene once more, while it connects. */
function LastLook({ briefing }: { briefing: Talk["briefing"] }) {
  if (!briefing.keyVocab.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <Text variant="headline">You might need</Text>
      <ul className="flex flex-col gap-1">
        {briefing.keyVocab.map((word) => (
          <li key={word} className="flex flex-wrap items-baseline gap-x-3">
            <Text as="span">
              <German text={word} />
            </Text>
            <Text as="span" variant="subhead" tone="secondary">
              {briefing.glosses?.[word]}
            </Text>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Notes({ notes }: { notes: string }) {
  if (!notes) return null;
  return (
    <Text
      variant="subhead"
      tone="secondary"
      className="mt-3 whitespace-pre-line border-t border-separator pt-3"
    >
      {notes}
    </Text>
  );
}

function LeaveButton({
  talk,
  state,
  leave,
}: {
  talk: Talk;
  state: ConversationState;
  leave: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const review = canReview(state.turns);
  const inPerson = talk.briefing.mode === "in-person";
  const action = inPerson ? "Leave" : "Hang up";
  return (
    <>
      <Button
        size="sm"
        variant="tinted"
        tone="danger"
        // Nothing said, nothing to ask about
        onClick={
          review || !state.turns.some((t) => t.role === "learner") ? leave : () => setAsking(true)
        }
      >
        {inPerson ? <Hand aria-hidden /> : <PhoneOff aria-hidden />}
        {review ? "Finish and review" : action}
      </Button>
      <AlertDialog open={asking && !review} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without a review?</AlertDialogTitle>
            <AlertDialogDescription>
              Say a little more to get a review. If you leave now, this conversation doesn't count
              {state.sound === "call" ? ", only its live minutes do." : "."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={leave}>{action}</AlertDialogCancel>
            <AlertDialogAction>Carry on</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Three ways on, for when nothing comes to mind. */
function Ideas({
  ideas,
  error,
  onSay,
  onClose,
}: {
  ideas: { de: string; meaning: string }[] | undefined;
  error: Error | null;
  onSay: ((text: string) => void) | undefined;
  onClose: () => void;
}) {
  return (
    <div className="rounded-card bg-surface p-4 pt-3">
      <div className="flex items-center justify-between">
        <Text variant="headline">You could say</Text>
        <Button size="sm" variant="plain" tone="neutral" icon aria-label="Close" onClick={onClose}>
          <X />
        </Button>
      </div>
      {error && <Text variant="subhead">{messageOf(error)}</Text>}
      {!ideas && !error && (
        <div className="flex flex-col gap-3 py-2" aria-busy>
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      )}
      <ul className="flex flex-col divide-y divide-separator">
        {ideas?.map((idea) => (
          <li key={idea.de} className="flex items-center gap-2 py-2.5">
            <div className="flex min-w-0 flex-1 flex-col">
              <Text lang="de">{idea.de}</Text>
              <Explained variant="caption">{idea.meaning}</Explained>
            </div>
            <SayButton text={idea.de} />
            {onSay && (
              <Button size="sm" variant="tinted" onClick={() => onSay(idea.de)}>
                Say it
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const MIC_TEXT: Record<MicProblem, string> = {
  denied:
    "The microphone is blocked. Allow it in your browser's settings, or carry on by typing. Opened this inside another app? Open it in Safari or Chrome.",
  missing: "No microphone found. You can carry on by typing.",
  unsupported: "This browser can't record. You can carry on by typing.",
};

function Controls({
  state,
  conversation,
  level,
  helping,
  monologue,
  onHelp,
}: {
  state: ConversationState;
  conversation: Talking;
  level: MotionValue<number>;
  helping: boolean;
  monologue: boolean;
  onHelp: (() => void) | undefined;
}) {
  const { turns } = useSettings();
  const byHand = monologue || turns === "button";
  const { phase, input } = state;
  const stuck = useStuck(Boolean(onHelp) && phase === "listening" && !helping, state.turns.length);
  return (
    <div className="sticky bottom-0 -mx-5 flex flex-col gap-3 bg-canvas px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 md:static md:mx-0 md:p-0">
      {state.micProblem && (
        <Alert tone="warning">
          <AlertDescription>{MIC_TEXT[state.micProblem]}</AlertDescription>
        </Alert>
      )}
      {!state.audible && (
        <Text variant="caption" className="text-center">
          This device has no German voice, so they answer in writing.
        </Text>
      )}
      {input === "text" && (
        <TypeBar
          disabled={phase !== "listening"}
          unsent={state.unsent}
          onSend={(t) => conversation.say(t)}
        />
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="flex justify-end gap-1">
          {onHelp && (
            <Button
              size="lg"
              variant="plain"
              tone="neutral"
              className="max-md:px-3.5"
              onClick={onHelp}
              disabled={phase !== "listening" || helping}
            >
              <LifeBuoy />
              <span className="max-md:sr-only">Give me an idea</span>
            </Button>
          )}
        </div>
        {input === "voice" ? (
          <MicButton state={state} conversation={conversation} level={level} byHand={byHand} />
        ) : phase === "speaking" && state.sound === "device" ? (
          <Button
            size="lg"
            variant="tinted"
            tone="neutral"
            onClick={() => conversation.interrupt()}
          >
            <Hand />
            Cut in
          </Button>
        ) : (
          <Button
            size="lg"
            variant="tinted"
            tone="neutral"
            onClick={() => void conversation.setInput("voice")}
          >
            <Mic />
            Speak instead
          </Button>
        )}
        <div className="flex gap-1">
          {input === "voice" && (
            <Tool
              label="Type instead"
              onClick={() => void conversation.setInput("text")}
              disabled={phase === "hearing"}
            >
              <Keyboard />
            </Tool>
          )}
          <TalkSettings
            conversation={conversation}
            monologue={monologue}
            onCall={state.sound === "call"}
          />
        </div>
      </div>
      <div className="flex min-h-9 items-center justify-center">
        {stuck && onHelp ? (
          <Button size="sm" variant="tinted" onClick={onHelp}>
            Need an idea?
          </Button>
        ) : (
          <Text variant="subhead" tone="secondary" className="text-center" role="status">
            {hint(state, byHand)}
          </Text>
        )}
      </div>
    </div>
  );
}

const STUCK_AFTER = 8000;

/** True once it's been the learner's turn for a while and nothing has come. */
function useStuck(waiting: boolean, line: number) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setStuck(true), STUCK_AFTER);
    return () => {
      clearTimeout(timer);
      setStuck(false);
    };
  }, [waiting, line]);
  return stuck;
}

function hint(state: ConversationState, byHand: boolean): string {
  const onCall = state.sound === "call" && !byHand;
  if (onCall && state.muted && state.input === "voice") {
    return "Your microphone is off. Tap to turn it on.";
  }
  switch (state.phase) {
    case "speaking":
      // Their first sentence is theirs: the microphone opens after it
      if (onCall && state.turns.length < 2) return "Listen first. Then it's your turn.";
      return onCall ? "Just start talking to cut in" : "Tap to cut in";
    case "thinking":
      if (state.sound === "call") return state.turns.length === 0 ? "Connecting" : "One moment";
      return state.input === "voice" ? "One moment" : "Writing back";
    case "listening":
      if (state.input === "text") return "Your turn";
      return byHand
        ? "Your turn. Tap to start, tap when you're done."
        : "Your turn. Take your time.";
    case "hearing":
      return onCall
        ? "Listening"
        : byHand
          ? "Tap when you're done"
          : "Listening. Tap if you're done.";
    default:
      return "";
  }
}

function Tool({
  label,
  children,
  ...props
}: {
  label: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="lg" variant="plain" tone="neutral" icon aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** The one big button. It shows whose turn it is, and grows with your voice. */
function MicButton({
  state,
  conversation,
  level,
  byHand,
}: {
  state: ConversationState;
  conversation: Talking;
  level: MotionValue<number>;
  byHand: boolean;
}) {
  const { phase, input } = state;
  const loud = useSpring(level, { stiffness: 380, damping: 26 });
  // Not bigger, or it covers the words below
  const scale = useTransform(loud, [0, 1], [1, 1.35], { clamp: true });
  // On a live call both can talk at any time. The button only switches the microphone
  const open = state.sound === "call" && !byHand;
  const yours =
    input === "voice" && (phase === "listening" || phase === "hearing") && !(open && state.muted);
  const label = open
    ? state.muted
      ? "Turn the microphone on"
      : "Turn the microphone off"
    : phase === "speaking"
      ? "Cut in"
      : byHand && phase === "listening"
        ? "Start speaking"
        : phase === "hearing"
          ? "Done speaking"
          : phase === "thinking"
            ? "One moment"
            : "The microphone is on";
  return (
    <div className="relative flex size-20 items-center justify-center">
      <motion.span
        aria-hidden
        style={{ scale }}
        className={cn("absolute inset-0 rounded-full bg-accent-soft", !yours && "opacity-0")}
      />
      {phase === "thinking" && (
        <motion.span
          aria-hidden
          className="absolute -inset-1 rounded-full border-3 border-separator border-t-accent"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        />
      )}
      <button
        type="button"
        aria-label={label}
        disabled={
          open
            ? input === "text"
            : phase === "thinking" ||
              (input === "text" && phase !== "speaking") ||
              (phase === "listening" && !byHand)
        }
        onClick={() => {
          if (open) conversation.toggleTalking();
          else if (phase === "speaking") conversation.interrupt();
          else conversation.toggleTalking();
        }}
        className={cn(
          "relative flex size-18 items-center justify-center rounded-full [&_svg]:size-7",
          yours
            ? "bg-accent text-accent-foreground"
            : "bg-surface text-ink-secondary disabled:text-ink-tertiary",
          focusRing,
          pressable,
        )}
      >
        {open ? (
          state.muted ? (
            <MicOff />
          ) : (
            <Mic />
          )
        ) : phase === "speaking" ? (
          <Hand />
        ) : phase === "hearing" ? (
          <Check />
        ) : (
          <Mic />
        )}
      </button>
    </div>
  );
}

function TypeBar({
  disabled,
  unsent,
  onSend,
}: {
  disabled: boolean;
  unsent: string;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (unsent) setText((now) => now || unsent);
  }, [unsent]);
  useEffect(() => ref.current?.focus(), []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || disabled) return;
    onSend(text.trim());
    setText("");
    ref.current?.focus();
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <Field id="talk-text" className="flex-1" size="lg">
        <Input
          ref={ref}
          lang="de"
          aria-label="Your answer in German"
          placeholder="Auf Deutsch …"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={1500}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" icon aria-label="Send" disabled={disabled || !text.trim()}>
        <SendHorizontal />
      </Button>
    </form>
  );
}

const PATIENCE = [
  { value: "1", label: "Short pauses" },
  { value: "1.6", label: "Normal pauses" },
  { value: "2.6", label: "Long pauses" },
  { value: "4", label: "Very long pauses" },
];

function TalkSettings({
  conversation,
  monologue,
  onCall,
}: {
  conversation: Talking;
  monologue: boolean;
  onCall: boolean;
}) {
  const { captions, turns, patience } = useSettings();
  return (
    <Popover onOpenChange={(open) => open && conversation.waitAgain()}>
      <PopoverTrigger asChild>
        <Button size="lg" variant="plain" tone="neutral" icon aria-label="Conversation settings">
          <SlidersHorizontal />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 flex-col gap-4 p-4">
        <SwitchRow
          id="talk-captions"
          label="Captions"
          hint="Off: listen first, tap to read."
          icon={captions === "on" ? <Captions /> : <CaptionsOff />}
          checked={captions === "on"}
          onChange={(on) => settings.set({ captions: on ? "on" : "tap" })}
        />
        {!monologue && (
          <SwitchRow
            id="talk-hands-free"
            label="Hands-free"
            hint="Off: tap when you start and when you're done."
            icon={<Rabbit />}
            checked={turns === "auto"}
            onChange={(on) => {
              settings.set({ turns: on ? "auto" : "button" });
              conversation.turnsEnd = on ? "auto" : "button";
            }}
          />
        )}
        {!monologue && turns === "auto" && (
          <Field
            label="Wait for me through"
            id="talk-patience"
            {...(onCall && { hint: "From your next call on." })}
          >
            <Select
              value={String(patience)}
              onValueChange={(value) => {
                settings.set({ patience: Number(value) });
                conversation.patience = Number(value);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PATIENCE.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      </PopoverContent>
    </Popover>
  );
}

function SwitchRow({
  id,
  label,
  hint: text,
  icon,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  icon: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-3 [&_svg]:size-5">
      <span aria-hidden className="text-ink-secondary">
        {icon}
      </span>
      <span className="flex flex-1 flex-col">
        <Text as="span" variant="headline">
          {label}
        </Text>
        <Text as="span" variant="caption">
          {text}
        </Text>
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

/* ── after ──────────────────────────────────────────────────────────────── */

/** The review takes about a quarter of a minute. Your own sentences pass by while it's written. */
function Reviewing({
  turns,
  saved,
  error,
  retry,
  anyway,
}: {
  turns: ConversationState["turns"];
  saved: boolean;
  error: Error | null;
  retry: () => void;
  /** Without the answers that don't get through. */
  anyway: () => void;
}) {
  const mine = turns.filter((t) => t.role === "learner");
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (mine.length < 2) return;
    const timer = setInterval(() => setAt((i) => (i + 1) % mine.length), 2600);
    return () => clearInterval(timer);
  }, [mine.length]);
  const review = canReview(turns);
  if (error) {
    return (
      <div className="m-auto flex max-w-md flex-col gap-4 p-8">
        <Text variant="title-2">
          {!saved
            ? "Some of your answers aren't saved yet. Keep this page open and try again."
            : review
              ? "Your conversation is saved. Only the review didn't work."
              : "We couldn't close the conversation."}
        </Text>
        <LoadError error={error} retry={retry} />
        {!saved && (
          <Button variant="tinted" tone="neutral" className="self-start" onClick={anyway}>
            Continue without them
          </Button>
        )}
      </div>
    );
  }
  return (
    <div
      className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6 md:p-10"
      aria-busy
    >
      <Shapes />
      <div className="flex flex-col gap-1">
        {review && <Text variant="title-1">That was you, in German.</Text>}
        <Text
          variant={review ? "body" : "title-2"}
          tone={review ? "secondary" : "default"}
          role="status"
        >
          {!review
            ? "Closing the conversation…"
            : saved
              ? "Saved. Now we're checking your German."
              : "Saving your answers…"}
        </Text>
      </div>
      <div className="relative min-h-24">
        <AnimatePresence mode="wait">
          {mine[at] && (
            <motion.p
              key={at}
              lang="de"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className={cn(
                textVariants({ variant: "title-2" }),
                "line-clamp-4 border-l-4 border-das pl-4",
              )}
            >
              {mine[at].text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** The three shapes, sorting themselves. */
export function Shapes({ className }: { className?: string }) {
  const [order, setOrder] = useState(["m", "f", "n"]);
  useEffect(() => {
    const timer = setInterval(() => setOrder(([a, b, c]) => [b!, c!, a!]), 900);
    return () => clearInterval(timer);
  }, []);
  return (
    <div aria-hidden className={cn("flex gap-3", className)}>
      {order.map((shape) => (
        <motion.svg
          key={shape}
          layout
          transition={springs.momentum}
          viewBox="0 0 24 24"
          className="size-10"
        >
          {shape === "m" && <circle cx="12" cy="12" r="12" className="fill-der" />}
          {shape === "f" && <rect x="1" y="1" width="22" height="22" className="fill-die" />}
          {shape === "n" && <path d="M12 0.8 24 23H0Z" className="fill-das" />}
        </motion.svg>
      ))}
    </div>
  );
}
