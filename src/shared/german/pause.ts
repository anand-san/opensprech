/**
 * Whoever looks for a word pauses, and the machine that writes along takes
 * every pause for the end of a sentence: "Ich. War noch nie bei Ihnen." Here
 * the pieces become one sentence again. A full stop too many is ugly; a wrong
 * join puts words into somebody's mouth. So it takes two things: German can't
 * end a sentence where the first piece stops, and the next doesn't start one.
 */

const list = (words: string) => new Set(words.split(/\s+/).filter(Boolean));

const CONJUNCTIONS = list(
  "und weil dass wenn sondern ob bevor nachdem falls während solange sobald",
);
/** With a noun still to come. "Am", "zum" and the like can't be half of a verb, as "mit" can. */
const PREPOSITIONS = list("am im zum zur beim vom ins ans aufs für von seit wegen trotz");
/** Could end a sentence ("Ich komme mit."), but not as all there is of one. */
const ALONE = list("aber oder denn mit in nach um vor bei bis über unter gegen ohne");
/** A question that starts with its verb. */
const VERB_ALONE = list(
  "kann können könnte könnten muss müssen darf dürfen soll ist sind hat gibt",
);

/** What people put in front while they think. */
const FILLERS = list(
  `ja nein und aber also okay ok gut dann äh ähm hm naja hallo hi hey moin guten tag morgen abend
   entschuldigung`,
);

const WHO: Record<string, { verbs: Set<string>; not: Set<string> }> = {
  ich: {
    verbs: list(
      `bin war habe hab hatte hätte kann konnte könnte will wollte muss musste soll sollte darf
       durfte mag möchte weiß wusste werde würde wurde wäre brauche nehme zahle bezahle wohne heiße
       komme kam gehe ging fahre fuhr arbeite rufe suche finde fand glaube denke dachte verstehe
       spreche sprach lerne esse trinke mache machte schreibe schicke melde bekomme bekam kenne
       bleibe blieb sehe sah höre hörte freue interessiere bringe hole kaufe kaufte sage sagte
       helfe treffe versuche wünsche schaue lese spiele stehe sitze liege lebe gebe`,
    ),
    // "Kann ich bitte …": that's a question
    not: list("ich"),
  },
  wir: {
    verbs: list(
      `sind waren haben hatten hätten können konnten könnten wollen wollten müssen mussten sollen
       sollten dürfen möchten werden würden wären brauchen nehmen wohnen kommen gehen fahren
       arbeiten suchen finden machen treffen bleiben bringen kaufen sehen leben trinken`,
    ),
    not: list("wir sie ihr"),
  },
  das: {
    verbs: list(
      `ist war wäre sind hat hatte kann konnte muss soll wird würde geht ging passt kostet stimmt
       klingt macht reicht heißt funktioniert schmeckt tut dauert steht liegt fehlt hört sieht`,
    ),
    not: list("das es"),
  },
};

/** Whoever says these starts something new. */
const NEW = list(
  `danke dankeschön bitte ja nein doch ok okay gut äh ähm hallo guten entschuldigung entschuldigen
   moment tschüss tschüs leider also genau stimmt super alles vielen schönen warte warten
   können kann könnte könnten haben hat habe hätten ist sind war gibt geht passt reicht macht muss
   müssen darf dürfen soll sollen möchten nehmen wollen wissen sagen kennen kostet
   was wie wo wann warum wer wohin woher welche welcher welches wieso oh ach na hm hmm naja`,
);
const NEW_PHRASE =
  /^(in ordnung|auf wieder|bis (gleich|dann|morgen|später|bald|nachher)|(einen|kleinen) moment|(in|bei|aus|an|auf|zu|für|mit|von) welche|(das|die|der|es) (ist|sind|war|geht|passt|reicht|kostet|macht|stimmt|dauert|wars?|wär)\b)/;
const PRONOUNS = list("ich du er sie es wir ihr man");

/** What the opening still needs, by how it starts. */
const THING = /^(\d+|zwei|drei|vier|fünf|(ein|kein|mein)(e|en)?|den|das|die)$/;
const PLACE = /^(aus|in|im|bei|beim|als|auf|am)$/;
const OPENINGS: [so: RegExp, next?: RegExp][] = [
  [/\b(ich möchte( gerne?)?|ich hätte gerne?|ich würde gerne?|ich heiße)$/],
  [/\bmein (name|vorname|nachname) ist$/],
  [/\bmeine (nummer|telefonnummer|handynummer|kundennummer|adresse|postleitzahl|hausnummer) ist$/],
  [/\bich (nehme|brauche|suche|hätte)$/, THING],
  // Not "Das nehme ich": that's complete
  [
    /^((ja|gut|ok|okay|also|und|äh|ähm)[, ]+)*(dann|heute|jetzt) (nehme|brauche|möchte|hätte) ich( gerne?)?$/,
    THING,
  ],
  [/\bich (komme|arbeite|wohne|lebe|studiere|bin|war)( gestern| heute)?$/, PLACE],
  [/\b(zahle|bezahle|zahlen|bezahlen|spreche|sprechen|rede|telefoniere) mit$/],
  [/\b(komme aus|(wohne|lebe|arbeite|studiere) in|arbeite bei|(fahre|fliege) nach|warte auf)$/],
  [/\b((es geht|es handelt sich) um|frage zu)$/],
];
/** An article waits for its noun. Not after a verb: "Ich brauche das" is complete, and so is "Ich nehme eine". */
const ARTICLE =
  /\b((für|in|mit|von|auf|an|bei|zu|aus|nach|vor|seit|wegen) (der|die|den|dem|das|(ein|mein)(e|en|em|er)?)|(und|oder) (ein|mein)(e|en)?|(noch|auch|möchte|nehme|brauche|gerne?) (ein|mein))$/;
/** After "weil ich" the verb is still to come. */
const CLAUSE =
  /\b(weil|dass|wenn|ob|obwohl) (ich|du|er|sie|es|wir|ihr|man|der|die|das|den|dem|(ein|kein|mein|dein|sein|unser)(e|en|em|er)?)$/;
/** "…, weil meine Heizung. Kaputt ist.": the clause waits for its verb, and the next piece ends with one. */
const WAITING =
  /\b(weil|dass|wenn|ob|obwohl) ((der|die|das|den|dem|(ein|mein|unser|kein)(e|en)?) )?[\p{L}-]+$/u;
/** "…, weil morgen. Feiertag ist.": what follows may be a noun. */
const NO_NOUN_YET = / (weil|dass|wenn|ob|obwohl) (heute|morgen|jetzt|bald|hier|dort)$/;
const VERB_LAST =
  /^(?!(ich|du|er|sie|es|wir|ihr|man|das|der|die|und|aber|dann|ja|nein) )[^,]* (ist|sind|war|waren|hat|habe|haben|hatte|bin|kann|können|muss|müssen|will|wollen|soll|darf|möchte|geht|kommt|funktioniert|wird|gibt|brauche|braucht)[.!]*$/;
/** How much of something, so that "2." isn't the second. */
const COUNTING = /\b(möchte|nehme|brauche|hätte)( ich)?( gerne?)? \d+$/;
const NOT_COUNTED = list(
  `januar februar märz april mai juni juli august september oktober november dezember montag
   dienstag mittwoch donnerstag freitag samstag sonntag stock etage klasse ampel haltestelle mal
   seite termin versuch woche tür reihe platz gleis straße`,
);

/** Written small inside a sentence. Not "sie" and "ihnen": those may be polite. */
const SMALL = list(
  `ich du er es wir man mich mir dich dir uns der die das den dem des ein eine einen einem einer kein
   keine keinen keinem keiner mein meine meinen meinem meiner nicht noch auch nur schon sehr so zu
   zum zur morgen mit in im an am auf aus bei beim bis für von vom nach seit vor über unter um ohne gegen
   wegen und oder aber weil dass wenn dann da hier dort jetzt heute gestern gern gerne vielleicht
   danach immer was wie wo wann warum wer zwei drei vier fünf sechs sieben acht neun zehn krank`,
);

/** What may follow a place or a time that only goes on: "in Berlin und Potsdam", "am Montag um acht". */
const ALONG = list(
  `in im am um an auf bei beim mit ohne und oder als aus von vom für seit nach vor ab bis zu zum zur
   gegen neben der die des den dem nicht auch noch schon nur hier dort dann heute morgen jetzt immer
   ganz sehr geboren aufgewachsen angemeldet uhr früh vormittag mittag nachmittag abend übermorgen
   bitte jeden jede jedes dringend leider allein direkt eigentlich`,
);
/**
 * "Am Bahnhof ist Stau", "in Berlin wohne ich": a sentence of its own, with its own verb.
 * After "ich möchte" the verb at the end belongs to the first piece: "Einen Termin machen".
 */
function standsAlone(next: string, wants: boolean): boolean {
  // "Eine Wohnung, die ruhig ist": that verb is the flat's
  const main = next.split(/[,;]/)[0]!.replace(/[.!?…]+$/, "");
  const all = main.split(/\s+/);
  const verb = all.slice(1).some((word, i) => {
    const after = small(all[i + 2] ?? "");
    if (wants && (!after || (word.endsWith("en") && !PRONOUNS.has(after)))) return false;
    if (PRONOUNS.has(after) && /^\p{Ll}/u.test(word) && !ALONG.has(word)) return true;
    return Object.values(WHO).some(({ verbs }) => verbs.has(word)) || VERB_ALONE.has(word);
  });
  const follows = /^\S+ (?:\p{Ll}+ ){0,2}[\p{Lu}\d][\p{L}\d-]* (\p{Ll}+)/u.exec(main)?.[1];
  if (verb || follows === undefined || ALONG.has(follows)) return verb;
  // "Der Zug fährt um acht", but not "einen Kaffee sofort"
  return !wants || (/^\p{Lu}\S* \p{Lu}/u.test(main) && FINITE.test(follows));
}

const FINITE = /^(?!sofort|komplett|bunt|direkt|insgesamt).{2,}t$/;

const HOW =
  /^(oft|viele?|lange|teuer|spät|weit|groß|hoch|alt) (muss|kostet|kosten|dauert|ist|sind|kann|soll|darf|brauche|haben) (?!.*\b(nicht|kein))/;

const AROUND_THINGS =
  /^(\d+|zwei|drei|vier|fünf|sechs|ein(e|en|em|er)?|(mein|unser)(e|en|em|er)?|der|die|das|den|dem|in|im|am|um|auf|aus|bei|beim|mit|ohne|für|von|vom|nach|zu|zum|zur|und|oder|bitte|gerne?)$/;
const ALONE_OR_NEW = list(
  "nee nö tschau ciao servus moin hi hey schade perfekt klar quatsch achtung stopp mein",
);
/** After "…" a piece without a verb belongs to it: "Mein Sohn hat … Fieber." */
function onlyThings(next: string): boolean {
  const words = next.replace(/[.!…]+$/, "").split(/[\s,]+/);
  const first = small(words[0]!);
  if (/[?]$/.test(next) || NEW.has(first) || PRONOUNS.has(first)) return false;
  if (words.length === 1)
    return !ALONE_OR_NEW.has(first) && /^\p{Lu}/u.test(next) && !SMALL.has(first);
  if (/^mein name\b/i.test(next)) return false;
  return words.every((word, i) => {
    if (AROUND_THINGS.test(word.toLowerCase())) return true;
    if (/^\p{Lu}/u.test(word)) return i > 0 || !/(e|en|t)$/.test(word);
    // "eine neue Jacke"
    return /e[nmrs]?$/.test(word) && /^\p{Lu}/u.test(words[i + 1] ?? "");
  });
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const small = (word: string) => word.toLowerCase().replace(/[^\p{L}\d]+$/u, "");

/** How the first piece ends, and whether German could stop there. null: it could. */
function opening(piece: string, next: string): "verb" | "rest" | "again" | null {
  const words = piece.split(/[\s,]+/);
  const last = words.at(-1)!;
  const ahead = words.at(-2) ?? "";
  const alone = words.slice(0, -1).every((word) => FILLERS.has(word));
  const [follows = "", then = ""] = next.split(/\s+/).map(small);
  const more = next.includes(" ");
  // "Ja, mit." is an answer
  const answers = /^(ja|nein|gut|okay?)\b/.test(piece);

  // Said twice while thinking: "und ich. Ich bringe …"
  const pair = CONJUNCTIONS.has(ahead) && (last === "ich" || last === "wir");
  if (more && follows === last && (pair || CONJUNCTIONS.has(last) || PREPOSITIONS.has(last))) {
    return "again";
  }
  const who = alone ? WHO[last] : undefined;
  if (who) {
    const asked = last === "das" && next.endsWith("?");
    return who.verbs.has(follows) && !who.not.has(then) && !asked ? "verb" : null;
  }

  // "Und. Was kostet das?" goes on, "Und. Danke." doesn't
  const asks = /^(was|wie|wo|wann|warum|wer|haben|können|kann|ist|sind|gibt)$/.test(follows);
  if (last === "und" || (alone && /^(aber|oder|denn)$/.test(last))) {
    return NEW.has(follows) && !asks ? null : "rest";
  }
  if (NEW_PHRASE.test(next.toLowerCase())) return null;
  if (CONJUNCTIONS.has(last)) return ahead === "und" || NEW.has(follows) ? null : "rest";
  if (CLAUSE.test(piece)) return NEW.has(follows) && !asks ? null : "rest";
  if (NEW.has(follows)) return null;
  if (WAITING.test(piece) && VERB_LAST.test(next.toLowerCase())) {
    return NO_NOUN_YET.test(piece) ? "rest" : "verb";
  }
  if (words.length === 1 && VERB_ALONE.has(last)) return "rest";
  if (PREPOSITIONS.has(last) || (alone && !answers && ALONE.has(last))) {
    return PRONOUNS.has(follows) && more ? null : "rest";
  }
  if (ARTICLE.test(piece)) return SMALL.has(follows) || PRONOUNS.has(follows) ? null : "rest";
  // Starting again isn't going on: "Ich möchte. Ich hätte gern …"
  if (PRONOUNS.has(follows)) return null;
  if (standsAlone(next, /\b(möchte|würde)\b/.test(piece))) return null;
  return OPENINGS.some(([so, wants]) => so.test(piece) && (wants?.test(follows) ?? true))
    ? "rest"
    : null;
}

/** "Ich möchte …": the machine heard in the voice that more was to come. */
const TRAILS_OFF = /\s*(\.{3}|…)$/;

/** Verbs that wait at the end: "Kann ich auch einen Kaffee. Haben?" */
const INFINITIVE = list(
  `haben machen kommen gehen nehmen zahlen bezahlen bekommen sprechen reden buchen bestellen
   abholen holen kaufen bringen schicken anrufen warten bleiben sehen helfen arbeiten wohnen
   anmelden abmelden ändern verschieben absagen reservieren wechseln umtauschen zurückgeben
   unterschreiben ausfüllen parken mitnehmen mitbringen lernen hören`,
);
const NEEDS_ONE =
  /\b(kann|können|könnten?|möchten?|will|wollen|muss|müssen|darf|dürfen|soll|sollen|würden?)\b/;
/** It has its verb already: "Ich möchte pünktlich sein." */
const HAS_ONE = /(^|\s)(\p{Ll}+(eln|ern)|sein|tun)$/u;
/** They never begin anything on their own, unless they answer a question. */
const DEPENDS = list("weil dass obwohl sondern");
/** Nothing that goes on: "Danke. Bitte.", "Alles klar. Weil ich noch eine Frage habe …" */
const COMPLETE =
  /^((ja|nein|okay?|gut|genau|alles klar|vielen|danke|bitte|tschüss|hallo|guten?|entschuldigung|auf wieder)\b|(ich (heiße|verstehe)|hier (ist|spricht)|mein name)\b)/i;
const ASKS_FOR = /\b(möchten?|hätten?|nehmen?|brauchen?|bekommen?|kann|können|könnten?)\b/i;

/** What belongs to the sentence before, whatever that one's end looked like. */
function leftover(before: string, next: string): string | null {
  const [, open, end] = /^(.*[^.!?…\s])\s*([.?!])$/su.exec(before) ?? [];
  if (!open) return null;
  const last = open.split(/[.!?…]\s+/).at(-1)!;
  const words = small(next);
  if (COMPLETE.test(last)) return null;
  // "Bitte?" alone also means "Pardon?"
  if (words === "bitte" && !/\bbitte\b/i.test(last)) {
    return !next.endsWith("?") || ASKS_FOR.test(last) ? `${open}, bitte${end}` : null;
  }
  const has = HAS_ONE.test(last) || last.split(/[\s,]+/).some((word) => INFINITIVE.has(word));
  if (end === "." && INFINITIVE.has(words) && NEEDS_ONE.test(last.toLowerCase()) && !has) {
    return `${open} ${lower(next)}`;
  }
  const [first = "", second] = next.split(/\s+/);
  const word = small(first);
  const depends =
    DEPENDS.has(word) && (word !== "sondern" || /\b(nicht|kein\p{L}*)\b/iu.test(last));
  return end === "." && second && depends && last.includes(" ") && !next.endsWith("?")
    ? `${open}, ${lower(next)}`
    : null;
}

/**
 * The learner's words before and after a pause, as one text. Where it isn't
 * certain that the sentence went on, the full stop stays.
 */
export function overPause(before: string, next: string): string {
  if (!before || !next) return before || next;
  const trailsOff = TRAILS_OFF.test(before);
  const apart = `${before.replace(TRAILS_OFF, " …").trim()} ${next}`;
  const left = leftover(before, next);
  if (left) return left;
  if (/(^|[.!?]\s)wie[?.]$/i.test(before) && HOW.test(next.toLowerCase())) {
    return `${before.slice(0, -1)} ${lower(next)}`;
  }
  if (!trailsOff && !/[^.]\.$/.test(before)) return apart;
  const open = trailsOff ? before.replace(TRAILS_OFF, "") : before.slice(0, -1);
  if (!open) return apart;
  const piece = small(open.split(/[.!?…]\s+/).at(-1)!);
  const [first = "", second = ""] = next.split(/\s+/);
  const countable = (word: string) =>
    /^\p{Lu}/u.test(word) && ![NOT_COUNTED, NEW, SMALL, PRONOUNS].some((s) => s.has(small(word)));

  // "Ich möchte 2. Franzbrötchen." A date keeps its full stop: "am 3. Mai"
  if (/\d$/.test(piece)) {
    return COUNTING.test(piece) && countable(first) ? `${open} ${next}` : apart;
  }
  const goesOn =
    opening(piece, next) ?? (trailsOff && !FILLERS.has(piece) && onlyThings(next) ? "rest" : null);
  if (!goesOn) return apart;
  if (goesOn === "again") return `${open} ${next.slice(first.length + 1)}`;
  const counts = /^\d+\.$/.test(first) && COUNTING.test(`${piece} ${first.slice(0, -1)}`);
  const rest = counts && countable(second) ? next.replace(".", "") : next;
  return `${open} ${goesOn === "verb" || SMALL.has(small(first)) ? lower(rest) : rest}`;
}
