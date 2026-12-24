/**
 * Whoever looks for a word pauses, and the machine that writes along takes
 * every pause for the end of a sentence: "Ich. War noch nie bei Ihnen." Here
 * the pieces become one sentence again, but only where German can't end one.
 */

const list = (words: string) => new Set(words.split(/\s+/).filter(Boolean));

/** Nothing ends with these, whatever came before them. */
const NEVER_LAST = list("und weil dass wenn sondern für von ohne seit wegen");

/** Could end a sentence ("Ich komme mit."), but not as all there is of one. */
const NOT_ALONE = list(
  `mit in im an am auf zu zum zur nach aus um vor bei beim bis über unter gegen aber oder denn ob als
   kann können könnte könnten muss müssen darf dürfen soll sollen ist sind hat haben gibt`,
);

/** What people put in front while they think. */
const FILLERS = list(
  "ja nein und aber also okay ok gut dann äh ähm hm naja doch hallo entschuldigung",
);

const WITH_ICH = list(
  `bin war habe hab hatte hätte kann konnte könnte will wollte muss musste soll sollte darf durfte
   mag möchte weiß wusste werde würde wurde wäre brauche nehme zahle bezahle wohne heiße komme kam
   gehe ging fahre fuhr arbeite rufe suche finde fand glaube denke dachte meine verstehe spreche
   sprach lerne esse trinke mache machte warte schreibe schicke melde bekomme bekam kenne bleibe
   blieb sehe sah höre hörte freue interessiere bringe hole kaufe kaufte sage sagte frage helfe
   treffe versuche wünsche schaue lese spiele stehe sitze liege lebe gebe habs`,
);
const WITH_WIR = list(
  `sind waren haben hatten hätten können konnten könnten wollen wollten müssen mussten sollen
   sollten dürfen möchten werden würden wären brauchen nehmen wohnen kommen gehen fahren arbeiten
   suchen finden machen treffen bleiben bringen kaufen sehen leben warten essen trinken`,
);
const WITH_DAS = list(
  `ist war wäre sind hat hatte kann konnte muss soll wird würde geht ging passt kostet stimmt klingt
   macht reicht heißt funktioniert schmeckt tut gibt dauert kommt steht liegt fehlt hört sieht`,
);
const WHO: Record<string, Set<string>> = {
  ich: WITH_ICH,
  wir: WITH_WIR,
  das: WITH_DAS,
  es: WITH_DAS,
};

/** What's still missing, by how it has to start. */
const ANYTHING = /^/;
const THING = /^(\d+|zwei|drei|vier|fünf|(ein|kein|mein)(e|en)?|den|das|die)$/;
const OPENINGS: [so: RegExp, next: RegExp][] = [
  [/\b(ich möchte|ich hätte gerne?|ich würde gerne?|ich heiße|mein name ist)$/, ANYTHING],
  [/\b(nehme|brauche|suche|möchte|hätte) ich( gerne?)?$/, THING],
  [/\b(und|oder) (ein|eine|einen)$|\b(noch|auch|möchte|nehme|brauche|gerne?) ein$/, ANYTHING],
  [/\b(zahle|bezahle|zahlen|bezahlen|spreche|sprechen|rede|telefoniere) mit$/, ANYTHING],
  [/\bich (komme|arbeite|wohne|lebe|studiere)$/, /^(aus|in|im|bei|beim|als)$/],
  [
    /\b(weil|dass|wenn|für|in|mit|von|auf|an|bei) (der|die|das|den|dem|(ein|mein)(e|en|em|er)?)$/,
    ANYTHING,
  ],
];
const waits = (piece: string, follows: string) =>
  OPENINGS.some(([so, next]) => so.test(piece) && next.test(follows));

/** Written small inside a sentence. Not "sie" and "ihnen": those may be polite. */
const SMALL = list(
  `ich du er es wir man mich mir dich dir uns der die das den dem des ein eine einen einem einer kein
   keine keinen keinem keiner mein meine meinen meinem meiner nicht noch auch nur schon sehr so zu
   zum zur mit in im an am auf aus bei beim bis für von vom nach seit vor über unter um ohne gegen
   wegen und oder aber weil dass wenn dann da hier dort jetzt heute gestern gern gerne vielleicht
   danach immer was wie wo wann warum wer zwei drei vier fünf sechs sieben acht neun zehn`,
);

const MONTHS = list(
  "januar februar märz april mai juni juli august september oktober november dezember",
);

const HOW = list("oft viel viele lange lang teuer spät weit groß hoch alt schnell heißt");

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const small = (word: string) => word.toLowerCase().replace(/[^\p{L}\d]+$/u, "");

/** Something to count, so the number before it isn't a date. */
const isThing = (word: string) =>
  /^\p{L}/u.test(word) && !MONTHS.has(small(word)) && !SMALL.has(small(word));

/**
 * The learner's words before and after a pause, as one text. Where it isn't
 * certain that the sentence went on, the full stop stays.
 */
export function overPause(before: string, next: string): string {
  if (!before || !next) return before || next;
  const apart = `${before} ${next}`;
  const [first = "", ...others] = next.split(/\s+/);
  const follows = small(first);
  if (/(^|[.!?]\s)wie[?.]$/i.test(before) && HOW.has(follows)) {
    return `${before.slice(0, -1)} ${lower(next)}`;
  }
  if (!/[^.]\.$/.test(before)) return apart;
  const open = before.slice(0, -1);
  const piece = small(open.split(/[.!?…]\s+/).at(-1)!);
  const words = piece.split(/[\s,]+/);
  const last = words.at(-1)!;
  const alone = words.slice(0, -1).every((word) => FILLERS.has(word));

  // "Ich möchte. 2. Franzbrötchen." A date keeps its full stop: "am 3. Mai"
  if (/^\d+$/.test(last)) {
    const amount = alone || waits(piece.slice(0, -last.length).trim(), last);
    return amount && isThing(first) ? `${open} ${next}` : apart;
  }
  const never = NEVER_LAST.has(last);
  const unfinished = never || (alone && NOT_ALONE.has(last));
  // Said twice while thinking: "und ich. Ich bringe …"
  const started = last in WHO && (alone || NEVER_LAST.has(words.at(-2)!));
  if (follows === last && others.length && (unfinished || started)) {
    return `${open} ${others.join(" ")}`;
  }
  const verb = alone && WHO[last]?.has(follows);
  // Starting again isn't going on: "Ich möchte. Ich hätte gern …"
  if (!verb && !unfinished && (follows === "ich" || !waits(piece, follows))) return apart;
  const amount = /^\d+\.$/.test(first) && others.length > 0 && isThing(others[0]!);
  const rest = amount ? next.replace(".", "") : next;
  return `${open} ${verb || SMALL.has(follows) ? lower(rest) : rest}`;
}
