/**
 * What happened next. Somebody you've talked to comes back, and what they want
 * depends on how the first conversation went. They remember it, because they're
 * shown what was really said (lib/sequels.ts), so nothing here may claim what
 * was said or agreed: only what has happened since.
 *
 * As in scenes.json, "du" is always the learner. The person is known by now: {name}
 * is "Herr Weber" or "Lena", {namen} "Herrn Weber" ("bei Herrn Weber"), and {er|sie} picks the right word for a man or a woman.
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
  /** How people part here, when it isn't the way they did the first time. */
  bye?: string;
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
  goal: "Will, dass du die Rechnung über 140 Euro für die Reparatur bezahlst.",
  complication:
    "{Er|Sie} nennt die Reparatur eine „Kleinreparatur“, die du laut Mietvertrag bezahlen sollst. Erst wenn du nachfragst, schaut {er|sie} in den Vertrag: Dort steht, dass das nur für Dinge wie Wasserhähne und Schalter gilt, nicht für die Heizung, und nur bis 100 Euro. Dann entschuldigt {er|sie} sich und nimmt die Rechnung zurück.",
  learnerSituation:
    "Deine Heizung läuft endlich wieder. Aber heute lag ein Brief von der Hausverwaltung im Briefkasten: Du sollst 140 Euro für die Reparatur bezahlen. Du rufst {namen} an.",
  mission:
    "The heating works, but they've sent you a bill for 140 euros. Ask why you should pay it, and what your contract says.",
  teaser: "The heating works again. Now there's a bill for the repair, and it has your name on it.",
  vocab: [
    ["die Rechnung", "bill"],
    ["der Mietvertrag", "rental contract"],
    ["die Obergrenze", "upper limit"],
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
      goal: "Freut sich, dass du wieder da bist, und will dir das Franzbrötchen geben, das {er|sie} für dich zurückgelegt hat. Heute ist es ein Geschenk.",
      complication:
        "{Er|Sie} versteht die Zahl falsch und packt sechzehn Brötchen für 9,60 Euro ein, nicht sechs für 3,60 Euro. {Er|Sie} merkt es erst, wenn du es sagst oder nach dem Preis fragst. Am Ende fragt {er|sie}, ob du eine Quittung brauchst.",
      learnerSituation:
        "Ein paar Tage später bist du wieder in der Bäckerei. {name} kennt dich schon und hat etwas für dich. Du brauchst heute sechs Brötchen für das Frühstück im Büro.",
      mission:
        "{name} has kept something for you. Take it, buy six rolls for the office, and check what goes into the bag.",
      teaser: "{name} at the bakery has put something aside for you.",
      vocab: [
        ["zurücklegen", "to put aside"],
        ["das Frühstück", "breakfast"],
        ["zu viele", "too many"],
        ["die Tüte", "bag"],
        ["die Quittung", "receipt"],
      ],
    },
    open: {
      title: "Heute ist keine Schlange",
      mode: "in-person",
      place: "Bäckerei in Hamburg",
      goal: "Hat heute Zeit und will wissen, was du beim letzten Mal eigentlich haben wolltest.",
      complication:
        "Die Franzbrötchen sind noch im Ofen und in fünf Minuten fertig. {Er|Sie} fragt, ob du wartest oder etwas anderes nimmst, und empfiehlt dir etwas mit Nüssen.",
      learnerSituation:
        "Am nächsten Tag bist du wieder in der Bäckerei. Es ist ruhig, niemand steht hinter dir, und du hast Bargeld dabei. {name} erkennt dich.",
      mission:
        "Same bakery, no queue. Say what you wanted, and decide whether you wait five minutes for it.",
      teaser: "Same bakery, and {name} remembers you. This time there's nobody behind you.",
      vocab: [
        ["warten", "to wait"],
        ["der Ofen", "oven"],
        ["die Nuss, die Nüsse", "nut, nuts"],
        ["das Bargeld", "cash"],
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
        "{Er|Sie} kann nur am Sonntag, und da ist die Bibliothek zu. {Er|Sie} schlägt vor, dass ihr euch bei dir zu Hause trefft. {Er|Sie} fragt auch, ob noch jemand aus dem Kurs mitkommen darf.",
      learnerSituation:
        "Eine Woche später ist Pause im Deutschkurs. {name} sitzt neben dir und hat eine Idee. Nächste Woche habt ihr einen Test.",
      mission:
        "Agree on a day, a time and a place to study. It doesn't have to be your own kitchen.",
      teaser: "There's a test next week, and {name} from your course has an idea.",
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
        "{Er|Sie} hat deinen Namen vergessen, und das ist {ihm|ihr} peinlich. {Er|Sie} erzählt auch von sich und fragt dann, ob du mit zum Kaffeeautomaten kommst.",
      learnerSituation:
        "Beim nächsten Mal sitzt {name} im Deutschkurs wieder neben dir. Ihr wisst noch nicht viel voneinander. Es ist Pause.",
      mission: "Get to know each other properly this time. Ask something back.",
      teaser: "{name} from your German class is back, and has forgotten your name.",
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
      title: "Kleine Planänderung",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Ihr wolltet heute Abend zusammen ins Kino. Will dir sagen, dass der Film ausverkauft ist, und mit dir einen neuen Plan für heute machen.",
      complication:
        "{Er|Sie} schlägt zwei Sachen vor: einen anderen Film, der erst um 21:45 Uhr anfängt, oder ein gemeinsames Essen. {Er|Sie} fragt, was dir lieber ist und wo ihr euch trefft.",
      learnerSituation:
        "Heute ist euer Kinoabend. Du ziehst gerade die Schuhe an, da ruft {name} an.",
      mission:
        "Something's wrong with tonight's plan. Decide together what you do instead, and say where and when you meet.",
      teaser: "It's cinema night, and {name} calls just as you're leaving.",
      vocab: [
        ["ausverkauft", "sold out"],
        ["zu spät", "too late"],
        ["essen gehen", "to go out for a meal"],
        ["Beides ist gut.", "Either is fine."],
        ["der Eingang", "entrance"],
      ],
    },
    open: {
      title: "Neuer Versuch mit dem Kino",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will einen neuen Tag für das Kino finden und dieses Mal alles genau ausmachen.",
      complication:
        "Diesmal läuft ein anderer Film, und {er|sie} kann nur Dienstag oder Donnerstag. {Er|Sie} möchte noch eine Freundin mitbringen und fragt, ob das für dich in Ordnung ist.",
      learnerSituation:
        "Eine Woche später klingelt dein Handy. Mit dem Kino hat es noch nicht geklappt, und {name} hat einen neuen Vorschlag.",
      mission:
        "Find a day that works and agree on time and place. This time, repeat it at the end.",
      teaser: "{name} hasn't given up on the cinema.",
      vocab: [
        ["der Dienstag", "Tuesday"],
        ["der Donnerstag", "Thursday"],
        ["mitbringen", "to bring along"],
        ["in Ordnung", "all right"],
        ["Also, bis dann!", "See you then!"],
      ],
    },
  },

  "neu-im-haus": {
    done: {
      title: "Zwei Eier und etwas Zucker",
      mode: "in-person",
      place: "An deiner Wohnungstür",
      goal: "Backt gerade einen Kuchen und will sich bei dir zwei Eier und etwas Zucker leihen.",
      complication:
        "Zuerst fragt {er|sie}, wie dir die neue Wohnung gefällt. Dann kommt die Bitte. Wenn du keine Eier hast, überlegt {er|sie} laut: Heute ist Sonntag, die Supermärkte sind zu, vielleicht hat die Tankstelle welche. Zum Dank will {er|sie} dir später ein Stück Kuchen bringen und fragt, ob du Nüsse essen darfst.",
      learnerSituation:
        "Zwei Wochen später, am Sonntagvormittag. Es klingelt. {name} von nebenan steht vor deiner Tür.",
      mission:
        "{name} needs something for a cake. Say what you have and what you don't, and whether you'd like a piece later.",
      teaser: "{name} from next door is baking, and something is missing.",
      vocab: [
        ["das Ei, die Eier", "egg, eggs"],
        ["leihen", "to borrow, to lend"],
        ["der Zucker", "sugar"],
        ["die Nuss, die Nüsse", "nut, nuts"],
        ["ein Stück Kuchen", "a piece of cake"],
      ],
    },
    open: {
      title: "Die Kartons im Flur",
      mode: "in-person",
      place: "Hausflur in Kassel",
      goal: "Will freundlich sagen, dass deine Kartons nicht im Flur stehen dürfen, und dir beim Tragen helfen.",
      complication:
        "Der Hausmeister hat sich beschwert: Der Flur muss frei sein. {Er|Sie} fragt, wann die Kartons wegkommen. Die Papiertonne im Hof ist voll und wird erst am Mittwoch geleert, und große Kartons muss man vorher klein machen. Aber im Keller ist Platz, und {er|sie} hat den Schlüssel und Zeit.",
      learnerSituation:
        "Ein paar Tage später stehen deine leeren Kartons immer noch im Flur. {name} kommt gerade nach Hause und bleibt stehen.",
      mission:
        "Your boxes are in the way. Say sorry, find out where they can go, and say yes or no to some help.",
      teaser: "Your moving boxes are still in the hall, and {name} has noticed.",
      vocab: [
        ["der Karton, die Kartons", "cardboard box, boxes"],
        ["der Flur", "hallway"],
        ["der Keller", "basement"],
        ["die Papiertonne", "bin for paper"],
        ["tragen", "to carry"],
      ],
    },
  },

  "date-erstes-treffen": {
    done: {
      title: "Ein Anruf nach dem Date",
      mode: "incoming-call",
      place: "Am Telefon",
      bye: "Bis bald",
      goal: "Fand das erste Treffen schön und möchte dich wiedersehen.",
      complication:
        "{Er|Sie} schlägt Samstag vor, muss am Samstag aber bis sechs Uhr arbeiten. Danach geht es, oder am Sonntag. {Er|Sie} möchte, dass du dieses Mal sagst, was ihr macht. Wenn du nicht möchtest, ist das in Ordnung: Dann bedankt {er|sie} sich für das schöne Treffen.",
      learnerSituation:
        "Zwei Tage nach eurem ersten Date klingelt dein Handy. Es ist {name}. Am Telefon ist Deutsch gar nicht so leicht.",
      mission:
        "Say how you liked the first date, suggest something, and agree on a day and a time.",
      teaser: "{name} has been thinking about you, and is calling.",
      vocab: [
        ["sich wiedersehen", "to see each other again"],
        ["Es war sehr schön.", "It was really nice."],
        ["Wann hast du Zeit?", "When do you have time?"],
        ["Wollen wir … gehen?", "Shall we go …?"],
        ["Ich freue mich.", "I'm looking forward to it."],
      ],
    },
    open: {
      title: "Noch ein Versuch",
      mode: "incoming-call",
      place: "Am Telefon",
      bye: "Bis bald",
      goal: "Möchte dich noch einmal treffen, weil beim ersten Mal so wenig Zeit war.",
      complication:
        "{Er|Sie} war beim ersten Treffen nervös und sagt das auch. {Er|Sie} fragt, was du am Wochenende gern machst, und schlägt dann ein Konzert vor, weil {er|sie} glaubt, dass dir das gefällt. Möchtest du lieber etwas Ruhiges, ist {er|sie} froh und sagt, dass {er|sie} laute Orte eigentlich auch nicht mag. Wenn du nicht möchtest, ist das in Ordnung: Dann bedankt {er|sie} sich.",
      learnerSituation:
        "Zwei Tage nach eurem ersten Date klingelt dein Handy. Es ist {name}. Beim ersten Mal habt ihr nicht viel voneinander erfahren.",
      mission:
        "Tell them what you like doing, and find something you'd both enjoy. Or say no, kindly.",
      teaser: "The first date went by too fast. {name} would like to try again.",
      vocab: [
        ["nervös", "nervous"],
        ["das Wochenende", "weekend"],
        ["Was machst du gern?", "What do you like doing?"],
        ["ruhig", "quiet"],
        ["Das passt mir gut.", "That suits me well."],
      ],
    },
  },

  "paar-was-essen-wir": {
    done: {
      title: "Bringst du noch etwas mit?",
      mode: "incoming-call",
      place: "Am Telefon – du bist im Supermarkt",
      goal: "Ist zu Hause in der Küche und will, dass du noch drei Dinge mitbringst: Milch, Zwiebeln und Brot.",
      complication:
        "{Er|Sie} nennt die drei Dinge nicht auf einmal, sondern eins nach dem anderen, und verwechselt dabei etwas: Zuerst sagt {er|sie} Knoblauch, meint aber Zwiebeln. {Er|Sie} merkt es erst, wenn du nachfragst oder alles wiederholst. Am Ende verrät {er|sie}, dass heute Abend Freunde zum Essen kommen: Ihr seid zu viert.",
      learnerSituation:
        "Am nächsten Abend stehst du im Supermarkt, und der Laden macht bald zu. Dein Handy klingelt. Es ist {name}.",
      mission: "Find out what you need to buy, and repeat the list before you hang up.",
      teaser: "You're at the supermarket when {name} calls. Something is missing at home.",
      vocab: [
        ["mitbringen", "to bring along"],
        ["die Zwiebel", "onion"],
        ["der Knoblauch", "garlic"],
        ["Brauchen wir noch etwas?", "Do we need anything else?"],
        ["zu viert", "four of us"],
      ],
    },
    open: {
      title: "Der Kühlschrank ist immer noch leer",
      mode: "in-person",
      place: "Eure Küche",
      goal: "Will nicht mehr jeden Abend lange überlegen, was es zu essen gibt, sondern einen Plan für die Woche.",
      complication:
        "{Er|Sie} hat eine Idee: Jeder kocht zweimal in der Woche. Aber {er|sie} kann mittwochs nicht, da ist Sport. Freitags möchte {er|sie} lieber essen gehen. Dann fragt {er|sie}, was du am besten kochen kannst und ob du heute anfängst.",
      learnerSituation:
        "Am nächsten Abend steht ihr wieder in der Küche, und der Kühlschrank ist immer noch leer. {name} sieht dich an.",
      mission: "Decide who cooks tonight and on which days, and say what you can cook.",
      teaser: "It's evening again, and the fridge is still empty. {name} has an idea.",
      vocab: [
        ["der Plan", "plan"],
        ["zweimal in der Woche", "twice a week"],
        ["Ich kann gut … kochen.", "I'm good at cooking …"],
        ["am Mittwoch", "on Wednesday"],
        ["essen gehen", "to eat out"],
      ],
    },
  },

  "arztpraxis-anmeldung": {
    done: {
      title: "Ein Termin zur Kontrolle",
      mode: "outgoing-call",
      place: "Am Telefon – Hausarztpraxis",
      goal: "Will mit dir einen Termin zur Kontrolle ausmachen.",
      complication:
        "{Er|Sie} fragt zuerst, wie es deinem Rücken geht. Frei ist nur am Dienstag um 7:40 Uhr oder am Donnerstag um 17:30 Uhr. Am Mittwochnachmittag ist die Praxis zu. Du sollst zehn Minuten früher da sein und deine Versicherungskarte mitbringen, weil ein neues Quartal angefangen hat.",
      learnerSituation:
        "Zwei Wochen später tut dein Rücken noch ein bisschen weh. Du rufst in der Praxis an. {name} ist am Telefon.",
      mission:
        "Say how your back is and ask for an appointment. Choose a time, and repeat it at the end.",
      teaser: "Your back still hurts a little. {name} is at the front desk when you call.",
      vocab: [
        ["die Kontrolle", "check-up"],
        ["besser", "better"],
        ["Das passt mir gut.", "That suits me well."],
        ["früher", "earlier"],
        ["mitbringen", "to bring along"],
      ],
    },
    open: {
      title: "Auf dem Formular fehlt etwas",
      mode: "in-person",
      place: "Hausarztpraxis in Nürnberg",
      goal: "Will das Formular mit dir fertig ausfüllen, bevor du zur Ärztin gehst.",
      complication:
        "Es fehlen noch deine Telefonnummer und zwei Antworten: Nimmst du Medikamente? Hast du Allergien? Die Telefonnummer versteht {er|sie} beim ersten Mal falsch und liest sie dir zur Kontrolle vor. Danach bist du gleich dran, in Zimmer zwei.",
      learnerSituation:
        "Du sitzt im Wartezimmer. {name} ruft deinen Namen und geht mit dir in ein Zimmer nebenan. Dort liegt dein Formular.",
      mission:
        "Something is missing on your form. Answer the questions, and check that your phone number is right.",
      teaser: "{name} is calling you out of the waiting room. It's about your form.",
      vocab: [
        ["ausfüllen", "to fill in"],
        ["das Medikament", "medicine"],
        ["die Allergie", "allergy"],
        ["die Telefonnummer", "phone number"],
        ["Sie sind dran.", "It's your turn."],
      ],
    },
  },

  /* ── A2 ──────────────────────────────────────────────────────────────── */

  "paket-beim-nachbarn": {
    done: {
      title: "Die Orchidee",
      mode: "in-person",
      place: "Deine Wohnungstür in Düsseldorf",
      goal: "Fährt morgen in den Urlaub und will, dass du zwei Wochen lang {seine|ihre} Blumen gießt und den Briefkasten leerst.",
      complication:
        "{Er|Sie} hat genaue Vorstellungen: montags und donnerstags, und die Orchidee bekommt nur ganz wenig Wasser. {Er|Sie} will dir den Schlüssel sofort geben.",
      learnerSituation:
        "Ein paar Tage später klingelt es bei dir. Vor der Tür steht {name} aus dem 2. Stock, mit einem Schlüssel in der Hand. Du hilfst gern, aber übernächsten Donnerstag bist du selbst nicht da.",
      mission:
        "{He|She}'s going away and needs your help. Say yes if you like, but make clear when you can't, and check what the plants need.",
      teaser: "{name} from the second floor is at your door, with a key in {his|her} hand.",
      vocab: [
        ["die Blumen gießen", "to water the plants"],
        ["den Briefkasten leeren", "to empty the letterbox"],
        ["zweimal in der Woche", "twice a week"],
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
        "Der Name auf dem Paket ist nass geworden, und man kann ihn kaum lesen. {Er|Sie} fragt, was du bestellt hast, von welcher Firma und wie groß es ist. {Er|Sie} hat es eilig.",
      learnerSituation:
        "Am nächsten Abend klingelt es bei dir. Vor der Tür steht {name} aus dem 2. Stock mit einem Paket. Vielleicht ist es deins.",
      mission:
        "{He|She} has a parcel and can't read the name. Say what you ordered, and find out whether it's yours.",
      teaser: "{name} rings your bell. {He|She}'s holding a parcel, and isn't sure whose it is.",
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
        "{Er|Sie} fragt, was du mitgebracht hast. Es gibt fast nur noch Würstchen aus Schweinefleisch. Dann will {er|sie}, dass du gleich beim Volleyball mitspielst, obwohl du gerade erst angekommen bist.",
      learnerSituation:
        "Es ist Samstag, und du bist beim Grillen. Du kennst hier nur {namen}. {Er|Sie} steht am Grill und winkt dir zu.",
      mission:
        "You made it. Talk to your host, find something you can eat, and decide about volleyball.",
      teaser: "It's Saturday, the grill is hot, and {name} is the only person you know.",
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
        "Am Rheinufer war kein Platz mehr, deshalb sind alle in einen Park gegangen. {Er|Sie} erklärt den Weg ein bisschen durcheinander. Außerdem fehlt noch etwas zu trinken.",
      learnerSituation:
        "Es ist Samstagnachmittag, und {name} ruft an. Im Hintergrund hörst du Musik: Heute wird gegrillt.",
      mission:
        "They're at the barbecue and asking about you. Say whether you're coming. If you are, make sure you know where to go.",
      teaser:
        "It's Saturday, there's music in the background, and {name} wants to know where you are.",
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
        "Es kostet 25 Euro mehr als gedacht, weil {er|sie} noch etwas an der Schaltung gemacht hat, ohne dich vorher anzurufen. Wenn du ruhig sagst, dass du das nicht gut findest, kommt {er|sie} dir mit dem Preis entgegen. Heute macht {er|sie} um 18 Uhr zu, und morgen ist die Werkstatt geschlossen.",
      learnerSituation:
        "Dein Fahrrad ist seit ein paar Tagen in der Werkstatt. Jetzt ruft dich {name} aus der Werkstatt an.",
      mission:
        "Your bike is ready, but there's a catch. Find out what was done, say what you think of it, and arrange when you pick it up.",
      teaser: "{name} from the bike shop is calling. The good news first.",
      vocab: [
        ["die Schaltung", "gears"],
        ["teurer als", "more expensive than"],
        ["ohne mich zu fragen", "without asking me"],
        ["abholen", "to pick up"],
        ["Bis wann hast du auf?", "How late are you open?"],
      ],
    },
    open: {
      title: "Was soll ich denn nun machen?",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will wissen, was {er|sie} an deinem Rad reparieren soll und was es höchstens kosten darf.",
      complication:
        "{Er|Sie} nennt drei Preise: nur den Platten flicken 20 Euro, Platten und Bremsen 55 Euro, alles zusammen mit der Kette 85 Euro. Wird nur geflickt, ist das Rad morgen fertig, sonst übermorgen um 17 Uhr. Ohne ein klares Ja von dir fängt {er|sie} nicht an. {Er|Sie} redet schnell, weil Kunden warten.",
      learnerSituation:
        "Es ist noch nicht klar, was an deinem Fahrrad repariert werden soll. Jetzt ruft dich {name} aus der Werkstatt an und will es genau wissen.",
      mission: "Decide what gets repaired and what it may cost, and ask when it will be ready.",
      teaser: "{name} from the bike shop is calling, and needs a clear answer.",
      vocab: [
        ["der Platten", "flat tyre"],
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
      goal: "Muss schnell das Auto wegfahren und will, dass du so lange auf den Laden aufpasst.",
      complication:
        "{Er|Sie} erklärt alles in Eile: nichts verkaufen, niemanden hinter die Theke lassen, Kunden sollen kurz warten. {Er|Sie} vergisst zu sagen, was du machen sollst, wenn das Telefon klingelt. Wenn du nicht willst, versteht {er|sie} das, fragt aber noch einmal.",
      learnerSituation:
        "Du bist wieder in deinem Späti. {name} kennt dich inzwischen. Heute wirkt {er|sie} nervös und schaut immer wieder aus dem Fenster.",
      mission:
        "You're asked to mind the shop for two minutes. Make sure you know what to do, or say no nicely.",
      teaser: "{name} at the Späti knows you by now. Today {he|she} needs a favour.",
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
        "Limo und Chips kosten zusammen 6,50 Euro, aber {er|sie} kann einen 50-Euro-Schein nicht wechseln: In der Kasse sind nur noch 30 Euro. {Er|Sie} schlägt vor, dass du noch etwas kaufst und ab 10 Euro mit Karte zahlst, oder dass du beim nächsten Mal bezahlst.",
      learnerSituation:
        "Du bist wieder im Späti bei {namen}. Beim letzten Mal war es mit dem Bezahlen schwierig, deshalb hast du heute Bargeld dabei: einen 50-Euro-Schein. Du möchtest eine Limo und Chips.",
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
        "Der Techniker ist krank. Ein anderer kann nur übermorgen zwischen 8 und 14 Uhr. Dass du bis dahin einen Heizlüfter leihen kannst, sagt {er|sie} erst, wenn du fragst. Vielleicht kann auch der Hausmeister die Tür aufmachen.",
      learnerSituation:
        "Zwei Tage später ist deine Heizung immer noch kalt. Da ruft {name} von der Hausverwaltung an: Mit dem Termin gibt es ein Problem. Du arbeitest jeden Tag bis 17 Uhr.",
      mission:
        "The repair slot has changed, and you're at work then. Find a solution, and ask what you can do until it's warm again.",
      teaser: "{name} from the property management is calling back. The repair slot has changed.",
      vocab: [
        ["verschieben", "to postpone"],
        ["der Heizlüfter", "fan heater"],
        ["der Hausmeister", "caretaker"],
        ["bis dahin", "until then"],
        ["etwas früher oder später", "a bit earlier or later"],
      ],
    },
    open: {
      title: "Rückfrage zu deiner Heizung",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Will den Techniker bestellen und braucht dafür noch Angaben: seit wann die Heizung kalt ist, in welchen Räumen und wann jemand zu Hause ist.",
      complication:
        "Im Computer steht ein falsches Stockwerk: ein anderes als das, das du beim ersten Mal genannt hast. Hast du keins genannt, dann der dritte Stock links. Außerdem fragt {er|sie}, ob du die Heizkörper schon entlüftet hast. Erst wenn alles stimmt, nennt {er|sie} den Termin: übermorgen zwischen 8 und 12 Uhr.",
      learnerSituation:
        "Deine Heizung ist immer noch kalt, und beim ersten Anruf ist einiges offengeblieben. Jetzt ruft {name} von der Hausverwaltung dich zurück.",
      mission:
        "They need details before anybody can come. Correct what's wrong, and get a firm appointment.",
      teaser:
        "{name} from the property management is calling back. Something in the file isn't right.",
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
      place: "Küche im Erdgeschoss, bei deinem Gegenüber zu Hause",
      goal: "Will mit dir Kaffee trinken und dich bitten, {ihm|ihr} zu zeigen, wie man jemanden per Video anruft: {Er|Sie} möchte {seine|ihre} Enkelin sehen.",
      complication:
        "{Er|Sie} versteht die Wörter nicht, die man dafür benutzt: App, Link, Kamera freigeben. {Er|Sie} will alles Schritt für Schritt hören und schreibt mit. Zwischendurch erzählt {er|sie}, wie das Haus früher war.",
      learnerSituation:
        "{name} aus dem Erdgeschoss hat dich zum Kaffee eingeladen. Auf dem Tisch liegt ein neues Handy.",
      mission:
        "{He|She}'d like to video-call {his|her} granddaughter and doesn't know how. Explain it step by step, in plain words.",
      teaser: "{name} from the ground floor has made coffee. And {he|she} has a new phone.",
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
        "Im Fahrradkeller ist Platz. Wenn du keinen Schlüssel hast und freundlich bist, leiht {er dir seinen|sie dir ihren}. {Er|Sie} sagt, dass eine Nachbarin gestern fast über das Rad gestolpert ist.",
      learnerSituation:
        "Ein paar Tage später kommst du nach Hause. Dein Fahrrad steht im Hausflur, und {name} aus dem Erdgeschoss wartet schon daneben. Deinen Kellerschlüssel hast du immer noch nicht gefunden.",
      mission:
        "The bike has to go, today. Listen to why it bothers {him|her}, and find a place for it together.",
      teaser: "{name} from the ground floor is waiting for you, next to your bike.",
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
      title: "Du bist unter den letzten beiden",
      mode: "incoming-call",
      place: "Am Telefon",
      goal: "Muss sich zwischen dir und einer anderen Person entscheiden und will wissen, warum {er|sie} dich nehmen soll.",
      complication:
        "{Er|Sie} möchte heute noch die Schufa-Auskunft und drei Gehaltsabrechnungen. Einziehen sollst du schon in zwei Wochen. Über das Datum lässt {er|sie} mit sich reden.",
      learnerSituation:
        "Drei Tage nach der Besichtigung ruft {name} dich an. Du möchtest die Wohnung sehr gern haben. Aus deinem jetzigen Mietvertrag kommst du aber erst in drei Monaten raus.",
      mission:
        "It's between you and somebody else. Say why you're the right choice, and negotiate the move-in date.",
      teaser: "{name} is calling about the flat. It's between you and one other person.",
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
        "Die Miete ist jetzt 60 Euro höher als in der Anzeige: 840 Euro kalt, mit Nebenkosten und Heizung 1.060 Euro. Wenn du fragst, warum, sagt {er|sie}: neue Fenster. {Er|Sie} möchte bis morgen Abend eine Antwort.",
      learnerSituation:
        "Eine Woche nach der Besichtigung ruft {name} dich an. Damals hattet ihr nur zwei Minuten. Jetzt hat jemand anderes abgesagt.",
      mission:
        "You get a second chance at the flat. Introduce yourself properly, and ask about the higher rent.",
      teaser: "{name} is calling about the flat. Somebody else has dropped out.",
      vocab: [
        ["absagen", "to cancel, to say no"],
        ["die Anzeige", "ad"],
        ["das Einkommen", "income"],
        ["die Bedenkzeit", "time to think"],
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
        "{Er|Sie} fragt, ob du dich wirklich ausgeruht hast und was du genommen hast. {Er|Sie} möchte dir Blut abnehmen und schreibt dich bis Mittwoch krank. Ab wann du wieder Sport machen darfst, sagt {er|sie} nur, wenn du fragst.",
      learnerSituation:
        "Es ist Montag. Du hustest immer noch und schläfst schlecht. Du sitzt wieder bei {namen} im Sprechzimmer.",
      mission:
        "You're not better yet. Describe what has changed, and ask what happens next and how long you should stay at home.",
      teaser: "It's Monday, and you're still coughing. Back to {name}.",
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
        "{Er|Sie} fragt, ab welchem Tag du krank bist und ob dein Arbeitgeber schon Bescheid weiß. Für die Tage davor kann {er|sie} dich nur ausnahmsweise und höchstens drei Tage rückwirkend krankschreiben.",
      learnerSituation:
        "Am nächsten Tag bist du noch einmal bei {namen} in der Praxis. Es geht dir nicht besser, und mit der Krankschreibung ist noch nicht alles geklärt.",
      mission:
        "Say what's still missing, from which day you need it, and how you're feeling today.",
      teaser: "Back at the practice with {name}, because something is still missing.",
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
        "Das Sommerfest ist nächsten Freitag von 14 bis 18 Uhr. {Er|Sie} sucht noch Eltern, die helfen: einen Kuchen backen, von 15 bis 16 Uhr am Grill stehen oder ab 18 Uhr aufräumen. Am liebsten hätte {er|sie} dich beim Aufräumen, denn das will niemand.",
      learnerSituation:
        "Einige Wochen später holst du deinen Sohn von der Kita ab. {name} kommt mit einer Liste auf dich zu. Am Tag vom Sommerfest hast du nur bis 17 Uhr Zeit.",
      mission:
        "Hear how your son is doing, ask something about it, and choose a job for the summer party that fits your day.",
      teaser: "You're picking up your son, and {name} comes towards you with a list.",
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
        "Die Gruppe trifft sich ein halbes Jahr lang dienstags und donnerstags von 8 Uhr bis 8:45 Uhr, und du sollst ihn dann pünktlich bringen. {Er|Sie} fragt, welche Sprachen ihr zu Hause sprecht. Dass die Förderung nichts kostet, sagt {er|sie} nur, wenn du fragst.",
      learnerSituation:
        "Beim letzten Mal war nicht genug Zeit. Heute sitzt du mit {namen} im Büro der Kita, und ihr sprecht noch einmal über deinen Sohn. Du fängst morgens um 8 Uhr an zu arbeiten.",
      mission:
        "Ask what the language support means for your son: when, how long, what it costs. Then say yes or no, and why.",
      teaser: "{name} would like to finish the talk you started, with more time.",
      vocab: [
        ["die Sprachförderung", "language support"],
        ["zu Hause sprechen wir …", "at home we speak …"],
        ["die Unterschrift", "signature"],
        ["Das schaffe ich nicht.", "I can't manage that."],
        ["es mal versuchen", "to give it a try"],
      ],
    },
  },

  /* ── B2 ──────────────────────────────────────────────────────────────── */

  "kunde-lieferung-verspaetet": {
    done: {
      title: "Noch ein Auftrag, aber mit Rabatt",
      mode: "incoming-call",
      place: "Am Telefon – du bist im Büro",
      goal: "Will eine Spülmaschine für das Café kaufen und dafür einen ordentlichen Rabatt, weil beim ersten Mal so viel schiefgegangen ist.",
      complication:
        "Die Spülmaschine kostet 2.400 Euro, und {er|sie} verlangt zwanzig Prozent Rabatt. Wie viel du geben darfst, weiß {er|sie} nicht. Mit „Das geht leider nicht“ gibt {er|sie} sich nicht zufrieden. Mit einem guten Grund und einem Gegenangebot schon. {Er|Sie} braucht sie in spätestens zwei Wochen und will den Liefertermin diesmal schriftlich.",
      learnerSituation:
        "Drei Wochen später ruft {name} wieder an. Das Café läuft gut, und jetzt fehlt noch eine Spülmaschine. Du darfst höchstens zehn Prozent Rabatt geben, Lieferung und Einbau auch kostenlos.",
      mission:
        "Win the order without giving away too much: explain your limit, make a counter-offer, and confirm the delivery date.",
      teaser:
        "{name} is back on the line. The café is doing well, and there's another order in it.",
      vocab: [
        ["der Rabatt", "discount"],
        ["das Gegenangebot", "counter-offer"],
        ["der Einbau", "installation"],
        ["der Spielraum", "room for manoeuvre"],
        ["Ich kann Ihnen anbieten, …", "I can offer you …"],
      ],
    },
    open: {
      title: "Der Auftrag steht auf der Kippe",
      mode: "incoming-call",
      place: "Am Telefon – du bist im Büro",
      goal: "Will den Auftrag stornieren und das Geld zurückhaben.",
      complication:
        "{Er|Sie} hat schon ein Angebot von einer anderen Firma auf dem Tisch. Noch eine Entschuldigung will {er|sie} nicht hören. {Er|Sie} bleibt nur, wenn du ein festes Datum nennst und etwas anbietest, falls es wieder nicht klappt. Wenn du das nicht kannst, will {er|sie} wissen, wann das Geld zurück ist.",
      learnerSituation:
        "Am nächsten Morgen ruft {name} wieder an und klingt sehr entschlossen. Inzwischen weißt du mehr: Der Backofen ist da und kann am Freitag um neun geliefert werden.",
      mission:
        "The customer wants to cancel. Tell them what has changed since yesterday, and give them a good reason to stay.",
      teaser: "{name} is calling again, and this time it's about cancelling the order.",
      vocab: [
        ["stornieren", "to cancel (an order)"],
        ["das Angebot", "offer, quote"],
        ["verbindlich", "binding, definite"],
        ["die Entschädigung", "compensation"],
        ["Sie können sich darauf verlassen.", "You can rely on it."],
      ],
    },
  },

  "vermieter-eigenbedarf": {
    done: {
      title: "Geld für einen schnellen Auszug",
      mode: "in-person",
      place: "Deine Wohnung in Frankfurt",
      goal: "Will, dass du heute einen Aufhebungsvertrag unterschreibst und schon in vier Monaten ausziehst.",
      complication:
        "{Er|Sie} bietet dir 1.500 Euro, wenn du früher gehst. Es ist mehr möglich, bis zu 4.000 Euro, aber nur, wenn du gute Gründe nennst: höhere Miete, Umzugskosten, wenig Zeit für die Suche. {Er|Sie} drängt auf eine Unterschrift noch heute. Wenn du sagst, dass du den Vertrag erst prüfen lassen willst, akzeptiert {er|sie} eine Woche Bedenkzeit.",
      learnerSituation:
        "Die Kündigung ist mit der Post gekommen, und du hast noch mehrere Monate Zeit. Heute steht {name} wieder vor der Tür, mit einem Vertrag in der Hand.",
      mission:
        "You're being offered money to leave early. Negotiate, give reasons, and don't sign anything today.",
      teaser: "{name} is at the door again, with a contract and an offer.",
      vocab: [
        ["der Aufhebungsvertrag", "agreement to end a contract"],
        ["die Bedenkzeit", "time to think it over"],
        ["die Umzugskosten", "moving costs"],
        ["etwas prüfen lassen", "to have something checked"],
        ["Darüber lässt sich reden.", "We can talk about that."],
      ],
    },
    open: {
      title: "Ein Brief ohne Grund",
      mode: "outgoing-call",
      place: "Am Telefon",
      goal: "Will, dass du den Brief einfach akzeptierst und in drei Monaten ausziehst.",
      complication:
        "In dem Brief steht kein Grund, und die Frist ist zu kurz: Nach sechs Jahren sind es mindestens sechs Monate. {Er|Sie} nennt das „eine Formsache“ und wird ungeduldig. Erst wenn du ruhig sagst, was fehlt, oder den Mieterverein erwähnst, verspricht {er|sie} einen neuen Brief.",
      learnerSituation:
        "Heute lag ein Brief von {namen} im Briefkasten: Du sollst in drei Monaten ausziehen. Ein Grund steht nicht darin. Du wohnst seit sechs Jahren hier und rufst an.",
      mission:
        "The letter gives no reason and too little time. Say so calmly, and ask for a new one that's correct.",
      teaser: "A letter from {name} has arrived, and something in it can't be right.",
      vocab: [
        ["die Kündigungsfrist", "notice period"],
        ["unwirksam", "invalid"],
        ["der Mieterverein", "tenants' association"],
        ["einen Grund angeben", "to give a reason"],
        ["Das sehe ich anders.", "I see that differently."],
      ],
    },
  },

  gehaltsgespraech: {
    done: {
      title: "Das Kleingedruckte",
      mode: "in-person",
      place: "Büro deiner Führungskraft in Frankfurt am Main",
      goal: "Will schriftlich festhalten, was ihr besprochen habt, und dir dafür mehr Verantwortung geben: Du sollst zwei neue Kollegen einarbeiten.",
      complication:
        "Im Entwurf steht, dass alles erst in sechs Monaten gilt und nur, „wenn es die wirtschaftliche Lage erlaubt“. {Er|Sie} hofft, dass du das nicht ansprichst. Wenn du nachhakst, lässt sich über das Datum reden, über den Satz nur mit einem guten Vorschlag.",
      learnerSituation:
        "Zwei Wochen nach dem Gehaltsgespräch bittet dich {name} noch einmal ins Büro. Auf dem Tisch liegt ein Blatt Papier, das du unterschreiben sollst.",
      mission:
        "They want your signature. Find out what the vague sentence means, and what you get for the extra work.",
      teaser: "{name} has put it in writing. Read it before you sign.",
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
      goal: "Hat sich noch einmal Gedanken gemacht und will dir etwas anbieten, ohne das Gehalt zu erhöhen.",
      complication:
        "{Er|Sie} bietet einen Tag mehr Homeoffice und eine Weiterbildung an. Über Geld spricht {er|sie} erst, wenn du belegst, was dein Projekt der Firma gebracht hat. Ein Kollege hat {ihm|ihr} gesagt, dass du dich woanders umschaust, und {er|sie} fragt danach.",
      learnerSituation:
        "Einen Monat nach dem ersten Gespräch sitzt du wieder bei {namen}. Dein Projekt hat der Firma inzwischen einen neuen Kunden gebracht.",
      mission:
        "A month later, with a better argument. Use it, and decide what you make of the offer.",
      teaser: "A month later {name} wants to talk again, and you have a new argument.",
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
        "Statt 640 Euro sollst du jetzt 210 Euro nachzahlen. Auf Nachfrage gibt {er|sie} zu, dass die Kosten für den Hausmeister immer noch für zwölf Monate berechnet sind und nicht für sieben: 240 Euro statt 140 Euro. {Er|Sie} würde das lieber „im nächsten Jahr verrechnen“.",
      learnerSituation:
        "Drei Wochen später ruft {name} von der Hausverwaltung dich an. Die Abrechnung wurde korrigiert. Du hast sie vor dir liegen, und der Posten „Hausmeister“ kommt dir immer noch zu hoch vor.",
      mission:
        "The new bill is much lower, but one item still looks wrong. Don't let yourself be put off until next year.",
      teaser: "{name} is calling with a new figure. It's lower. Is it right?",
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
        "Dass du die einzelnen Rechnungen sehen darfst, gibt {er|sie} erst zu, wenn du darauf bestehst. Dann zeigt sich: Fast alles ist für zwölf Monate berechnet, obwohl du erst im Juni eingezogen bist. {Er|Sie} sagt, das sei ein Versehen.",
      learnerSituation:
        "Am Telefon seid ihr nicht weitergekommen. Heute sitzt du bei {namen} im Büro der Hausverwaltung, weil du die Belege zu deiner Abrechnung sehen willst.",
      mission:
        "You're there to see the actual invoices. Stay polite, don't settle for a summary, and get the correction in writing.",
      teaser: "The phone call led nowhere, so now you're sitting in {name}'s office.",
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
        "Das Angebot liegt zehn Prozent unter dem Gehalt, das du im ersten Gespräch genannt hast. Hast du keins genannt, sind es 46.000 Euro im Jahr. Wenn du es gut begründest, sind bis zu acht Prozent mehr drin, aber das sagt {er|sie} nicht von sich aus. Anfangen sollst du schon in vier Wochen, und auch darüber kann man reden.",
      learnerSituation:
        "Eine Woche nach dem Vorstellungsgespräch ruft {name} dich an. Du hoffst auf eine Zusage, aber nicht um jeden Preis. Bei deiner jetzigen Firma hast du drei Monate Kündigungsfrist.",
      mission: "You've got the offer. Negotiate salary and start date before you say yes.",
      teaser: "It's a week after the interview, and {name} is calling.",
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
        "{Er|Sie} beschreibt einen Fall: Eine Kundin ist verärgert, die Kollegin ist krank, und um 17 Uhr muss alles fertig sein. {Er|Sie} unterbricht dich mit Rückfragen. Am Ende bietet {er|sie} dir einen bezahlten Probetag an: nächsten Mittwoch von 9 bis 15 Uhr, im Team, bei dem du arbeiten würdest.",
      learnerSituation:
        "Ein paar Tage nach dem Vorstellungsgespräch ruft {name} dich an. Eine Frage ist noch offen.",
      mission:
        "They're still undecided. Talk them through how you'd handle a difficult day, and ask about the trial day.",
      teaser: "{name} is calling. There's one question left from your interview.",
      vocab: [
        ["Prioritäten setzen", "to set priorities"],
        ["jemanden vertreten", "to stand in for somebody"],
        ["der Abgabetermin", "deadline"],
        ["in so einem Fall", "in a case like that"],
        ["der Probetag", "trial day"],
      ],
    },
  },
};
