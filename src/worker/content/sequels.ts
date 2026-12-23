/**
 * What happened next. Somebody you've talked to comes back, and what they want
 * depends on how the first conversation went. They remember it, because they're
 * shown what was really said (lib/sequels.ts), so nothing here may claim what
 * was said or agreed: only what has happened since.
 *
 * As in scenes.json, "du" is always the learner.
 */
import type { SceneMode } from "@/shared/api.ts";

export interface SequelText {
  title: string;
  mode: SceneMode;
  place: string;
  /** What the other person wants. */
  goal: string;
  complication: string;
  learnerSituation: string;
  /** In English: what the learner should get done. */
  mission: string;
  /** In English: why they're back, in one or two short sentences. */
  teaser: string;
  /** German and English, five of them. */
  vocab: [string, string][];
}

/** `done`: the learner reached their goal the first time. `open`: something was left. */
export interface Sequel {
  done: SequelText;
  open: SequelText;
}

const HEATING_BILL: SequelText = {
  title: "Wer bezahlt die Reparatur?",
  mode: "outgoing-call",
  place: "Am Telefon – Hausverwaltung",
  goal: "Will, dass du die Rechnung für die Reparatur bezahlst.",
  complication:
    "Er nennt die Reparatur eine „Kleinreparatur“, die laut Mietvertrag du bezahlst. Erst wenn du nachfragst, schaut er in den Vertrag: Dort steht eine Grenze von 100 Euro pro Reparatur, und die Rechnung ist höher. Dann entschuldigt er sich und nimmt die Rechnung zurück.",
  learnerSituation:
    "Deine Heizung läuft endlich wieder. Aber heute lag ein Brief von der Hausverwaltung im Briefkasten: Du sollst 140 Euro für die Reparatur bezahlen. Du rufst dort an.",
  mission:
    "The heating works, but they've sent you a bill for 140 euros. Ask why you should pay it, and what your contract says.",
  teaser: "The heating works again. Now there's a bill for the repair, and it has your name on it.",
  vocab: [
    ["die Rechnung", "bill"],
    ["der Mietvertrag", "rental contract"],
    ["die Grenze", "limit"],
    ["zuständig sein", "to be responsible"],
    ["etwas zurücknehmen", "to take something back"],
  ],
};

export const SEQUELS: Record<string, Sequel> = {
  /* ── A1 ──────────────────────────────────────────────────────────────── */

  "baeckerei-morgens": {
    done: {
      title: "Etwas für dich zurückgelegt",
      mode: "in-person",
      place: "Bäckerei in Hamburg",
      goal: "Freut sich, dass du wieder da bist, und will dir das Franzbrötchen geben, das er für dich zurückgelegt hat.",
      complication:
        "Er versteht die Zahl falsch und packt sechzehn Brötchen ein, nicht sechs. Er merkt es erst, wenn du es sagst oder nach dem Preis fragst. Am Ende fragt er, ob du eine Rechnung für das Büro brauchst.",
      learnerSituation:
        "Ein paar Tage später bist du wieder in der Bäckerei. Man kennt dich schon und hat etwas für dich. Du brauchst heute sechs Brötchen für das Frühstück im Büro.",
      mission:
        "They've kept something for you. Take it, buy six rolls for the office, and check what goes into the bag.",
      teaser: "They've put something aside for you at the bakery.",
      vocab: [
        ["zurücklegen", "to put aside"],
        ["das Frühstück", "breakfast"],
        ["zu viele", "too many"],
        ["die Tüte", "bag"],
        ["die Rechnung", "bill, invoice"],
      ],
    },
    open: {
      title: "Heute ist keine Schlange",
      mode: "in-person",
      place: "Bäckerei in Hamburg",
      goal: "Hat heute Zeit und will wissen, was du beim letzten Mal eigentlich haben wolltest.",
      complication:
        "Die Franzbrötchen sind noch im Ofen und in fünf Minuten fertig. Er fragt, ob du wartest oder etwas anderes nimmst, und empfiehlt dir etwas mit Nüssen.",
      learnerSituation:
        "Am nächsten Tag bist du wieder in der Bäckerei. Es ist ruhig, niemand steht hinter dir, und du hast Bargeld dabei. Man erkennt dich.",
      mission:
        "Same bakery, no queue. Say what you wanted, and decide whether you wait five minutes for it.",
      teaser: "Same bakery, but this time there's nobody behind you.",
      vocab: [
        ["warten", "to wait"],
        ["der Ofen", "oven"],
        ["die Nuss, die Nüsse", "nut, nuts"],
        ["Bargeld", "cash"],
        ["lieber", "rather"],
      ],
    },
  },

  "deutschkurs-kennenlernen": {
    done: {
      title: "Lernen wir zusammen?",
      mode: "in-person",
      place: "Kursraum in der Pause",
      goal: "Will mit dir für den Test lernen und Tag, Uhrzeit und Ort ausmachen.",
      complication:
        "Er kann nur am Sonntag, und da ist die Bibliothek zu. Er schlägt vor, dass ihr euch bei dir zu Hause trefft. Er fragt auch, ob noch jemand aus dem Kurs mitkommen darf.",
      learnerSituation:
        "Eine Woche später ist Pause im Deutschkurs. Die Person, die neben dir sitzt, kommt zu dir. Nächste Woche habt ihr einen Test.",
      mission:
        "Agree on a day, a time and a place to study. It doesn't have to be your own kitchen.",
      teaser: "There's a test next week, and somebody from your course has an idea.",
      vocab: [
        ["zusammen lernen", "to study together"],
        ["die Bibliothek", "library"],
        ["sich treffen", "to meet"],
        ["Das passt mir gut.", "That suits me."],
        ["leider nicht", "unfortunately not"],
      ],
    },
    open: {
      title: "Wie war noch dein Name?",
      mode: "in-person",
      place: "Kursraum in der Pause",
      goal: "Will dich endlich richtig kennenlernen: woher du kommst, was du machst, warum du Deutsch lernst.",
      complication:
        "Er hat deinen Namen vergessen, und das ist ihm peinlich. Er erzählt auch von sich und fragt dann, ob du mit zum Kaffeeautomaten kommst.",
      learnerSituation:
        "Beim nächsten Mal sitzt dieselbe Person im Deutschkurs wieder neben dir. Ihr wisst noch nicht viel voneinander. Es ist Pause.",
      mission: "Get to know each other properly this time. Ask something back.",
      teaser: "The person next to you in class is back, and has forgotten your name.",
      vocab: [
        ["Wie heißt du noch mal?", "What was your name again?"],
        ["woher", "from where"],
        ["die Pause", "break"],
        ["mitkommen", "to come along"],
        ["Und du?", "And you?"],
      ],
    },
  },

  "verabredung-kino": {
    done: {
      title: "Der Film ist ausverkauft",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will dir sagen, dass es keine Karten mehr gibt, und mit dir einen neuen Plan machen.",
      complication:
        "Er schlägt einen anderen Film vor, der erst um 21:45 Uhr anfängt, oder zusammen essen gehen. Er fragt, was dir lieber ist und wo ihr euch trefft.",
      learnerSituation:
        "Heute ist euer Kinoabend. Du ziehst gerade die Schuhe an, da klingelt dein Handy.",
      mission: "The film is sold out. Decide what you do instead, and say where and when you meet.",
      teaser: "It's cinema night, and your phone rings just as you're leaving.",
      vocab: [
        ["ausverkauft", "sold out"],
        ["zu spät", "too late"],
        ["essen gehen", "to go out for a meal"],
        ["Mir ist beides recht.", "Either is fine with me."],
        ["der Eingang", "entrance"],
      ],
    },
    open: {
      title: "Neuer Versuch mit dem Kino",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will einen neuen Tag für das Kino finden und dieses Mal alles genau ausmachen.",
      complication:
        "Er kann nur Dienstag oder Donnerstag. Er möchte noch eine Freundin mitbringen und fragt, ob das für dich in Ordnung ist.",
      learnerSituation:
        "Eine Woche später klingelt dein Handy. Mit dem Kino hat es noch nicht geklappt, und dein Freund aus dem Deutschkurs hat einen neuen Vorschlag.",
      mission:
        "Find a day that works and agree on time and place. This time, repeat it at the end.",
      teaser: "Your friend from class hasn't given up on the cinema.",
      vocab: [
        ["der Dienstag", "Tuesday"],
        ["der Donnerstag", "Thursday"],
        ["mitbringen", "to bring along"],
        ["in Ordnung", "all right"],
        ["Also, bis dann!", "See you then!"],
      ],
    },
  },

  /* ── A2 ──────────────────────────────────────────────────────────────── */

  "paket-beim-nachbarn": {
    done: {
      title: "Die Orchidee",
      mode: "in-person",
      place: "Deine Wohnungstür in Düsseldorf",
      goal: "Fährt morgen in den Urlaub und will, dass du zwei Wochen lang seine Blumen gießt und den Briefkasten leerst.",
      complication:
        "Er hat genaue Vorstellungen: montags und donnerstags, und die Orchidee bekommt nur ganz wenig Wasser. Am zweiten Wochenende bist du selbst nicht da. Er will dir den Schlüssel sofort geben.",
      learnerSituation:
        "Ein paar Tage später klingelt es bei dir. Vor der Tür steht dein Nachbar aus dem 2. Stock, und er hat einen Schlüssel in der Hand.",
      mission:
        "He's going away and needs your help. Say yes if you like, but make clear when you can't, and check what the plants need.",
      teaser: "Your neighbour from the second floor is at your door, with a key in his hand.",
      vocab: [
        ["die Blumen gießen", "to water the plants"],
        ["den Briefkasten leeren", "to empty the letterbox"],
        ["einmal in der Woche", "once a week"],
        ["der Schlüssel", "key"],
        ["Da bin ich nicht da.", "I'm away then."],
      ],
    },
    open: {
      title: "Ist das jetzt deins?",
      mode: "in-person",
      place: "Deine Wohnungstür in Düsseldorf",
      goal: "Will ein Paket loswerden und wissen, ob es dir gehört.",
      complication:
        "Der Name auf dem Paket ist nass geworden, und man kann ihn kaum lesen. Er fragt, was du bestellt hast, von welcher Firma und wie groß es ist. Er hat es eilig.",
      learnerSituation:
        "Am nächsten Abend klingelt es bei dir. Vor der Tür steht dein Nachbar aus dem 2. Stock mit einem Paket. Er ist nicht sicher, ob es deins ist.",
      mission: "He has a parcel and can't read the name. Convince him that it's yours.",
      teaser: "Your neighbour rings. He's holding a parcel, and he isn't sure whose it is.",
      vocab: [
        ["gehören", "to belong to"],
        ["der Absender", "sender"],
        ["bestellen", "to order"],
        ["ungefähr so groß wie", "about as big as"],
        ["das Etikett", "label"],
      ],
    },
  },

  "einladung-zum-grillen": {
    done: {
      title: "Am Grill",
      mode: "in-person",
      place: "Grillplatz am Rheinufer in Düsseldorf",
      goal: "Will, dass du dich wohlfühlst, etwas isst und die anderen kennenlernst.",
      complication:
        "Er fragt, was du mitgebracht hast. Es gibt fast nur noch Würstchen aus Schweinefleisch. Dann will er, dass du gleich beim Volleyball mitspielst, obwohl du gerade erst angekommen bist.",
      learnerSituation:
        "Es ist Samstag, und du bist beim Grillen. Du kennst hier nur die Person, die dich eingeladen hat. Sie steht am Grill und winkt dir zu.",
      mission:
        "You made it. Talk to your host, find something you can eat, and decide about volleyball.",
      teaser: "It's Saturday, the grill is hot, and you only know one person here.",
      vocab: [
        ["Danke für die Einladung!", "Thanks for the invitation!"],
        ["Ich habe … mitgebracht.", "I've brought …"],
        ["das Schweinefleisch", "pork"],
        ["satt sein", "to be full"],
        ["später vielleicht", "maybe later"],
      ],
    },
    open: {
      title: "Kommst du noch?",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will wissen, ob du heute zum Grillen kommst, und dir den Weg erklären.",
      complication:
        "Am Rheinufer war kein Platz mehr, deshalb sind alle in einen Park gegangen. Er erklärt den Weg ein bisschen durcheinander. Außerdem fehlt noch etwas zu trinken.",
      learnerSituation:
        "Es ist Samstagnachmittag, und dein Handy klingelt. Im Hintergrund hörst du Musik: Heute ist das Grillen.",
      mission:
        "They're at the barbecue and asking about you. Say whether you're coming. If you are, make sure you know where to go.",
      teaser:
        "It's Saturday, there's music in the background, and somebody is asking where you are.",
      vocab: [
        ["unterwegs sein", "to be on the way"],
        ["der Park", "park"],
        ["links, rechts, geradeaus", "left, right, straight on"],
        ["Soll ich etwas mitbringen?", "Shall I bring something?"],
        ["in einer halben Stunde", "in half an hour"],
      ],
    },
  },

  "fahrradwerkstatt-reparatur": {
    done: {
      title: "Das Rad ist fertig, aber …",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will dir sagen, dass dein Rad fertig ist, und klären, wann du es abholst.",
      complication:
        "Es kostet 25 Euro mehr als gedacht, weil er noch etwas an der Schaltung gemacht hat, ohne dich vorher anzurufen. Wenn du ruhig sagst, dass du das nicht gut findest, kommt er dir mit dem Preis entgegen. Heute macht er um 18 Uhr zu, und morgen ist die Werkstatt geschlossen.",
      learnerSituation:
        "Dein Fahrrad ist seit ein paar Tagen in der Werkstatt. Jetzt ruft die Werkstatt dich an.",
      mission:
        "Your bike is ready, but it's more expensive than you thought. Find out why, say what you think, and arrange when you pick it up.",
      teaser: "The bike shop is calling. The good news first.",
      vocab: [
        ["die Schaltung", "gears"],
        ["teurer als", "more expensive than"],
        ["ohne mich zu fragen", "without asking me"],
        ["abholen", "to pick up"],
        ["Bis wann haben Sie auf?", "How late are you open?"],
      ],
    },
    open: {
      title: "Was soll ich denn nun machen?",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will wissen, was er an deinem Rad reparieren soll und was es höchstens kosten darf.",
      complication:
        "Er nennt drei Preise: nur der Reifen 20 Euro, Reifen und Bremsen 55 Euro, alles zusammen mit der Kette 85 Euro. Ohne ein klares Ja von dir fängt er nicht an. Er redet schnell, weil Kunden warten.",
      learnerSituation:
        "Es ist noch nicht klar, was an deinem Fahrrad repariert werden soll. Jetzt ruft die Werkstatt dich an und will es genau wissen.",
      mission: "Decide what gets repaired and what it may cost, and ask when it will be ready.",
      teaser: "The bike shop is calling. They need a clear answer.",
      vocab: [
        ["der Reifen", "tyre"],
        ["höchstens", "at most"],
        ["Das reicht mir.", "That's enough for me."],
        ["Lohnt sich das?", "Is it worth it?"],
        ["fertig sein", "to be ready"],
      ],
    },
  },

  "spaeti-kartenzahlung": {
    done: {
      title: "Zwei Minuten auf den Laden aufpassen",
      mode: "in-person",
      place: "Späti in Berlin-Neukölln",
      goal: "Muss schnell sein Auto wegfahren und will, dass du so lange auf den Laden aufpasst.",
      complication:
        "Er erklärt alles in Eile: nichts verkaufen, niemanden hinter die Theke lassen, Kunden sollen kurz warten. Er vergisst zu sagen, was du machst, wenn das Telefon klingelt. Wenn du nicht willst, versteht er das, fragt aber noch einmal.",
      learnerSituation:
        "Du bist wieder in deinem Späti. Der Besitzer kennt dich inzwischen. Heute wirkt er nervös und schaut immer wieder aus dem Fenster.",
      mission:
        "He wants you to mind the shop for two minutes. Make sure you know what to do, or say no nicely.",
      teaser: "The Späti owner knows you by now. Today he wants something from you.",
      vocab: [
        ["aufpassen auf", "to keep an eye on"],
        ["Was mache ich, wenn …?", "What do I do if …?"],
        ["die Theke", "counter"],
        ["das Halteverbot", "no-stopping zone"],
        ["Beeil dich!", "Hurry up!"],
      ],
    },
    open: {
      title: "Diesmal mit Bargeld",
      mode: "in-person",
      place: "Späti in Berlin-Neukölln",
      goal: "Erinnert sich an dich, macht einen Witz über das letzte Mal und will wissen, ob du heute Bargeld hast.",
      complication:
        "Du hast nur einen 50-Euro-Schein, und er kann nicht wechseln. Er schlägt vor, dass du noch etwas kaufst, oder dass du beim nächsten Mal bezahlst.",
      learnerSituation:
        "Du bist wieder im Späti. Beim letzten Mal war es mit dem Bezahlen schwierig, deshalb hast du heute Bargeld dabei. Du möchtest eine Limo und Chips.",
      mission:
        "You've brought cash this time, but it's a 50. Find a way to pay that suits you both.",
      teaser: "This time you've brought cash. It should be easy.",
      vocab: [
        ["der Schein", "banknote"],
        ["wechseln", "to change"],
        ["klein haben", "to have small change"],
        ["beim nächsten Mal", "next time"],
        ["noch etwas dazu", "something else as well"],
      ],
    },
  },

  /* ── B1 ──────────────────────────────────────────────────────────────── */

  "hausverwaltung-heizung-kalt": {
    done: {
      title: "Der Termin hat sich geändert",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will dir den neuen Termin für die Heizung durchgeben und das Thema schnell abschließen.",
      complication:
        "Der Techniker ist krank. Ein anderer kann nur übermorgen zwischen 8 und 14 Uhr, und genau dann arbeitest du. Dass du bis dahin einen Heizlüfter leihen kannst, sagt er erst, wenn du fragst. Vielleicht kann auch der Hausmeister die Tür aufmachen.",
      learnerSituation:
        "Zwei Tage später ist deine Heizung immer noch kalt. Da ruft die Hausverwaltung dich an: Mit dem Termin gibt es ein Problem.",
      mission:
        "The repair slot has changed, and you're at work then. Find a solution, and ask what you can do until it's warm again.",
      teaser: "The property management is calling back. The repair slot has changed.",
      vocab: [
        ["verschieben", "to postpone"],
        ["der Heizlüfter", "fan heater"],
        ["der Hausmeister", "caretaker"],
        ["bis dahin", "until then"],
        ["früher oder später", "earlier or later"],
      ],
    },
    open: {
      title: "Rückfrage zu deiner Heizung",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will den Techniker bestellen und braucht dafür noch Angaben: seit wann die Heizung kalt ist, in welchen Räumen und wann jemand zu Hause ist.",
      complication:
        "In seinem Computer steht eine falsche Wohnung: dritter Stock links. Außerdem fragt er, ob du die Heizkörper schon entlüftet hast. Den Termin gibt er dir erst, wenn alles stimmt.",
      learnerSituation:
        "Deine Heizung ist immer noch kalt, und beim ersten Anruf ist einiges offengeblieben. Jetzt ruft die Hausverwaltung dich zurück.",
      mission:
        "They need details before anybody can come. Correct what's wrong, and get a firm appointment.",
      teaser: "The property management is calling back. Something in their file isn't right.",
      vocab: [
        ["der Heizkörper", "radiator"],
        ["entlüften", "to bleed (a radiator)"],
        ["im ersten Stock", "on the first floor"],
        ["Da stimmt etwas nicht.", "Something isn't right there."],
        ["einen Termin bestätigen", "to confirm an appointment"],
      ],
    },
  },

  "hausverwaltung-heizung-kalt/done": { done: HEATING_BILL, open: HEATING_BILL },
  "hausverwaltung-heizung-kalt/open": { done: HEATING_BILL, open: HEATING_BILL },

  "treppenhaus-nachbar-fahrrad": {
    done: {
      title: "Kaffee im Erdgeschoss",
      mode: "in-person",
      place: "Wohnung deines Nachbarn im Erdgeschoss",
      goal: "Will mit dir Kaffee trinken und dich bitten, ihm zu zeigen, wie er mit seiner Enkelin einen Videoanruf macht.",
      complication:
        "Er versteht die Wörter nicht, die man dafür benutzt: App, Link, Kamera freigeben. Er will alles Schritt für Schritt hören und schreibt mit. Zwischendurch erzählt er, wie das Haus früher war.",
      learnerSituation:
        "Dein älterer Nachbar aus dem Erdgeschoss hat dich zum Kaffee eingeladen. Auf dem Tisch liegt sein neues Handy.",
      mission:
        "He'd like to video-call his granddaughter and doesn't know how. Explain it step by step, in plain words.",
      teaser: "Your neighbour from the ground floor has made coffee. And he has a new phone.",
      vocab: [
        ["zuerst … dann … zum Schluss", "first … then … finally"],
        ["auf etwas tippen", "to tap on something"],
        ["die Enkelin", "granddaughter"],
        ["der Bildschirm", "screen"],
        ["Keine Sorge.", "Don't worry."],
      ],
    },
    open: {
      title: "Das Rad steht immer noch da",
      mode: "in-person",
      place: "Treppenhaus in München-Schwabing",
      goal: "Will, dass dein Fahrrad heute aus dem Hausflur verschwindet.",
      complication:
        "Im Fahrradkeller ist Platz, aber du hast deinen Kellerschlüssel immer noch nicht gefunden. Wenn du freundlich bist, leiht er dir seinen. Er sagt, dass seine Schwester gestern fast über das Rad gefallen ist.",
      learnerSituation:
        "Ein paar Tage später kommst du nach Hause. Dein Fahrrad steht im Hausflur, und dein Nachbar aus dem Erdgeschoss wartet schon daneben.",
      mission:
        "The bike has to go, today. Listen to why it bothers him, and find a place for it together.",
      teaser: "Your neighbour from the ground floor is waiting for you, next to your bike.",
      vocab: [
        ["im Weg stehen", "to be in the way"],
        ["der Keller", "basement"],
        ["leihen", "to lend, to borrow"],
        ["Das tut mir leid.", "I'm sorry about that."],
        ["sich um etwas kümmern", "to take care of something"],
      ],
    },
  },

  wohnungsbesichtigung: {
    done: {
      title: "Du bist unter den letzten zwei",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Muss sich zwischen dir und einer anderen Person entscheiden und will wissen, warum er dich nehmen soll.",
      complication:
        "Er möchte heute noch die Schufa-Auskunft und drei Gehaltsabrechnungen. Einziehen sollst du schon in zwei Wochen, aber deine alte Wohnung kannst du erst in drei Monaten kündigen. Über das Datum lässt er mit sich reden.",
      learnerSituation:
        "Drei Tage nach der Besichtigung ruft der Vermieter dich an. Du möchtest die Wohnung sehr gern haben.",
      mission:
        "It's between you and somebody else. Say why you're the right choice, and negotiate the move-in date.",
      teaser: "The landlord is calling. It's between you and one other person.",
      vocab: [
        ["die Unterlagen", "documents"],
        ["die Kündigungsfrist", "notice period"],
        ["einziehen", "to move in"],
        ["zuverlässig", "reliable"],
        ["sich einigen auf", "to agree on"],
      ],
    },
    open: {
      title: "Jemand ist abgesprungen",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will wissen, ob du die Wohnung noch willst und wer genau einzieht: Beruf, Einkommen, wie viele Personen, Haustiere.",
      complication:
        "Die Miete ist jetzt 60 Euro höher als in der Anzeige. Wenn du fragst, warum, sagt er: neue Fenster. Er möchte bis morgen Abend eine Antwort.",
      learnerSituation:
        "Eine Woche nach der Besichtigung ruft der Vermieter dich an. Damals hattet ihr nur zwei Minuten. Jetzt hat jemand anderes abgesagt.",
      mission:
        "You get a second chance at the flat. Introduce yourself properly, and ask about the higher rent.",
      teaser: "The landlord is calling. Somebody else has dropped out.",
      vocab: [
        ["absagen", "to cancel, to say no"],
        ["die Anzeige", "ad"],
        ["das Einkommen", "income"],
        ["Bedenkzeit", "time to think"],
        ["Ich melde mich.", "I'll get back to you."],
      ],
    },
  },

  "hausarzt-krankschreibung": {
    done: {
      title: "Immer noch krank",
      mode: "in-person",
      place: "Hausarztpraxis in Hamburg-Altona",
      goal: "Will wissen, was sich seit dem letzten Besuch verändert hat, und dich noch einmal untersuchen.",
      complication:
        "Er fragt, ob du dich wirklich ausgeruht hast und was du genommen hast. Er möchte eine Blutprobe nehmen und schreibt dich bis Mittwoch krank. Ab wann du wieder Sport machen darfst, sagt er nur, wenn du fragst.",
      learnerSituation:
        "Es ist Montag. Du hustest immer noch und schläfst schlecht. Du sitzt wieder im Sprechzimmer.",
      mission:
        "You're not better yet. Describe what has changed, and ask what happens next and how long you should stay at home.",
      teaser: "It's Monday, and you're still coughing. Back to the doctor.",
      vocab: [
        ["besser oder schlechter werden", "to get better or worse"],
        ["husten", "to cough"],
        ["Blut abnehmen", "to take blood"],
        ["sich ausruhen", "to rest"],
        ["ab wann", "from when"],
      ],
    },
    open: {
      title: "Es fehlt noch etwas",
      mode: "in-person",
      place: "Hausarztpraxis in Hamburg-Altona",
      goal: "Hat wenig Zeit und will wissen, was noch offen ist.",
      complication:
        "Er fragt, ab welchem Tag du krank bist und ob dein Arbeitgeber schon Bescheid weiß. Für die Tage davor kann er dich nur ausnahmsweise und höchstens drei Tage rückwirkend krankschreiben.",
      learnerSituation:
        "Am nächsten Tag bist du noch einmal in der Praxis. Es geht dir nicht besser, und mit der Krankschreibung ist noch nicht alles geklärt.",
      mission:
        "Say what's still missing, from which day you need it, and how you're feeling today.",
      teaser: "Back at the doctor's, because something is still missing.",
      vocab: [
        ["die Krankschreibung", "sick note"],
        ["seit gestern", "since yesterday"],
        ["der Arbeitgeber", "employer"],
        ["Bescheid sagen", "to let somebody know"],
        ["rückwirkend", "backdated"],
      ],
    },
  },

  "kita-elterngespraech": {
    done: {
      title: "Das Sommerfest",
      mode: "in-person",
      place: "Kita in Leipzig, beim Abholen",
      goal: "Will dir erzählen, wie es deinem Sohn inzwischen geht, und dich für das Sommerfest gewinnen.",
      complication:
        "Er sucht noch Eltern: einen Kuchen backen, eine Stunde am Grill stehen oder am Abend aufräumen. Am liebsten hätte er dich beim Aufräumen, denn das will niemand. Du hast an dem Tag nur bis 17 Uhr Zeit.",
      learnerSituation:
        "Einige Wochen später holst du deinen Sohn von der Kita ab. Die Person aus eurem Gespräch kommt mit einer Liste auf dich zu.",
      mission:
        "Hear how your son is doing, ask something about it, and choose a job for the summer party that fits your day.",
      teaser: "Picking up your son, you're met by a familiar face with a list.",
      vocab: [
        ["sich eintragen", "to put one's name down"],
        ["aufräumen", "to tidy up"],
        ["einen Kuchen backen", "to bake a cake"],
        ["Wie macht er sich?", "How is he getting on?"],
        ["nur bis 17 Uhr", "only until 5 pm"],
      ],
    },
    open: {
      title: "Noch einmal in Ruhe",
      mode: "in-person",
      place: "Büro der Kita in Leipzig",
      goal: "Will noch einmal in Ruhe über die Sprachförderung für deinen Sohn sprechen und wissen, was du davon hältst.",
      complication:
        "Die Gruppe trifft sich dienstags und donnerstags schon um 8 Uhr, und das passt schlecht zu deiner Arbeit. Er fragt, welche Sprachen ihr zu Hause sprecht. Dass die Förderung nichts kostet, sagt er nur, wenn du fragst.",
      learnerSituation:
        "Beim letzten Mal war nicht genug Zeit. Heute sitzt du mit der Person aus der Kita im Büro, und ihr sprecht noch einmal über deinen Sohn.",
      mission:
        "Ask what the language support means for your son: when, how long, what it costs. Then say yes or no, and why.",
      teaser: "The kindergarten would like to finish the talk you started, with more time.",
      vocab: [
        ["die Sprachförderung", "language support"],
        ["zu Hause sprechen wir …", "at home we speak …"],
        ["die Unterschrift", "signature"],
        ["Das schaffe ich nicht.", "I can't manage that."],
        ["einen Versuch machen", "to give it a try"],
      ],
    },
  },

  /* ── B2 ──────────────────────────────────────────────────────────────── */

  gehaltsgespraech: {
    done: {
      title: "Das Kleingedruckte",
      mode: "in-person",
      place: "Büro deiner Führungskraft in Frankfurt am Main",
      goal: "Will schriftlich festhalten, was ihr besprochen habt, und dir dafür mehr Verantwortung geben: Du sollst zwei neue Kollegen einarbeiten.",
      complication:
        "Im Entwurf steht, dass alles erst in sechs Monaten gilt und nur, „wenn es die wirtschaftliche Lage erlaubt“. Er hofft, dass du das nicht ansprichst. Wenn du nachhakst, lässt sich über das Datum reden, über den Satz nur mit einem guten Vorschlag.",
      learnerSituation:
        "Zwei Wochen nach dem Gehaltsgespräch bittet dich deine Führungskraft noch einmal ins Büro. Auf dem Tisch liegt ein Blatt Papier, das du unterschreiben sollst.",
      mission:
        "They want your signature. Find out what the vague sentence means, and what you get for the extra work.",
      teaser: "Your manager has put it in writing. Read it before you sign.",
      vocab: [
        ["der Entwurf", "draft"],
        ["unter der Bedingung, dass", "on condition that"],
        ["etwas konkretisieren", "to make something specific"],
        ["jemanden einarbeiten", "to train somebody on the job"],
        ["Darauf kann ich mich nicht einlassen.", "I can't agree to that."],
      ],
    },
    open: {
      title: "Zweiter Anlauf",
      mode: "in-person",
      place: "Büro deiner Führungskraft in Frankfurt am Main",
      goal: "Hat sich noch einmal Gedanken gemacht und will ein Angebot machen, das kein zusätzliches Geld kostet.",
      complication:
        "Er bietet einen Tag mehr Homeoffice und eine Weiterbildung an. Über Geld spricht er erst, wenn du belegst, was dein Projekt der Firma gebracht hat. Ein Kollege hat ihm gesagt, dass du dich woanders umschaust, und er fragt danach.",
      learnerSituation:
        "Einen Monat nach dem ersten Gespräch sitzt du wieder bei deiner Führungskraft. Dein Projekt hat der Firma inzwischen einen neuen Kunden gebracht.",
      mission:
        "A month later, with a better argument. Use it, and decide what you make of the offer.",
      teaser: "A month later your manager wants to talk again, and you have a new argument.",
      vocab: [
        ["etwas belegen", "to back something up"],
        ["der Spielraum", "room for manoeuvre"],
        ["entgegenkommen", "to meet halfway"],
        ["im Gegenzug", "in return"],
        ["ein Angebot ausschlagen", "to turn down an offer"],
      ],
    },
  },

  "nebenkosten-streit": {
    done: {
      title: "Die korrigierte Abrechnung",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will, dass du die korrigierte Abrechnung akzeptierst und deinen Widerspruch zurücknimmst.",
      complication:
        "Statt 640 Euro sollst du jetzt 210 Euro nachzahlen. Auf Nachfrage gibt er zu, dass die Kosten für den Hausmeister immer noch für zwölf Monate berechnet sind und nicht für sieben. Er würde das lieber „im nächsten Jahr verrechnen“.",
      learnerSituation:
        "Drei Wochen später ruft die Hausverwaltung dich an. Die Abrechnung wurde korrigiert. Du hast sie vor dir liegen, und der Posten „Hausmeister“ kommt dir immer noch zu hoch vor.",
      mission:
        "The new bill is much lower, but one item still looks wrong. Don't let yourself be put off until next year.",
      teaser: "The property management is calling with a new figure. It's lower. Is it right?",
      vocab: [
        ["der Posten", "item (on a bill)"],
        ["zu viel berechnet", "overcharged"],
        ["der Widerspruch", "objection"],
        ["etwas verrechnen", "to offset something"],
        ["Darauf bestehe ich.", "I insist on that."],
      ],
    },
    open: {
      title: "Die Belege, bitte",
      mode: "in-person",
      place: "Büro der Hausverwaltung in Düsseldorf",
      goal: "Will dir nur eine Zusammenfassung zeigen und den Termin schnell beenden.",
      complication:
        "Dass du die einzelnen Rechnungen sehen darfst, gibt er erst zu, wenn du darauf bestehst. Dann zeigt sich: Fast alles ist für zwölf Monate berechnet, obwohl du erst im Juni eingezogen bist. Er sagt, das sei ein Versehen.",
      learnerSituation:
        "Am Telefon seid ihr nicht weitergekommen. Heute sitzt du im Büro der Hausverwaltung, weil du die Belege zu deiner Abrechnung sehen willst.",
      mission:
        "You're there to see the actual invoices. Stay polite, don't settle for a summary, and get the correction in writing.",
      teaser: "The phone call led nowhere, so now you're sitting in their office.",
      vocab: [
        ["der Beleg", "receipt, supporting document"],
        ["Einsicht nehmen in", "to inspect (documents)"],
        ["das Versehen", "oversight, mistake"],
        ["etwas schriftlich bestätigen", "to confirm something in writing"],
        ["Das genügt mir nicht.", "That isn't enough for me."],
      ],
    },
  },

  vorstellungsgespraech: {
    done: {
      title: "Wir würden Sie gern nehmen",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will dir die Stelle anbieten und bis Freitag eine Antwort haben.",
      complication:
        "Das Gehalt liegt etwas unter dem, was für diese Stelle üblich ist, und anfangen sollst du schon in vier Wochen, obwohl deine Kündigungsfrist länger ist. Beim Gehalt gibt es Luft nach oben, wenn du es gut begründest.",
      learnerSituation:
        "Eine Woche nach dem Vorstellungsgespräch klingelt dein Telefon. Du hoffst auf eine Zusage, hast aber noch Fragen zu Gehalt und Startdatum.",
      mission: "You've got the offer. Negotiate salary and start date before you say yes.",
      teaser: "A week after the interview, your phone rings.",
      vocab: [
        ["die Zusage", "acceptance, offer"],
        ["die Vorstellung", "expectation, idea"],
        ["der frühestmögliche Termin", "the earliest possible date"],
        ["etwas zu schätzen wissen", "to appreciate something"],
        ["sich etwas überlegen", "to think something over"],
      ],
    },
    open: {
      title: "Ein Punkt ist offengeblieben",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Ist noch nicht überzeugt und will hören, wie du mit einem schwierigen Fall umgehen würdest.",
      complication:
        "Er beschreibt einen Fall: Eine Kundin ist verärgert, die Kollegin ist krank, und um 17 Uhr ist Abgabe. Er unterbricht dich mit Rückfragen. Am Ende bietet er dir einen Probetag an.",
      learnerSituation:
        "Ein paar Tage nach dem Vorstellungsgespräch ruft der Teamleiter dich an. Er ist noch unsicher und möchte eine Frage nachholen.",
      mission:
        "They're still undecided. Talk them through how you'd handle a difficult day, and ask about the trial day.",
      teaser: "The team lead is calling. There's one question left from your interview.",
      vocab: [
        ["Prioritäten setzen", "to set priorities"],
        ["jemanden vertreten", "to stand in for somebody"],
        ["die Abgabe", "deadline, submission"],
        ["in so einem Fall", "in a case like that"],
        ["der Probetag", "trial day"],
      ],
    },
  },
};
