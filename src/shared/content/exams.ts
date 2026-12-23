/**
 * Practice for the speaking and writing parts of the common German exams. The
 * tasks are our own, in the format of each exam; Moin has nothing to do with
 * the Goethe-Institut or telc.
 *
 * Scores: each criterion gets a band from A to E, turned into points here in
 * code. A part's result is a range, because a practice estimate isn't exact.
 */
export type ExamId = "goethe-a1" | "goethe-a2" | "goethe-b1" | "goethe-b2" | "telc-b1";
export type Band = "A" | "B" | "C" | "D" | "E";
export type Criterion = "task" | "interaction" | "vocabulary" | "grammar";

export const BAND_POINTS: Record<Band, number> = { A: 100, B: 75, C: 50, D: 25, E: 0 };

export const CRITERIA: Record<Criterion, { de: string; en: string }> = {
  task: { de: "Erfüllung", en: "Did you do what was asked, fully and at the right length?" },
  interaction: { de: "Kohärenz", en: "Does it hang together? Did you react to the other person?" },
  vocabulary: { de: "Wortschatz", en: "Range and accuracy of your words for this level." },
  grammar: { de: "Strukturen", en: "Range and accuracy of your sentences for this level." },
};

export interface ExamPrompt {
  id: string;
  title: string;
  /** What the candidate sees, in German. */
  task: string;
  /** Points to cover. */
  points: string[];
}

export interface ExamPart {
  id: string;
  skill: "speaking" | "writing";
  /** dialogue: a partner talks with you. monologue: you present, then answer questions. */
  kind: "dialogue" | "monologue" | "writing";
  title: string;
  en: string;
  minutes: number;
  /** Weight within its skill. */
  weight: number;
  /** Writing: how long the text should be. */
  words?: number;
  /** How the partner or examiner behaves, for the model. */
  partner?: string;
  prompts: ExamPrompt[];
}

export interface Exam {
  id: ExamId;
  name: string;
  level: "A1" | "A2" | "B1" | "B2";
  /** Percent needed in each skill. */
  pass: number;
  about: string;
  parts: ExamPart[];
}

const prompt = (id: string, title: string, task: string, points: string[]): ExamPrompt => ({
  id,
  title,
  task,
  points,
});

const PLAN_PARTNER =
  "Du bist ebenfalls Prüfungskandidat und planst mit der anderen Person gemeinsam. Mach eigene Vorschläge, reagiere auf ihre Vorschläge, sei auch einmal anderer Meinung und schlage eine Alternative vor. Am Ende einigt ihr euch. Ihr duzt euch.";
const PRESENT_EXAMINER =
  "Du bist Prüferin oder Prüfer. Die Person hält zuerst einen kurzen Vortrag; unterbrich nicht. Danach gibst du eine kurze, freundliche Rückmeldung zum Inhalt und stellst genau eine Frage. Nach der Antwort stellst du noch eine zweite Frage. Danach bedankst du dich und beendest das Gespräch. Du siezt.";

export const EXAMS: Exam[] = [
  {
    id: "goethe-b1",
    name: "Goethe-Zertifikat B1",
    level: "B1",
    pass: 60,
    about:
      "Speaking: plan something together, give a short talk, answer questions. Writing: two emails and a forum post.",
    parts: [
      {
        id: "planen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 1: Gemeinsam etwas planen",
        en: "Plan something with a partner. Suggest, react, agree.",
        minutes: 3,
        weight: 40,
        partner: PLAN_PARTNER,
        prompts: [
          prompt(
            "abschied",
            "Abschiedsfest",
            "Eine Kollegin aus Ihrem Deutschkurs zieht in eine andere Stadt. Sie möchten zusammen ein kleines Abschiedsfest organisieren.",
            [
              "Wann und wo?",
              "Wen einladen?",
              "Essen und Getränke?",
              "Welches Geschenk?",
              "Wer macht was?",
            ],
          ),
          prompt(
            "krankenbesuch",
            "Besuch im Krankenhaus",
            "Ein Freund liegt seit einer Woche im Krankenhaus. Sie möchten ihn zusammen besuchen und ihm eine Freude machen.",
            [
              "Wann besuchen?",
              "Wie hinkommen?",
              "Was mitbringen?",
              "Wie lange bleiben?",
              "Was danach?",
            ],
          ),
          prompt(
            "ausflug",
            "Ausflug mit dem Kurs",
            "Ihr Deutschkurs möchte am letzten Tag einen gemeinsamen Ausflug machen. Sie beide sollen ihn planen.",
            [
              "Wohin?",
              "Womit fahren?",
              "Was kostet es?",
              "Essen unterwegs?",
              "Bei schlechtem Wetter?",
            ],
          ),
          prompt(
            "umzug",
            "Beim Umzug helfen",
            "Ein gemeinsamer Freund zieht am Samstag um und hat Sie beide um Hilfe gebeten.",
            ["Wann anfangen?", "Wer hat ein Auto?", "Wer hilft noch?", "Was essen?", "Was kaufen?"],
          ),
        ],
      },
      {
        id: "praesentieren",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 2 und 3: Ein Thema präsentieren",
        en: "Talk for about three minutes, then answer two questions.",
        minutes: 5,
        weight: 60,
        partner: PRESENT_EXAMINER,
        prompts: [
          prompt(
            "handy-kinder",
            "Brauchen Kinder ein eigenes Handy?",
            "Präsentieren Sie das Thema „Brauchen Kinder ein eigenes Handy?“.",
            [
              "Thema vorstellen und Inhalt erklären",
              "Eigene Erfahrungen",
              "Situation im Heimatland",
              "Vor- und Nachteile und Ihre Meinung",
              "Abschluss und Dank",
            ],
          ),
          prompt(
            "homeoffice",
            "Arbeiten von zu Hause",
            "Präsentieren Sie das Thema „Arbeiten von zu Hause“.",
            [
              "Thema vorstellen und Inhalt erklären",
              "Eigene Erfahrungen",
              "Situation im Heimatland",
              "Vor- und Nachteile und Ihre Meinung",
              "Abschluss und Dank",
            ],
          ),
          prompt(
            "auto",
            "Leben ohne Auto",
            "Präsentieren Sie das Thema „Ist ein Leben ohne Auto möglich?“.",
            [
              "Thema vorstellen und Inhalt erklären",
              "Eigene Erfahrungen",
              "Situation im Heimatland",
              "Vor- und Nachteile und Ihre Meinung",
              "Abschluss und Dank",
            ],
          ),
          prompt(
            "selbst-kochen",
            "Selbst kochen oder bestellen?",
            "Präsentieren Sie das Thema „Selbst kochen oder Essen bestellen?“.",
            [
              "Thema vorstellen und Inhalt erklären",
              "Eigene Erfahrungen",
              "Situation im Heimatland",
              "Vor- und Nachteile und Ihre Meinung",
              "Abschluss und Dank",
            ],
          ),
        ],
      },
      {
        id: "email-privat",
        skill: "writing",
        kind: "writing",
        title: "Aufgabe 1: E-Mail an Freunde",
        en: "An informal email that covers three points.",
        minutes: 20,
        weight: 40,
        words: 80,
        prompts: [
          prompt(
            "neue-wohnung",
            "Die neue Wohnung",
            "Sie sind letzte Woche umgezogen. Eine Freundin konnte nicht helfen, weil sie krank war. Schreiben Sie ihr eine E-Mail.",
            [
              "Beschreiben Sie: Wie war der Umzug?",
              "Begründen Sie: Was gefällt Ihnen in der Wohnung besonders gut?",
              "Machen Sie einen Vorschlag für ein Treffen.",
            ],
          ),
          prompt(
            "konzert",
            "Das Konzert",
            "Sie waren am Wochenende auf einem Konzert. Ihr Freund wollte mitkommen, musste aber arbeiten. Schreiben Sie ihm.",
            [
              "Beschreiben Sie: Wie war das Konzert?",
              "Begründen Sie: Was war für Sie der schönste Moment?",
              "Schlagen Sie vor, was Sie bald zusammen machen können.",
            ],
          ),
        ],
      },
      {
        id: "forum",
        skill: "writing",
        kind: "writing",
        title: "Aufgabe 2: Meinung im Forum",
        en: "Give your opinion on a comment, with reasons.",
        minutes: 25,
        weight: 40,
        words: 80,
        prompts: [
          prompt(
            "einkaufen-sonntag",
            "Einkaufen am Sonntag",
            "Im Forum einer Fernsehsendung lesen Sie: „In anderen Ländern haben die Geschäfte jeden Tag geöffnet. Bei uns sollte das auch so sein!“ (Jana) – Schreiben Sie Ihre Meinung.",
            ["Ihre Meinung", "Gründe und Beispiele", "Erfahrungen aus Ihrem Land"],
          ),
          prompt(
            "bargeld",
            "Nur noch mit Karte?",
            "Im Forum einer Zeitung lesen Sie: „Bargeld braucht heute niemand mehr. Man sollte es abschaffen.“ (Ralf) – Schreiben Sie Ihre Meinung.",
            ["Ihre Meinung", "Gründe und Beispiele", "Erfahrungen aus Ihrem Land"],
          ),
        ],
      },
      {
        id: "email-formell",
        skill: "writing",
        kind: "writing",
        title: "Aufgabe 3: Formelle E-Mail",
        en: "A short, polite message with a reason.",
        minutes: 15,
        weight: 20,
        words: 40,
        prompts: [
          prompt(
            "kurs-absagen",
            "Nicht zum Kurs",
            "Ihre Kursleiterin, Frau Berger, hat Sie zu einem Beratungsgespräch eingeladen. Sie können zu diesem Termin nicht kommen. Schreiben Sie an Frau Berger.",
            [
              "Entschuldigen Sie sich höflich",
              "Nennen Sie den Grund",
              "Bitten Sie um einen neuen Termin",
            ],
          ),
          prompt(
            "chef-frei",
            "Ein freier Tag",
            "Sie brauchen nächste Woche einen freien Tag. Schreiben Sie Ihrem Chef, Herrn Lang.",
            [
              "Nennen Sie den Tag",
              "Erklären Sie den Grund",
              "Sagen Sie, wer Ihre Arbeit übernimmt",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "telc-b1",
    name: "telc Deutsch B1",
    level: "B1",
    pass: 60,
    about:
      "Speaking in pairs: get to know each other, talk about a topic, plan together. Writing: one letter.",
    parts: [
      {
        id: "kontakt",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 1: Kontaktaufnahme",
        en: "Get to know your partner. Ask and answer.",
        minutes: 3,
        weight: 20,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Ihr lernt euch kennen. Beantworte Fragen kurz mit erfundenen, glaubwürdigen Angaben und stell selbst passende Gegenfragen zu Herkunft, Wohnen, Familie, Arbeit, Sprachen und Reisen. Ihr duzt euch.",
        prompts: [
          prompt(
            "kennenlernen",
            "Sich kennenlernen",
            "Unterhalten Sie sich mit Ihrer Partnerin oder Ihrem Partner. Folgende Themen helfen Ihnen.",
            [
              "Name und Herkunft",
              "Wohnort und Wohnung",
              "Familie",
              "Arbeit oder Studium",
              "Wo Deutsch gelernt?",
              "Andere Länder",
            ],
          ),
        ],
      },
      {
        id: "thema",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 2: Gespräch über ein Thema",
        en: "Say what you think about a topic and react to another view.",
        minutes: 4,
        weight: 40,
        partner:
          "Du bist ebenfalls Prüfungskandidat und hast zu dem Thema eine andere Meinung gelesen. Berichte kurz davon, frag nach der Meinung und den Erfahrungen der anderen Person und widersprich höflich an einer Stelle. Ihr duzt euch.",
        prompts: [
          prompt(
            "haustiere",
            "Haustiere in der Stadt",
            "Sie haben gelesen: „Große Hunde gehören nicht in eine Stadtwohnung.“ Berichten Sie und sprechen Sie darüber.",
            ["Was steht im Text?", "Ihre eigene Meinung", "Ihre Erfahrungen"],
          ),
          prompt(
            "fernsehen",
            "Serien statt Bücher",
            "Sie haben gelesen: „Mit Serien lernt man eine Sprache schneller als mit Büchern.“ Berichten Sie und sprechen Sie darüber.",
            ["Was steht im Text?", "Ihre eigene Meinung", "Ihre Erfahrungen"],
          ),
        ],
      },
      {
        id: "planen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 3: Gemeinsam etwas planen",
        en: "Solve a task together.",
        minutes: 4,
        weight: 40,
        partner: PLAN_PARTNER,
        prompts: [
          prompt(
            "sommerfest",
            "Sommerfest im Haus",
            "Sie möchten mit den Nachbarn ein Sommerfest im Hof feiern. Planen Sie zusammen.",
            ["Wann?", "Einladung?", "Essen und Getränke?", "Musik?", "Regen?", "Aufräumen?"],
          ),
          prompt(
            "wochenende",
            "Besuch am Wochenende",
            "Eine Bekannte aus einer anderen Stadt besucht Sie am Wochenende. Planen Sie das Programm.",
            ["Abholen", "Wo schlafen?", "Was ansehen?", "Essen gehen?", "Kosten?"],
          ),
        ],
      },
      {
        id: "brief",
        skill: "writing",
        kind: "writing",
        title: "Schreiben: E-Mail",
        en: "Answer an email and cover all four points.",
        minutes: 30,
        weight: 100,
        words: 100,
        prompts: [
          prompt(
            "besuch-mainz",
            "Antwort an eine Freundin",
            "Ihre Freundin Carla schreibt: „Ich habe endlich eine Stelle in Deutschland gefunden! Ab September wohne ich in Mainz. Ich bin so aufgeregt. Hast du Tipps für mich?“ Antworten Sie ihr.",
            [
              "Freude über die Nachricht",
              "Ein Tipp für die Wohnungssuche",
              "Was Sie am Anfang schwierig fanden",
              "Vorschlag für einen Besuch",
            ],
          ),
          prompt(
            "sprachkurs",
            "Antwort an einen Freund",
            "Ihr Freund Pavel schreibt: „Ich möchte einen Sprachkurs machen, weiß aber nicht, ob online oder in einer Schule. Wie hast du Deutsch gelernt?“ Antworten Sie ihm.",
            [
              "Wie Sie gelernt haben",
              "Was gut und was schlecht daran war",
              "Ihr Rat für ihn",
              "Angebot, zusammen zu üben",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "goethe-b2",
    name: "Goethe-Zertifikat B2",
    level: "B2",
    pass: 60,
    about:
      "Speaking: a four-minute talk and a discussion. Writing: a forum post and a formal message.",
    parts: [
      {
        id: "vortrag",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 1: Vortrag halten",
        en: "Talk for about four minutes, then answer questions.",
        minutes: 6,
        weight: 50,
        partner: PRESENT_EXAMINER,
        prompts: [
          prompt(
            "lebenslang",
            "Lernen im Erwachsenenalter",
            "Halten Sie einen kurzen Vortrag über „Lernen im Erwachsenenalter“.",
            [
              "Beschreiben Sie mehrere Formen",
              "Beschreiben Sie eine Form genauer",
              "Nennen Sie Vor- und Nachteile und bewerten Sie sie",
            ],
          ),
          prompt(
            "reisen",
            "Umweltfreundlich reisen",
            "Halten Sie einen kurzen Vortrag über „Umweltfreundlich reisen“.",
            [
              "Beschreiben Sie mehrere Möglichkeiten",
              "Beschreiben Sie eine Möglichkeit genauer",
              "Nennen Sie Vor- und Nachteile und bewerten Sie sie",
            ],
          ),
          prompt(
            "wohnformen",
            "Moderne Wohnformen",
            "Halten Sie einen kurzen Vortrag über „Moderne Wohnformen“.",
            [
              "Beschreiben Sie mehrere Formen",
              "Beschreiben Sie eine Form genauer",
              "Nennen Sie Vor- und Nachteile und bewerten Sie sie",
            ],
          ),
        ],
      },
      {
        id: "diskussion",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 2: Diskussion führen",
        en: "Defend a position, react, and find a conclusion.",
        minutes: 5,
        weight: 50,
        partner:
          "Du bist ebenfalls Prüfungskandidat und diskutierst über die Frage. Vertritt die Gegenposition zu dem, was die andere Person sagt, mit Argumenten und Beispielen auf B2-Niveau. Reagiere auf ihre Argumente, frag nach und fasse am Ende kurz zusammen. Ihr siezt euch.",
        prompts: [
          prompt(
            "vier-tage",
            "Vier-Tage-Woche",
            "Sie sind in einem Debattierclub und diskutieren über die Frage: Sollte die Vier-Tage-Woche für alle eingeführt werden?",
            [
              "Tauschen Sie Standpunkte und Argumente aus",
              "Reagieren Sie auf Ihr Gegenüber",
              "Fassen Sie zusammen: Sind Sie dafür oder dagegen?",
            ],
          ),
          prompt(
            "hausaufgaben",
            "Schule ohne Hausaufgaben",
            "Sie sind in einem Debattierclub und diskutieren über die Frage: Sollte man Hausaufgaben abschaffen?",
            [
              "Tauschen Sie Standpunkte und Argumente aus",
              "Reagieren Sie auf Ihr Gegenüber",
              "Fassen Sie zusammen: Sind Sie dafür oder dagegen?",
            ],
          ),
        ],
      },
      {
        id: "forum",
        skill: "writing",
        kind: "writing",
        title: "Teil 1: Forumsbeitrag",
        en: "A reasoned post of about 150 words.",
        minutes: 50,
        weight: 60,
        words: 150,
        prompts: [
          prompt(
            "verpackung",
            "Plastikverpackungen",
            "Sie schreiben einen Forumsbeitrag zum Thema „Verbot von Plastikverpackungen im Supermarkt“.",
            [
              "Äußern Sie Ihre Meinung",
              "Begründen Sie, warum Verpackungen ein Problem sind",
              "Nennen Sie andere Möglichkeiten",
              "Nennen Sie Vorteile dieser Möglichkeiten",
            ],
          ),
          prompt(
            "homeoffice",
            "Recht auf Homeoffice",
            "Sie schreiben einen Forumsbeitrag zum Thema „Recht auf Homeoffice“.",
            [
              "Äußern Sie Ihre Meinung",
              "Begründen Sie, warum viele zu Hause arbeiten möchten",
              "Nennen Sie andere flexible Lösungen",
              "Nennen Sie Vorteile dieser Lösungen",
            ],
          ),
        ],
      },
      {
        id: "nachricht",
        skill: "writing",
        kind: "writing",
        title: "Teil 2: Formelle Nachricht",
        en: "A diplomatic message of about 100 words.",
        minutes: 25,
        weight: 40,
        words: 100,
        prompts: [
          prompt(
            "praktikum",
            "Verspätetes Projekt",
            "Sie machen ein Praktikum. Ihr Projektbericht wird nicht rechtzeitig fertig. Schreiben Sie Ihrer Vorgesetzten, Frau Seidel.",
            [
              "Bitten Sie um Verständnis",
              "Erklären Sie, warum es länger dauert",
              "Machen Sie einen Vorschlag für das weitere Vorgehen",
              "Zeigen Sie Verständnis für ihre Situation",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "goethe-a2",
    name: "Goethe-Zertifikat A2",
    level: "A2",
    pass: 60,
    about:
      "Speaking: questions about you, tell something about your life, plan together. Writing: a text message and an email.",
    parts: [
      {
        id: "erzaehlen",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 2: Von sich erzählen",
        en: "Tell the examiner about your life, then answer two questions.",
        minutes: 3,
        weight: 50,
        partner: PRESENT_EXAMINER,
        prompts: [
          prompt(
            "wochenende",
            "Was machen Sie am Wochenende?",
            "Erzählen Sie: Was machen Sie am Wochenende?",
            ["Freunde treffen?", "Sport?", "Einkaufen und kochen?", "Ausruhen?"],
          ),
          prompt(
            "geld",
            "Was machen Sie mit Ihrem Geld?",
            "Erzählen Sie: Was machen Sie mit Ihrem Geld?",
            ["Miete und Essen?", "Kleidung?", "Reisen?", "Sparen?"],
          ),
        ],
      },
      {
        id: "planen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 3: Gemeinsam planen",
        en: "Find a time that works for both of you.",
        minutes: 3,
        weight: 50,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Ihr sucht einen gemeinsamen Termin. Du hast am Vormittag Arbeit, um 14 Uhr einen Arzttermin und ab 19 Uhr keine Zeit. Lehne einen Vorschlag mit Grund ab und mach einen Gegenvorschlag. Sprich in kurzen, einfachen Sätzen. Ihr duzt euch.",
        prompts: [
          prompt(
            "geschenk",
            "Ein Geschenk kaufen",
            "Sie möchten am Samstag zusammen ein Geschenk für einen Freund kaufen. Finden Sie einen Termin.",
            [
              "9–11 Uhr: Deutschkurs",
              "12 Uhr: Mittagessen mit der Familie",
              "16 Uhr: frei",
              "18 Uhr: Sport",
            ],
          ),
        ],
      },
      {
        id: "sms",
        skill: "writing",
        kind: "writing",
        title: "Teil 1: SMS",
        en: "A short message that covers three points.",
        minutes: 15,
        weight: 50,
        words: 25,
        prompts: [
          prompt(
            "verspaetung",
            "Zu spät",
            "Sie sind unterwegs zu Ihrer Freundin Lena, aber der Bus fährt nicht. Schreiben Sie ihr eine SMS.",
            [
              "Entschuldigen Sie sich, dass Sie zu spät kommen",
              "Schreiben Sie, warum",
              "Nennen Sie eine neue Uhrzeit",
            ],
          ),
        ],
      },
      {
        id: "email",
        skill: "writing",
        kind: "writing",
        title: "Teil 2: E-Mail",
        en: "A polite reply that covers three points.",
        minutes: 15,
        weight: 50,
        words: 35,
        prompts: [
          prompt(
            "einladung-chef",
            "Einladung zur Feier",
            "Ihre Chefin, Frau Vogt, hat Sie zu ihrer Geburtstagsfeier eingeladen. Schreiben Sie ihr eine E-Mail.",
            [
              "Bedanken Sie sich und sagen Sie, dass Sie kommen",
              "Fragen Sie, ob Sie jemanden mitbringen dürfen",
              "Fragen Sie nach dem Weg",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "goethe-a1",
    name: "Goethe-Zertifikat A1",
    level: "A1",
    pass: 60,
    about:
      "Speaking: introduce yourself, ask for information, make requests. Writing: a short message.",
    parts: [
      {
        id: "vorstellen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 1: Sich vorstellen",
        en: "Introduce yourself. Then spell something.",
        minutes: 2,
        weight: 40,
        partner:
          "Du bist Prüferin oder Prüfer. Bitte die Person, sich vorzustellen. Danach bittest du sie, ihren Nachnamen zu buchstabieren, und fragst nach einer Telefonnummer (sie darf eine erfinden). Sprich sehr einfach und langsam. Du siezt.",
        prompts: [
          prompt("vorstellen", "Sich vorstellen", "Stellen Sie sich vor.", [
            "Name?",
            "Alter?",
            "Land?",
            "Wohnort?",
            "Sprachen?",
            "Beruf?",
            "Hobby?",
          ]),
        ],
      },
      {
        id: "fragen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 2 und 3: Fragen und Bitten",
        en: "Ask questions and make polite requests.",
        minutes: 3,
        weight: 60,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Die andere Person stellt dir Fragen zum Thema und bittet dich um etwas. Antworte in einem kurzen, einfachen Satz und stell danach selbst eine einfache Frage oder Bitte zum Thema. Ihr siezt euch.",
        prompts: [
          prompt(
            "essen",
            "Thema: Essen und Trinken",
            "Fragen Sie und antworten Sie. Bitten Sie auch um etwas.",
            [
              "Frühstück",
              "Fleisch",
              "Lieblingsessen",
              "Bitte: das Wasser",
              "Bitte: die Speisekarte",
            ],
          ),
          prompt(
            "wochenende",
            "Thema: Wochenende",
            "Fragen Sie und antworten Sie. Bitten Sie auch um etwas.",
            ["Samstag", "Sport", "Familie", "Bitte: helfen", "Bitte: anrufen"],
          ),
        ],
      },
      {
        id: "mitteilung",
        skill: "writing",
        kind: "writing",
        title: "Schreiben: Mitteilung",
        en: "A short message, about 30 words.",
        minutes: 15,
        weight: 100,
        words: 30,
        prompts: [
          prompt(
            "tourismus",
            "An die Touristeninformation",
            "Sie möchten im August nach Dresden fahren. Schreiben Sie an die Touristeninformation.",
            ["Warum schreiben Sie?", "Informationen über Kultur und Museen", "Hoteladressen"],
          ),
        ],
      },
    ],
  },
];

export const EXAM_BY_ID = new Map(EXAMS.map((exam) => [exam.id, exam]));

export function findPart(examId: string, partId: string) {
  const exam = EXAM_BY_ID.get(examId as ExamId);
  const part = exam?.parts.find((p) => p.id === partId);
  return exam && part ? { exam, part } : null;
}

export type Bands = Record<Criterion, Band>;

/** A score in percent, with the range a practice estimate deserves. */
export interface Score {
  percent: number;
  low: number;
  high: number;
}

/** One task's score. */
export function scoreBands(bands: Bands): Score {
  // A task that wasn't done scores nothing at all, as in the real exams
  if (bands.task === "E") return { percent: 0, low: 0, high: 0 };
  const values = Object.values(bands).map((band) => BAND_POINTS[band]);
  const percent = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  return { percent, low: Math.max(0, percent - 8), high: Math.min(100, percent + 8) };
}

export type Readiness = "unknown" | "not-yet" | "close" | "ready";

export interface SkillReadiness {
  skill: "speaking" | "writing";
  /** null until every part has been tried once. */
  score: Score | null;
  tried: number;
  parts: number;
  verdict: Readiness;
}

/** A skill's result from the latest scores per part. */
export function readiness(
  exam: Exam,
  skill: "speaking" | "writing",
  latest: ReadonlyMap<string, Score>,
): SkillReadiness {
  const parts = exam.parts.filter((p) => p.skill === skill);
  const tried = parts.filter((p) => latest.has(p.id));
  if (tried.length < parts.length) {
    return { skill, score: null, tried: tried.length, parts: parts.length, verdict: "unknown" };
  }
  const total = parts.reduce((sum, p) => sum + p.weight, 0);
  const of = (key: keyof Score) =>
    Math.round(parts.reduce((sum, p) => sum + latest.get(p.id)![key] * p.weight, 0) / total);
  const score = { percent: of("percent"), low: of("low"), high: of("high") };
  // "ready" keeps a margin: an estimate just over the line isn't a pass yet
  const verdict =
    score.percent >= exam.pass + 10
      ? "ready"
      : score.percent >= exam.pass - 5
        ? "close"
        : "not-yet";
  return { skill, score, tried: tried.length, parts: parts.length, verdict };
}
