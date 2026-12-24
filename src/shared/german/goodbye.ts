/**
 * Saying one of these ends the conversation, so the characters keep them for
 * the end. "bis morgen" only counts on its own: "Ich brauche es bis morgen"
 * isn't a goodbye, and neither is "Ich hatte einen schönen Tag".
 */
const GOODBYE =
  /(auf wieder(sehen|hören|schauen)|wiederschauen|wiederhören|tschüss?i?|tschau|ciao|mach'?s gut)[^?]{0,40}$/i;
const UNTIL =
  /(^|[.!?,–—]\s*)((also|okay|ok|gut|danke|dann)[ ,]+)*bis (dann|bald|morgen|später)(, [\p{L}-]+)?[.!…,\s]*$/iu;
/** "Super, dann bis Montag!", but not the bare "Bis Montag." that answers "Until when?" */
const UNTIL_DAY =
  /\b(danke|dank|super|okay|ok|gut|klar|spaß|perfekt|prima|toll)[ ,!]+((und|dann|also)[ ,]+)*bis (nächste woche|zum nächsten mal|nachher|(mon|diens|donners|frei|sams|sonn)tag|mittwoch)[.!…\s]*$/i;
const WISH =
  /(^|[.!?,–—]\s*|\bwünsche? )((danke|vielen dank|und|dann|noch|ihnen|dir|euch|auch) )*((einen )?schönen (tag|abend|feierabend|urlaub)|(ein )?schönes wochenende|gute nacht)( noch)?[.!…\s]*$/i;

export function saysGoodbye(text: string): boolean {
  return [GOODBYE, UNTIL, UNTIL_DAY, WISH].some((way) => way.test(text.trim()));
}
