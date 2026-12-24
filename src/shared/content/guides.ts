/**
 * What to say, and what they'll say, in a few situations nearly everybody new
 * to Germany gets into. Public pages at /say/…, useful without an account. The
 * build also writes each one as plain HTML, for search engines and previews
 * (scripts/lib/guide-html.ts).
 */
import type { GuideSlug } from "./guide-links.ts";

export interface GuideLine {
  de: string;
  en: string;
  /** What helps to understand it. */
  note?: string;
  /** They say it in English. */
  english?: true;
}

export interface GuidePart {
  title: string;
  text?: string;
  /** hear: what the other person says. say: what you say. */
  lines: ({ hear: GuideLine } | { say: GuideLine })[];
}

export interface Guide {
  slug: GuideSlug;
  title: string;
  /** For search engines and link previews. */
  description: string;
  intro: string;
  parts: GuidePart[];
  /** Something to send, with gaps in square brackets. */
  message?: { title: string; text: string; de: string; en: string };
  goodToKnow: string[];
  /** The scene to practise it in, and the poster next to the title. */
  scene: { id: string; motif: string; action: string; text: string };
}

const say = (de: string, en: string, note?: string) => ({ say: { de, en, ...(note && { note }) } });
const hear = (de: string, en: string, note?: string) => ({
  hear: { de, en, ...(note && { note }) },
});

export const GUIDES: Guide[] = [
  {
    slug: "doctor",
    title: "Calling the doctor in German",
    description:
      "What to say when you book a doctor's appointment by phone in Germany, what they'll ask back, and what to do when you don't understand.",
    intro:
      "Many practices still book by phone. The call takes two minutes and nearly always goes the same way. Say these sentences out loud once before you dial.",
    parts: [
      {
        title: "How you open",
        lines: [
          say(
            "Guten Tag, mein Name ist … Ich hätte gern einen Termin.",
            "Hello, my name is … I'd like an appointment.",
          ),
          say(
            "Ich war noch nie bei Ihnen. Nehmen Sie neue Patienten auf?",
            "I've never been to your practice. Are you taking new patients?",
          ),
        ],
      },
      {
        title: "Saying what's wrong",
        text: "You don't need medical words. Say what hurts and since when.",
        lines: [
          say(
            "Ich habe seit drei Tagen Halsschmerzen und Fieber.",
            "I've had a sore throat and a fever for three days.",
          ),
          say(
            "Mir tut der Rücken weh, und es wird nicht besser.",
            "My back hurts, and it isn't getting better.",
          ),
          say("Ich brauche eine Krankschreibung.", "I need a sick note."),
          say("Es ist dringend. Kann ich heute noch kommen?", "It's urgent. Can I come in today?"),
        ],
      },
      {
        title: "What they'll ask you",
        lines: [
          hear("Worum geht es denn?", "What is it about?"),
          hear("Waren Sie schon einmal bei uns?", "Have you been here before?"),
          hear(
            "Sind Sie gesetzlich oder privat versichert?",
            "Do you have public or private insurance?",
            "Most people have public insurance: „gesetzlich“.",
          ),
          hear("Wie schreibt man Ihren Namen?", "How do you spell your name?"),
          hear(
            "Passt es Ihnen am Donnerstag um halb zehn?",
            "Does Thursday at half past nine work for you?",
            "„Halb zehn“ is 9:30, not 10:30.",
          ),
        ],
      },
      {
        title: "When it doesn't go to plan",
        lines: [
          say(
            "Können Sie mir eine andere Praxis empfehlen?",
            "Can you recommend another practice?",
            "For when they aren't taking new patients, which happens a lot.",
          ),
          say("Haben Sie auch einen früheren Termin?", "Do you have an earlier appointment?"),
          say(
            "Da kann ich leider nicht. Geht es auch an einem anderen Tag?",
            "I'm afraid I can't make it then. Would another day work?",
          ),
          say("Können Sie das bitte langsamer sagen?", "Could you say that more slowly, please?"),
          say("Also am Donnerstag um 9 Uhr 30, richtig?", "So Thursday at 9:30, right?"),
          say(
            "Ich muss meinen Termin leider verschieben.",
            "I'm afraid I have to move my appointment.",
          ),
          say(
            "Vielen Dank. Auf Wiederhören!",
            "Thank you very much. Goodbye!",
            "On the phone it's „Wiederhören“, not „Wiedersehen“.",
          ),
        ],
      },
    ],
    goodToKnow: [
      "Have your insurance card and a pen ready.",
      "In an emergency, call 112. If it can't wait until the practice opens but nobody's life is in danger, call 116 117, the medical on-call service.",
    ],
    scene: {
      id: "hausarzt-neuer-termin",
      motif: "calendar",
      action: "Practise this call",
      text: "You're new in town and need a doctor. The practice picks up, and it isn't quite that easy.",
    },
  },
  {
    slug: "heating",
    title: "Heating broken: calling the landlord in German",
    description:
      "A phone script and a short message in German for reporting broken heating to your landlord, and how to answer when they say it'll take a while.",
    intro:
      "Call first, write afterwards. The call gets somebody moving, and the message shows when you told them. Before you dial, look at the thermometer and think about when you'll be at home.",
    parts: [
      {
        title: "How you open",
        lines: [
          say(
            "Guten Tag, hier ist … aus der Lindenstraße 12, zweiter Stock.",
            "Hello, this is … from Lindenstraße 12, second floor.",
          ),
          say(
            "Meine Heizung ist kaputt. Seit gestern Abend wird sie nicht mehr warm.",
            "My heating is broken. It hasn't been getting warm since last night.",
          ),
          say("In der Wohnung sind es nur noch 15 Grad.", "It's down to 15 degrees in the flat."),
          say("Warmes Wasser habe ich auch nicht.", "I don't have any hot water either."),
        ],
      },
      {
        title: "What they'll say",
        lines: [
          hear(
            "Ist das nur bei Ihnen so oder im ganzen Haus?",
            "Is it only your flat or the whole building?",
          ),
          hear(
            "Haben Sie die Heizkörper schon entlüftet?",
            "Have you bled the radiators?",
            "That means letting the air out with a small key.",
          ),
          hear("Wann sind Sie denn zu Hause?", "When are you at home?"),
          hear(
            "Der Handwerker meldet sich bei Ihnen.",
            "The repair person will get in touch with you.",
          ),
          hear("Das kann aber ein paar Tage dauern.", "It may take a few days, though."),
        ],
      },
      {
        title: "When that isn't good enough",
        lines: [
          say(
            "Ich bin morgen ab 17 Uhr zu Hause. Wann genau kommt jemand?",
            "I'm at home from 5 pm tomorrow. When exactly is somebody coming?",
          ),
          say(
            "So lange kann ich nicht warten. Hier ist es wirklich kalt.",
            "I can't wait that long. It's really cold here.",
          ),
          say(
            "Gibt es einen Notdienst, den ich anrufen kann?",
            "Is there an emergency service I can call?",
          ),
          say(
            "Können Sie mir das bitte kurz per E-Mail bestätigen?",
            "Could you confirm that briefly by email, please?",
          ),
          say(
            "Wenn ich bis morgen nichts höre, melde ich mich wieder.",
            "If I haven't heard anything by tomorrow, I'll get in touch again.",
          ),
        ],
      },
    ],
    message: {
      title: "The message afterwards",
      text: "By email or letter. Keep a copy.",
      de: "Sehr geehrte Damen und Herren,\n\nseit dem [Datum] funktioniert die Heizung in meiner Wohnung nicht. In den Räumen sind es nur noch [15] Grad. Bitte lassen Sie die Heizung bis zum [Datum] reparieren und nennen Sie mir einen Termin.\n\nMit freundlichen Grüßen\n[Name, Adresse]",
      en: "The heating in my flat hasn't worked since [date]. It's only [15] degrees in the rooms. Please have the heating repaired by [date] and give me an appointment.",
    },
    goodToKnow: [
      "What you're entitled to while the heating is off is a question for a tenants' association („Mieterverein“). This page only helps with the German.",
    ],
    scene: {
      id: "hausverwaltung-heizung-kalt",
      motif: "radiator",
      action: "Practise this call",
      text: "It's December and 16 degrees in your flat. The property manager would like to look into it next week.",
    },
  },
  {
    slug: "anmeldung",
    title: "Anmeldung: the German you need at the Bürgeramt",
    description:
      "What the clerk asks when you register your address in Germany, what the words mean, and what to answer.",
    intro:
      "You register your address within two weeks of moving in. It's about ten minutes at a desk, and the questions hardly change. Most of them take one word to answer, if you know what they mean.",
    parts: [
      {
        title: "How you begin",
        lines: [
          say(
            "Guten Tag, ich habe um zehn Uhr einen Termin. Ich möchte mich anmelden.",
            "Hello, I have an appointment at ten. I'd like to register my address.",
          ),
          say(
            "Hier sind mein Pass und die Wohnungsgeberbestätigung.",
            "Here are my passport and the landlord's confirmation.",
            "A form your landlord signs to confirm that you live there.",
          ),
          say("Ich bin am ersten Dezember eingezogen.", "I moved in on the first of December."),
        ],
      },
      {
        title: "What they'll ask you",
        lines: [
          hear("Wo haben Sie vorher gewohnt?", "Where did you live before?"),
          hear(
            "Ist das Ihre einzige Wohnung in Deutschland?",
            "Is this your only home in Germany?",
          ),
          hear(
            "Ziehen Sie allein ein oder mit Familie?",
            "Are you moving in alone or with family?",
          ),
          hear(
            "Wie ist Ihr Familienstand?",
            "What's your marital status?",
            "„Ledig“ is single, „verheiratet“ married, „geschieden“ divorced.",
          ),
          hear(
            "Gehören Sie einer Religionsgemeinschaft an?",
            "Do you belong to a religious community?",
            "They ask because of church tax. If you don't: „Nein, keiner.“",
          ),
          hear(
            "Bitte prüfen Sie alles und unterschreiben Sie hier.",
            "Please check everything and sign here.",
          ),
        ],
      },
      {
        title: "When it doesn't go to plan",
        lines: [
          say(
            "Die Bestätigung habe ich leider noch nicht. Kann ich sie nachreichen?",
            "I'm afraid I don't have the confirmation yet. Can I hand it in later?",
          ),
          say("Können Sie das bitte langsamer sagen?", "Could you say that more slowly, please?"),
          say(
            "Das Wort kenne ich nicht. Können Sie es mir erklären?",
            "I don't know that word. Can you explain it to me?",
          ),
          say(
            "Hier ist ein Fehler. Mein Name schreibt sich mit Y.",
            "There's a mistake here. My name is spelled with a Y.",
          ),
          say(
            "Bekomme ich die Meldebestätigung gleich mit?",
            "Do I get the confirmation of registration right away?",
            "It's free. A „Meldebescheinigung“ is a separate certificate, and usually costs something.",
          ),
        ],
      },
    ],
    goodToKnow: [
      "Your tax ID comes by post, usually within a few weeks. Your name has to be on the letterbox by then.",
      "Which documents you need differs a little from city to city. Look at your city's website before you go.",
    ],
    scene: {
      id: "buergeramt-anmeldung",
      motif: "stamp",
      action: "Practise the appointment",
      text: "After weeks of waiting you're finally at the desk, and one paper is missing.",
    },
  },
  {
    slug: "stay-in-german",
    title: "They answer in English: how to stay in German",
    description:
      "You speak German, they switch to English. Friendly sentences that bring people back to German, in the café, at work and with friends.",
    intro:
      "It happens to nearly everybody who learns German here. Mostly they mean well, or they're in a hurry. One friendly sentence is usually enough.",
    parts: [
      {
        title: "Ask for it",
        lines: [
          say(
            "Können wir Deutsch sprechen? Ich übe gerade.",
            "Can we speak German? I'm practising.",
          ),
          say("Ich würde es gern auf Deutsch versuchen.", "I'd like to try it in German."),
          say(
            "Lieber auf Deutsch, bitte. Ich brauche nur etwas länger.",
            "I'd rather stay in German, please. I just need a little longer.",
          ),
        ],
      },
      {
        title: "Or simply carry on",
        text: "You don't have to ask. Answer in German as if nothing had happened, and many people come back after two or three sentences. People often switch when you hesitate, so buy yourself a moment.",
        lines: [
          say("Moment, ich hab's gleich.", "One moment, I've nearly got it."),
          say("Wie heißt das noch mal auf Deutsch?", "What's that called in German again?"),
        ],
      },
      {
        title: "What they say, and what you answer",
        lines: [
          {
            hear: {
              de: "We can speak English, no problem!",
              en: "They mean it kindly.",
              english: true,
            },
          },
          say(
            "Danke, das ist nett. Aber Deutsch ist mir lieber.",
            "Thanks, that's kind. But I'd rather speak German.",
          ),
          hear("Auf Englisch geht es schneller.", "It's quicker in English."),
          say("Stimmt. Aber ich will es ja lernen.", "True. But I do want to learn it."),
        ],
      },
      {
        title: "At work and with friends",
        lines: [
          say(
            "Wollen wir Deutsch reden? Sonst lerne ich es nie.",
            "Shall we speak German? Otherwise I'll never learn it.",
          ),
          say(
            "Ihr könnt ruhig Deutsch sprechen, ich komme mit.",
            "Feel free to speak German, I can follow.",
          ),
          say(
            "Sag mir ruhig, wenn etwas falsch ist.",
            "Feel free to tell me when I get something wrong.",
          ),
        ],
      },
      {
        title: "When it matters too much for practice",
        text: "At the doctor's or with a contract, understanding comes first. Switching is fine, and it's your decision.",
        lines: [
          say(
            "Können wir kurz auf Englisch weitermachen? Ich möchte alles genau verstehen.",
            "Can we carry on in English for a moment? I want to understand everything properly.",
          ),
        ],
      },
    ],
    goodToKnow: [
      "Start in German before they've said anything. Conversations often stay in the language of the first sentence.",
    ],
    scene: {
      id: "cafe-antwortet-englisch",
      motif: "cup",
      action: "Practise it in a café",
      text: "You order in German, and they answer in English. Bring them back.",
    },
  },
];
