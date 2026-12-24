/**
 * Saying one of these ends the conversation, so the characters keep them for
 * the end. "bis morgen" only counts on its own: "Ich brauche es bis morgen"
 * isn't a goodbye, and neither is "Ich hatte einen schönen Tag".
 */
const GOODBYE =
  /(auf wieder(sehen|hören|schauen)|wiederschauen|wiederhören|tschüss?i?|tschau|ciao|mach'?s gut|\b(good)?bye)[^?]{0,40}$/i;
const DAY =
  "(nächste woche|zum nächsten mal|nachher|(mon|diens|donners|frei|sams|sonn)tag|mittwoch)";
const UNTIL =
  /(^|[.!?,–—]\s*)((also|okay|ok|gut|danke|dann)[ ,]+)*bis (dann|bald|gleich|nachher|morgen|später)( dann)?(, (meine? )?[\p{L}-]+)?[.!…,\s]*$/iu;
/** "Super, dann bis Montag!", but not the bare "Bis Montag." that answers "Until when?" */
const UNTIL_DAY = new RegExp(
  `\\b(danke|dank|super|okay|ok|gut|klar|spaß|perfekt|prima|toll)( (schön|sehr|ihnen|dir|euch))?[ ,!]+((und|dann|also)[ ,]+)*bis ${DAY}[.!…\\s]*$`,
  "i",
);
const VERB =
  "\\b(habe?|hast|bin|bist|ist|sind|war|kann|können|muss|müssen|soll|darf|will|möchte|brauche|warte|bleibe|geht|gehe|zahle|arbeite)\\b";
/** "Dann bis Samstag um acht vor dem Kino!", but not "Dann bis Montag bin ich im Urlaub" */
const THEN_UNTIL = new RegExp(
  `(^|[.!?,–—]\\s*)(also )?dann bis ${DAY}((, [a-zäöüß-]+)?[.!,…\\s]*$|,? (und|um|vor|am|im|in|an|auf|bei|beim|gegen|ab|früh|vormittag|mittag|nachmittag|abend|dann)\\b(?!.*${VERB})[^.?]{0,40}[.…\\s]*$)`,
  "i",
);
/** What may stand before a wish. "Wir planen ein schönes Wochenende" tells, it doesn't wish. */
const BEFORE =
  "((und|dann|ja|na|also|gut|okay|ok|super|prima|danke|dankeschön|vielen dank|danke (schön|sehr)|ebenfalls|gleichfalls|auch|noch|(ich |wir )?wünschen?( ich| wir)?|ihnen|dir|euch|allen|ihr|ihre?|beiden|haben sie|habt?|so)[ ,]+)*";
const WISH = new RegExp(
  `^${BEFORE}((einen )?schönen (tag|abend|feierabend|urlaub|nachmittag)|(ein )?schönes wochenende|gute nacht)([ ,]+(noch|auch|ihnen|dir|euch|zusammen))*(, [\\p{L}-]+( [\\p{L}-]+)?)?[.!…\\s]*$`,
  "iu",
);
/** "Vielen Dank für Ihren Anruf, einen schönen Tag noch!", but not "Ein gutes Essen, einen schönen Abend". */
const POLITE =
  /^((ja|nein|na|also|oh|ach|und)[ ,]+)*(danke|dankeschön|(vielen|herzlichen|besten) dank|gerne?|sehr gerne?|alles|klar|perfekt|super|prima|toll|wunderbar|kein problem|in ordnung|okay|ok|gut|schon gut|bitte|dann|bis)(?![\p{L}])/iu;

export function saysGoodbye(text: string): boolean {
  const said = text.trim();
  if ([GOODBYE, UNTIL, UNTIL_DAY, THEN_UNTIL].some((way) => way.test(said))) return true;
  const last = said.split(/(?<=[.!?…–—])\s+/).at(-1) ?? "";
  if (WISH.test(last)) return true;
  const parts = last.split(/,\s*/);
  return parts.some((_, i) => i > 0 && POLITE.test(last) && WISH.test(parts.slice(i).join(", ")));
}
