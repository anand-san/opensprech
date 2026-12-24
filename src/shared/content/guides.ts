/**
 * What to say, and what they'll say, in a few situations nearly everybody new
 * to Germany gets into. Public pages at /say/…, useful without an account. The
 * build also writes each one as HTML, for search engines and previews
 * (scripts/lib/page-html.ts).
 */
import type { ExamId } from "./exams.ts";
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
  /** Its title is in guide-links.ts. */
  slug: GuideSlug;
  /** For search engines and link previews. */
  description: string;
  intro: string;
  parts: GuidePart[];
  /** Something to send, with gaps in square brackets. */
  message?: { title: string; text: string; de: string; en: string };
  /** What learners often say here, and what's right. */
  slips?: { wrong: string; right: string; why: string }[];
  goodToKnow: string[];
  /** Where to practise it, and the poster next to the title. */
  practice: {
    /** The first exam is the one most people take. The others are a second choice. */
    start: { sceneId: string } | { exams: { id: ExamId; name: string }[] };
    motif: string;
    action: string;
    text: string;
  };
}

const say = (de: string, en: string, note?: string) => ({ say: { de, en, ...(note && { note }) } });
const hear = (de: string, en: string, note?: string) => ({
  hear: { de, en, ...(note && { note }) },
});

export const GUIDES: Guide[] = [
  {
    slug: "doctor",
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
          say(
            "Können Sie bitte etwas langsamer sprechen?",
            "Could you speak a little more slowly, please?",
          ),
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
    practice: {
      start: { sceneId: "hausarzt-neuer-termin" },
      motif: "calendar",
      action: "Practise this call",
      text: "You're new in town and need a doctor. The practice picks up, and it isn't quite that easy.",
    },
  },
  {
    slug: "heating",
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
      de: "Sehr geehrte Damen und Herren,\n\nseit dem [Datum] funktioniert die Heizung in meiner Wohnung nicht. In der Wohnung sind es nur noch [15] Grad. Bitte lassen Sie die Heizung bis zum [Datum] reparieren und teilen Sie mir einen Termin mit.\n\nMit freundlichen Grüßen\n[Name, Adresse, Telefonnummer]",
      en: "The heating in my flat hasn't worked since [date]. It's only [15] degrees in the rooms. Please have the heating repaired by [date] and give me an appointment.",
    },
    goodToKnow: [
      "What you're entitled to while the heating is off is a question for a tenants' association („Mieterverein“). This page only helps with the German.",
    ],
    practice: {
      start: { sceneId: "hausverwaltung-heizung-kalt" },
      motif: "radiator",
      action: "Practise this call",
      text: "It's December and 16 degrees in your flat. The property manager would like to look into it next week.",
    },
  },
  {
    slug: "anmeldung",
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
          say(
            "Können Sie bitte etwas langsamer sprechen?",
            "Could you speak a little more slowly, please?",
          ),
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
    practice: {
      start: { sceneId: "buergeramt-anmeldung" },
      motif: "stamp",
      action: "Practise the appointment",
      text: "After weeks of waiting you're finally at the desk, and one paper is missing.",
    },
  },
  {
    slug: "stay-in-german",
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
    practice: {
      start: { sceneId: "cafe-antwortet-englisch" },
      motif: "cup",
      action: "Practise it in a café",
      text: "You order in German, and they answer in English. Bring them back.",
    },
  },
  {
    slug: "gemeinsam-etwas-planen",
    description:
      "The planning task in the B1 speaking exam (Goethe, telc, DTZ): how to suggest, disagree and agree in German, and a partner to practise it with.",
    intro:
      "You and another candidate get a task and a few keywords, for example a goodbye party for somebody in your course. You suggest, you react, and you agree on a plan. It's part 1 in Goethe B1, and part 3 in telc B1 and the DTZ.",
    parts: [
      {
        title: "How you begin",
        lines: [
          say(
            "Wollen wir zuerst überlegen, wann wir feiern?",
            "Shall we first think about when we celebrate?",
          ),
          say(
            "Ich schlage vor, dass wir am Samstag feiern.",
            "I suggest we celebrate on Saturday.",
          ),
          say(
            "Wie wäre es mit dem Kursraum?",
            "How about the classroom?",
            "It works for a day or a present too: „mit Freitag“, „mit einem Buch“.",
          ),
          say("Wir könnten auch zusammen kochen.", "We could also cook together."),
        ],
      },
      {
        title: "How you react",
        text: "If you agree with everything, you soon have nothing left to say. Say no once, with a reason, and suggest something else.",
        lines: [
          hear(
            "Samstag passt mir nicht so gut. Geht auch Freitag?",
            "Saturday isn't great for me. Would Friday work too?",
          ),
          say(
            "Ja, Freitag geht auch. Da sind sowieso alle im Kurs.",
            "Yes, Friday works too. Everybody's in class then anyway.",
          ),
          hear("Wollen wir im Park feiern?", "Shall we celebrate in the park?"),
          say(
            "Im Park finde ich es nicht so gut, weil es regnen könnte.",
            "I'm not so keen on the park, because it might rain.",
          ),
          hear("Treffen wir uns um zwei?", "Shall we meet at two?"),
          say(
            "Da kann ich leider nicht, weil ich arbeiten muss. Geht auch drei Uhr?",
            "I'm afraid I can't, because I have to work. Would three o'clock work too?",
          ),
          hear("Und was schenken wir ihr?", "And what do we give her?"),
          say(
            "Vielleicht ein Buch? Oder hast du eine bessere Idee?",
            "Maybe a book? Or do you have a better idea?",
          ),
          say(
            "Das ist eine gute Idee. Dann brauchen wir aber auch Musik.",
            "That's a good idea. But then we need music too.",
          ),
        ],
      },
      {
        title: "When it gets stuck",
        lines: [
          say(
            "Und du, was meinst du?",
            "And you, what do you think?",
            "For a partner who says little. It's a conversation, so bring them in.",
          ),
          say("Entschuldigung, wie meinst du das?", "Sorry, what do you mean by that?"),
          say("Moment, ich muss kurz überlegen.", "One moment, I need to think."),
          say(
            "Wir haben noch nicht über das Essen gesprochen.",
            "We haven't talked about the food yet.",
            "This takes you to the next keyword on your sheet.",
          ),
        ],
      },
      {
        title: "How you finish",
        text: "Say at the end what you've agreed: who does what, when and where.",
        lines: [
          say(
            "Ich kümmere mich um die Getränke. Kannst du einen Kuchen mitbringen?",
            "I'll take care of the drinks. Can you bring a cake?",
          ),
          say("Und wer gibt den anderen Bescheid?", "And who tells the others?"),
          say(
            "Also, dann machen wir es so: am Freitag um drei im Kursraum, und du bringst den Kuchen mit.",
            "Right, let's do it like this: Friday at three in the classroom, and you bring the cake.",
          ),
          hear("Super, so machen wir es.", "Great, let's do that."),
        ],
      },
    ],
    slips: [
      {
        wrong: "Im Park geht es nicht, weil es könnte regnen.",
        right: "Im Park geht es nicht, weil es regnen könnte.",
        why: "After „weil“ and „dass“, the conjugated verb goes to the end of that part of the sentence.",
      },
      { wrong: "Du bist recht.", right: "Du hast recht.", why: "In German, you have right." },
      {
        wrong: "Im Freitag an drei Uhr.",
        right: "Am Freitag um drei Uhr.",
        why: "„Am“ for days, „um“ for the time, „im“ for months: „im Juli“.",
      },
    ],
    goodToKnow: [
      "It takes about three minutes in Goethe B1 and about six in the DTZ. Before the speaking exam, Goethe B1 gives you 15 minutes to prepare, telc B1 gives you 20. In the DTZ there's no time to prepare.",
      "Don't recite something you've learned by heart. React to what the other person has just said.",
      "Settle on „du“ or „Sie“ with your partner before it starts: „Wollen wir uns duzen?“ (Shall we say „du“?)",
      "For B1 in the DTZ you need B1 in speaking, so nothing makes up for it. You also need B1 in either writing or listening and reading. If your exam is on or after 1 November 2026, you need at least A2 in the other one too.",
      "OpenSprech has no connection to the Goethe-Institut, telc or BAMF. The tasks here are our own.",
    ],
    practice: {
      start: {
        exams: [
          { id: "goethe-b1", name: "Goethe B1" },
          { id: "telc-b1", name: "telc B1" },
          { id: "dtz", name: "the DTZ" },
        ],
      },
      motif: "chat",
      action: "Practise this task",
      text: "Somebody in your German course is moving away, and the two of you plan the goodbye party.",
    },
  },
  {
    slug: "calling-in-sick",
    description:
      "What to say when you call in sick at work in Germany, what they'll ask back, a short message to send, and when you need a doctor's note.",
    intro:
      "Call before your working day starts. It takes a minute: you're ill, how long it might take, and what can't wait. You don't have to say what you've got.",
    parts: [
      {
        title: "How you open",
        lines: [
          say(
            "Guten Morgen, hier ist … Ich bin krank und kann heute leider nicht kommen.",
            "Good morning, this is … I'm ill and can't come in today, I'm afraid.",
          ),
          say(
            "Ich gehe heute zum Arzt und melde mich danach noch einmal.",
            "I'm seeing a doctor today and will get in touch again afterwards.",
          ),
          say(
            "Ich möchte mich krankmelden. Können Sie Frau Weber bitte Bescheid geben?",
            "I'd like to call in sick. Could you let Ms Weber know, please?",
            "For when somebody else picks up.",
          ),
        ],
      },
      {
        title: "What they'll ask, and what you answer",
        lines: [
          hear(
            "Oh, das tut mir leid. Wie lange fallen Sie denn aus?",
            "Oh, I'm sorry. How long will you be away?",
          ),
          say(
            "Das weiß ich noch nicht. Ich sage Ihnen nach dem Arzttermin Bescheid.",
            "I don't know yet. I'll let you know after I've seen the doctor.",
          ),
          say(
            "Voraussichtlich bis einschließlich Mittwoch.",
            "Probably up to and including Wednesday.",
          ),
          hear("Liegt heute etwas Dringendes an?", "Is there anything urgent today?"),
          say(
            "Um zehn habe ich einen Termin mit einem Kunden. Kann den jemand übernehmen?",
            "I'm meeting a customer at ten. Can somebody take that over?",
          ),
          hear(
            "Was haben Sie denn?",
            "What have you got?",
            "Some people ask. You don't have to say.",
          ),
          say(
            "Das möchte ich lieber für mich behalten. Aber ich sage Bescheid, sobald ich weiß, wie lange ich ausfalle.",
            "I'd rather keep that to myself. But I'll get in touch as soon as I know more.",
          ),
          hear(
            "Denken Sie bitte an die Krankschreibung. Wir brauchen sie ab dem ersten Tag.",
            "Please remember the sick note. We need one from the first day.",
          ),
          hear("Dann gute Besserung!", "Get well soon, then!"),
          say("Vielen Dank. Auf Wiederhören!", "Thank you very much. Goodbye!"),
        ],
      },
      {
        title: "After you've seen the doctor",
        lines: [
          say(
            "Ich bin bis einschließlich Freitag krankgeschrieben.",
            "I'm signed off sick up to and including Friday.",
            "„Bis Freitag“ leaves open whether you're back on Friday.",
          ),
          say(
            "Sie können die Krankschreibung elektronisch abrufen.",
            "You can get the sick note electronically.",
            "With public insurance. More about that below.",
          ),
          say("Am Montag bin ich voraussichtlich wieder da.", "I expect to be back on Monday."),
          say(
            "Ich bin leider noch nicht wieder gesund. Meine Krankschreibung wurde bis einschließlich Mittwoch verlängert.",
            "I'm afraid I'm not well yet. My sick note has been extended up to and including Wednesday.",
          ),
        ],
      },
    ],
    message: {
      title: "As a message",
      text: "If writing is all right at your company. If you don't know, call.",
      de: "Guten Morgen, Frau [Weber],\n\nich bin leider krank und kann heute nicht arbeiten. Ich gehe zum Arzt und melde mich danach bei Ihnen.\n\nViele Grüße\n[Name]",
      en: "Good morning, Ms [Weber], I'm afraid I'm ill and can't work today. I'm going to the doctor and will get in touch afterwards. Best wishes, [name]",
    },
    slips: [
      {
        wrong: "Ich bin kalt.",
        right: "Ich bin erkältet.",
        why: "That's having a cold. When you're freezing: „Mir ist kalt.“",
      },
      {
        wrong: "Ich bin schlecht.",
        right: "Mir ist schlecht.",
        why: "You feel like throwing up. „Ich bin schlecht“ means you're bad at something.",
      },
      {
        wrong: "Der Arzt hat mich krankgemeldet.",
        right: "Der Arzt hat mich krankgeschrieben.",
        why: "„Krankmelden“ is what you do when you tell your company. „Krankschreiben“ is what the doctor does.",
      },
    ],
    goodToKnow: [
      "When do you need a doctor's note? Usually when you're ill for more than three days, and weekends count. Your company may want one from the first day, so check your contract and the company's rules.",
      "With public insurance there's usually nothing to hand in: the practice sends the sick note to your insurance company, and your employer gets it from there. You still have to tell them, and say how long it's for. With private insurance you usually get it on paper and pass it on yourself.",
      "What you've got is normally your business. With some very contagious diseases it's different, above all if you work with children, patients or food. Ask your doctor then.",
      "If the practice knows you and it isn't serious, some doctors write a first sick note over the phone, for up to five days.",
      "This page helps with the German. For your rights, ask the works council („Betriebsrat“) or a union.",
    ],
    practice: {
      start: { sceneId: "krankmeldung-beim-teamleiter" },
      motif: "briefcase",
      action: "Practise this call",
      text: "You have a fever, and there's a report due tomorrow. Your team lead wants to know who can finish it.",
    },
  },
];
