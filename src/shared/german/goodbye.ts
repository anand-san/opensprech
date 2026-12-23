/**
 * Saying one of these ends the conversation, so the characters keep them for
 * the end. "bis morgen" only counts on its own: "Ich brauche es bis morgen"
 * isn't a goodbye.
 */
const GOODBYE =
  /(auf wieder(sehen|hören|schauen)|wiederschauen|wiederhören|tschüss?i?|tschau|ciao|mach'?s gut|schönen (tag|abend) noch|(^|[.!?,]\s*)((also|okay|ok|gut|danke|dann)[ ,]+)*bis (dann|bald|morgen|später))[^?]{0,40}$/i;

export function saysGoodbye(text: string): boolean {
  return GOODBYE.test(text.trim());
}
