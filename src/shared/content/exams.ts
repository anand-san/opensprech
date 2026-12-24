/**
 * Practice for the speaking and writing parts of the common German exams. The
 * tasks are our own, in the format of each exam; OpenSprech has nothing to do with
 * the Goethe-Institut, telc, BAMF or the DTZ.
 *
 * Scores: each criterion gets a band from A to E, turned into points here in
 * code. A part's result is a range, because a practice estimate isn't exact.
 */
export type ExamId = "goethe-a1" | "goethe-a2" | "goethe-b1" | "goethe-b2" | "telc-b1" | "dtz";
export type Band = "A" | "B" | "C" | "D" | "E";
export type Criterion = "task" | "interaction" | "vocabulary" | "grammar";

export const BAND_POINTS: Record<Band, number> = { A: 100, B: 75, C: 50, D: 25, E: 0 };

export const CRITERIA: Record<Criterion, { de: string; name: string; en: string }> = {
  task: {
    de: "Erfüllung",
    name: "Task",
    en: "Did you do what was asked, fully and at the right length?",
  },
  interaction: {
    de: "Kohärenz",
    name: "Coherence",
    en: "Does it hang together? If somebody spoke or wrote to you, did you react to that?",
  },
  vocabulary: {
    de: "Wortschatz",
    name: "Vocabulary",
    en: "Range and accuracy of your words for this level.",
  },
  grammar: {
    de: "Strukturen",
    name: "Grammar",
    en: "Range and accuracy of your sentences for this level.",
  },
};

export interface ExamPrompt {
  id: string;
  title: string;
  /** What the candidate sees, in German. */
  task: string;
  /** Points to cover. */
  points: string[];
  motif?: string;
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
  rule: string;
  /** A minimum for each skill, or for speaking alone. */
  pass?: number;
  speakingPass?: number;
  about: string;
  parts: ExamPart[];
}

const prompt = (
  id: string,
  title: string,
  task: string,
  points: string[],
  motif?: string,
): ExamPrompt => ({
  id,
  title,
  task,
  points,
  motif,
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
    rule: "You need 60% in each skill.",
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
        weight: 33,
        partner: PLAN_PARTNER,
        prompts: [
          prompt(
            "abschied",
            "Abschiedsfest",
            "Eine Teilnehmerin aus Ihrem Deutschkurs zieht in eine andere Stadt. Sie möchten zusammen ein kleines Abschiedsfest organisieren.",
            [
              "Wann und wo?",
              "Wen einladen?",
              "Essen und Getränke?",
              "Welches Geschenk?",
              "Wer macht was?",
            ],
          ),
          prompt(
            "hofflohmarkt",
            "Flohmarkt im Hof",
            "Im Mai soll im Hof Ihres Hauses ein Flohmarkt stattfinden. Sie beide organisieren ihn.",
            [
              "Welcher Tag?",
              "Wer darf mitmachen?",
              "Wie machen Sie auf den Flohmarkt aufmerksam?",
              "Kaffee und Kuchen?",
              "Was tun bei Regen?",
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
        weight: 67,
        partner: PRESENT_EXAMINER,
        prompts: [
          prompt(
            "reparieren",
            "Reparieren oder neu kaufen?",
            "Halten Sie einen kurzen Vortrag zum Thema „Reparieren oder neu kaufen?“.",
            [
              "Thema vorstellen und Inhalt erklären",
              "Eigene Erfahrungen",
              "Situation im Heimatland",
              "Vor- und Nachteile und Ihre Meinung",
              "Abschluss und Dank",
            ],
          ),
          prompt(
            "zu-hause-arbeiten",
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
            "nachbarn",
            "Muss man seine Nachbarn kennen?",
            "Halten Sie einen kurzen Vortrag zum Thema „Muss man seine Nachbarn kennen?“.",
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
            "neuer-job",
            "Die erste Woche",
            "Sie haben seit einer Woche einen neuen Job. Ihr Freund Samir sucht gerade eine Stelle. Schreiben Sie ihm eine E-Mail.",
            [
              "Erzählen Sie: Was machen Sie bei der Arbeit?",
              "Erklären Sie: Was ist noch schwierig für Sie?",
              "Geben Sie Samir einen Tipp für die Suche.",
            ],
          ),
          prompt(
            "kochkurs",
            "Zusammen in den Kochkurs",
            "Sie möchten einen Kochkurs machen, aber nicht allein. Schreiben Sie einer Freundin.",
            [
              "Erzählen Sie: Was ist das für ein Kurs?",
              "Erklären Sie: Warum möchten Sie den Kurs zusammen machen?",
              "Fragen Sie Ihre Freundin, welcher Tag ihr passt.",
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
            ["Ihre Meinung", "Gründe oder Beispiele"],
          ),
          prompt(
            "bargeld",
            "Nur noch mit Karte?",
            "Im Forum einer Zeitung lesen Sie: „Bargeld braucht heute niemand mehr. Man sollte es abschaffen.“ (Ralf) – Schreiben Sie Ihre Meinung.",
            ["Ihre Meinung", "Gründe oder Beispiele"],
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
            "verein",
            "Austritt aus dem Verein",
            "Sie sind Mitglied in einem Sportverein und ziehen bald in eine andere Stadt. Schreiben Sie an den Vereinsleiter, Herrn Arslan.",
            [
              "Sagen Sie, warum Sie austreten möchten",
              "Fragen Sie, bis wann Sie kündigen müssen",
              "Bedanken Sie sich für die Zeit im Verein",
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
    rule: "You need 135 of 225 points in the written exam and 45 of 75 in speaking. Writing is only part of the written exam.",
    speakingPass: 60,
    about:
      "Speaking in pairs: get to know each other, talk about a topic, plan together. Writing: one email.",
    parts: [
      {
        id: "kontakt",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 1: Einander kennenlernen",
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
        title: "Teil 2: Über ein Thema sprechen",
        en: "Say what you think about a topic and react to another view.",
        minutes: 4,
        weight: 40,
        partner:
          "Du bist ebenfalls Prüfungskandidat und hast zu dem Thema eine andere Meinung gelesen. Berichte kurz davon, frag nach der Meinung und den Erfahrungen der anderen Person und widersprich höflich an einer Stelle. Ihr duzt euch.",
        prompts: [
          prompt(
            "haustiere",
            "Haustiere in der Stadt",
            "Sie haben gelesen, was Miriam Kolb (41) sagt: „Ich habe selbst zwei Hunde, aber ich wohne auf dem Land. Große Hunde gehören nicht in eine Stadtwohnung. Sie brauchen viel Platz und müssen mehrmals am Tag nach draußen. Viele Leute arbeiten den ganzen Tag. Dann bellt der Hund, und die Nachbarn ärgern sich.“ Berichten Sie kurz davon und sprechen Sie darüber.",
            ["Was steht im Text?", "Ihre eigene Meinung", "Ihre Erfahrungen"],
          ),
          prompt(
            "fernsehen",
            "Serien statt Bücher",
            "Sie haben gelesen, was Jonas Reuter (29) sagt: „Mit Serien lernt man eine Sprache schneller als mit Büchern. Ich habe so Spanisch gelernt. Man hört, wie die Leute wirklich sprechen, und sieht dabei, was passiert. Mit einem Buch bin ich nach zehn Minuten müde.“ Berichten Sie kurz davon und sprechen Sie darüber.",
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
            "Ihr Freund Pavel schreibt: „Ich möchte einen Sprachkurs machen, weiß aber nicht, ob online oder in einer Sprachschule. Wie hast du Deutsch gelernt?“ Antworten Sie ihm.",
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
    rule: "You need 60% in each skill.",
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
            "In einer Gesprächsrunde geht es um die Frage: Sollte die Vier-Tage-Woche für alle eingeführt werden?",
            [
              "Sagen Sie, was Sie davon halten, und nennen Sie Gründe",
              "Gehen Sie auf die Argumente der anderen Person ein",
              "Ziehen Sie am Ende ein Fazit",
            ],
          ),
          prompt(
            "hausaufgaben",
            "Schule ohne Hausaufgaben",
            "In einer Gesprächsrunde geht es um die Frage: Sollte man Hausaufgaben abschaffen?",
            [
              "Sagen Sie, was Sie davon halten, und nennen Sie Gründe",
              "Gehen Sie auf die Argumente der anderen Person ein",
              "Ziehen Sie am Ende ein Fazit",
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
            "scooter",
            "E-Scooter zum Ausleihen",
            "Sie schreiben einen Forumsbeitrag zum Thema „E-Scooter zum Ausleihen in der Innenstadt“.",
            [
              "Sagen Sie, was Sie von diesen E-Scootern halten",
              "Erklären Sie, welche Probleme es damit gibt",
              "Schlagen Sie Regeln vor, die helfen könnten",
              "Erklären Sie, wer von diesen Regeln profitiert",
            ],
          ),
          prompt(
            "homeoffice",
            "Recht auf Homeoffice",
            "Sie schreiben einen Forumsbeitrag zum Thema „Recht auf Homeoffice“.",
            [
              "Nehmen Sie Stellung: Soll es ein Recht auf Homeoffice geben?",
              "Erklären Sie, warum viele zu Hause arbeiten möchten",
              "Beschreiben Sie, was aus Sicht der Betriebe dagegen spricht",
              "Schlagen Sie einen Kompromiss vor und begründen Sie ihn",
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
            "dienstplan",
            "Fehler im Dienstplan",
            "Sie arbeiten in einem Hotel. Laut Dienstplan sollen Sie an drei Wochenenden hintereinander arbeiten. Das war anders vereinbart. Schreiben Sie Ihrer Teamleiterin, Frau Seidel.",
            [
              "Beschreiben Sie, was vereinbart war und was im Plan steht",
              "Erklären Sie, warum das für Sie schwierig ist",
              "Schlagen Sie vor, wie man die Dienste tauschen kann",
              "Zeigen Sie, dass Sie die Lage im Team verstehen",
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
    rule: "You need 60 of 100 points overall, with at least 45 of 75 in the written parts and 15 of 25 in speaking. Writing alone has no minimum.",
    speakingPass: 60,
    about:
      "Speaking: ask and answer questions, talk about your life and plan together. Writing: a text message and an email.",
    parts: [
      {
        id: "fragen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 1: Fragen zur Person",
        en: "Ask four questions and answer four.",
        minutes: 3,
        weight: 20,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Bitte dein Gegenüber, die erste Frage zu stellen. Antworte jeweils in ein bis zwei einfachen Sätzen und stell dann selbst eine einfache Frage zur Person. Ihr stellt und beantwortet jeweils vier Fragen. Ihr duzt euch.",
        prompts: [
          prompt(
            "person",
            "Fragen zur Person",
            "Stellen Sie zu jedem Wort eine Frage und antworten Sie auf die Fragen Ihrer Partnerin oder Ihres Partners.",
            ["Frühstück?", "Nachbarn?", "Weg zur Arbeit?", "Urlaub?"],
          ),
        ],
      },
      {
        id: "erzaehlen",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 2: Von sich erzählen",
        en: "Tell the examiner about your life, then answer two questions.",
        minutes: 3,
        weight: 40,
        partner: PRESENT_EXAMINER,
        prompts: [
          prompt(
            "morgen",
            "Ihr Morgen",
            "Erzählen Sie: Wie sieht Ihr Morgen an einem Arbeitstag aus?",
            ["Aufstehen?", "Frühstück?", "Weg zur Arbeit?", "Allein oder mit der Familie?"],
          ),
          prompt(
            "regen",
            "Schlechtes Wetter",
            "Erzählen Sie: Was machen Sie bei schlechtem Wetter?",
            ["Zu Hause?", "Mit Freunden?", "Etwas kochen?", "Trotzdem rausgehen?"],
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
        weight: 40,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Ihr sucht einen gemeinsamen Termin. Du hast am Vormittag Arbeit, um 14 Uhr Training und ab 19 Uhr keine Zeit. Lehne einen Vorschlag mit Grund ab und mach einen Gegenvorschlag. Sprich in kurzen, einfachen Sätzen. Ihr duzt euch.",
        prompts: [
          prompt(
            "fahrrad",
            "Ein gebrauchtes Fahrrad",
            "Sie möchten am Samstag zusammen ein gebrauchtes Fahrrad ansehen. Wann haben Sie beide Zeit?",
            [
              "10–11 Uhr: Friseur",
              "13 Uhr: mit der Mutter telefonieren",
              "15–17 Uhr: frei",
              "18 Uhr: Kino",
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
            "schluessel",
            "Schlüssel vergessen",
            "Sie stehen vor Ihrer Haustür, aber Ihr Schlüssel liegt im Büro. Ihre Nachbarin Lena hat einen Ersatzschlüssel. Schreiben Sie ihr eine SMS.",
            [
              "Erklären Sie, was passiert ist",
              "Fragen Sie, wann Lena nach Hause kommt",
              "Schreiben Sie, wo Sie warten",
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
            "fenster",
            "Neue Fenster",
            "Ihr Vermieter, Herr Brandt, schreibt: Sie bekommen nächste Woche neue Fenster. Die Handwerker können am Dienstag oder am Donnerstag kommen. Antworten Sie ihm.",
            [
              "Danken Sie für die Nachricht",
              "Sagen Sie, welcher Tag Ihnen passt und warum",
              "Fragen Sie, wie lange die Arbeit dauert",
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
    rule: "You need 60 of 100 points across all four skills. No single skill has a minimum.",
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
        weight: 20,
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
        weight: 80,
        partner:
          "Du bist ebenfalls Prüfungskandidat. Die andere Person stellt dir Fragen zum Thema und bittet dich um etwas. Antworte in einem kurzen, einfachen Satz und stell danach selbst eine einfache Frage oder Bitte zum Thema. Ihr siezt euch.",
        prompts: [
          prompt(
            "einkaufen",
            "Thema: Einkaufen",
            "Fragen Sie und antworten Sie. Bitten Sie auch um etwas.",
            ["Markt", "Brot", "Preis", "Bitte: eine Tüte", "Bitte: den Kassenbon"],
          ),
          prompt(
            "wohnen",
            "Thema: Wohnen",
            "Fragen Sie und antworten Sie. Bitten Sie auch um etwas.",
            ["Zimmer", "Nachbarn", "Balkon", "Bitte: Fenster öffnen", "Bitte: leise sein"],
          ),
        ],
      },
      {
        id: "mitteilung",
        skill: "writing",
        kind: "writing",
        title: "Schreiben: Mitteilung",
        en: "Write a short message. The real exam also has a form to fill in.",
        minutes: 15,
        weight: 100,
        words: 30,
        prompts: [
          prompt(
            "schwimmkurs",
            "An das Schwimmbad",
            "Sie möchten schwimmen lernen. Schreiben Sie an das Schwimmbad.",
            [
              "Welchen Kurs suchen Sie?",
              "Wann haben Sie Zeit?",
              "Fragen Sie: Was kostet der Kurs?",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "dtz",
    name: "DTZ (A2–B1)",
    level: "B1",
    rule: "Since 1 November 2026, the Deutsch-Test für Zuwanderer gives you B1 only with B1 in speaking, B1 in writing or in listening and reading, and at least A2 in the other. Our range estimates how closely your work meets B1 criteria.",
    about:
      "The DTZ comes at the end of the integration course. You speak about yourself and a picture, plan together and write a letter or email.",
    parts: [
      {
        id: "vorstellen",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 1: Über sich sprechen",
        en: "Introduce yourself and answer a follow-up question.",
        minutes: 2,
        // For practice, weight the three speaking parts roughly by time.
        weight: 20,
        partner:
          "Du bist Prüferin oder Prüfer. Lass die Person in Ruhe erzählen. Stelle danach eine kurze Frage zu dem, was sie erzählt hat. Bedanke dich nach der Antwort und verabschiede dich. Du siezt die Person.",
        prompts: [
          prompt(
            "ueber-mich",
            "Das bin ich",
            "Stellen Sie sich vor. Erzählen Sie etwas über sich.",
            [
              "Name und Herkunft",
              "Wohnort",
              "Familie oder Freunde",
              "Arbeit oder Ausbildung",
              "Sprachen",
            ],
          ),
        ],
      },
      {
        id: "bild",
        skill: "speaking",
        kind: "monologue",
        title: "Teil 2: Über Erfahrungen sprechen",
        en: "Describe the scene in your own words. Then talk about your experience. The real exam shows you a photo and no text.",
        minutes: 3,
        weight: 30,
        partner:
          "Du bist Prüferin oder Prüfer. Lass die Person zuerst das Bild beschreiben. Frage dann nach ihren eigenen Erfahrungen mit dem Thema, falls sie noch nichts dazu gesagt hat. Stelle eine kurze Nachfrage und verabschiede dich nach der Antwort. Du siezt die Person.",
        prompts: [
          prompt(
            "kita-fruehstueck",
            "Frühstück in der Kita",
            "Auf dem Bild sitzen vier Kinder mit einer Erzieherin am Frühstückstisch. Ein Vater bringt einen Korb mit Äpfeln und Birnen.",
            [
              "Was sehen Sie auf dem Bild?",
              "Wie frühstücken Sie oder Ihre Kinder an einem normalen Tag?",
            ],
            "basket",
          ),
          prompt(
            "mittagspause",
            "Pause bei der Arbeit",
            "Auf dem Bild sind zwei Kollegen in der Teeküche. Einer trinkt Kaffee, der andere wärmt sein Essen in der Mikrowelle auf. Auf dem Tisch liegt ein Handy.",
            [
              "Was sehen Sie auf dem Bild?",
              "Wie verbringen Sie Ihre Pausen bei der Arbeit oder im Kurs?",
            ],
            "cup",
          ),
          prompt(
            "paket",
            "Ein Paket für die Nachbarin",
            "Auf dem Bild steht eine Frau mit einem großen Paket im Treppenhaus. Ihre Nachbarin öffnet die Tür und nimmt das Paket entgegen.",
            [
              "Was sehen Sie auf dem Bild?",
              "Wie helfen Sie sich in Ihrer Nachbarschaft gegenseitig?",
            ],
            "parcel",
          ),
          prompt(
            "wartebereich",
            "Im Bürgerbüro",
            "Auf dem Bild warten mehrere Menschen im Bürgerbüro. Ein Mann hält einen Zettel mit einer Nummer in der Hand und schaut auf die Anzeige an der Wand.",
            ["Was sehen Sie auf dem Bild?", "Wie war Ihr letzter Termin bei einer Behörde?"],
            "ticket",
          ),
        ],
      },
      {
        id: "planen",
        skill: "speaking",
        kind: "dialogue",
        title: "Teil 3: Gemeinsam etwas planen",
        en: "Make suggestions, listen to your partner and agree on a plan.",
        minutes: 6,
        weight: 50,
        partner: PLAN_PARTNER,
        prompts: [
          prompt(
            "kita-garten",
            "Ein Beet für die Kita",
            "Sie möchten mit anderen Eltern im Garten der Kita ein Gemüsebeet anlegen. Planen Sie die Aktion zusammen.",
            [
              "Wann treffen Sie sich?",
              "Was pflanzen Sie?",
              "Wer besorgt Pflanzen und Werkzeug?",
              "Wer gießt in den Ferien?",
            ],
          ),
          prompt(
            "einarbeitung",
            "Der erste Arbeitstag",
            "Am Montag fängt eine neue Kollegin in Ihrem Team an. Sie beide sollen ihr am ersten Tag alles zeigen.",
            [
              "Wer empfängt die Kollegin?",
              "Was muss sie zuerst wissen?",
              "Wen soll sie kennenlernen?",
              "Was machen Sie in der Mittagspause?",
            ],
          ),
          prompt(
            "fahrradkeller",
            "Platz im Fahrradkeller",
            "In Ihrem Haus ist der Fahrradkeller voll. Sie möchten mit den anderen Mietern aufräumen. Besprechen Sie, wie Sie das machen.",
            [
              "Wann aufräumen?",
              "Wie informieren Sie die anderen?",
              "Wie finden Sie heraus, wem die Fahrräder gehören?",
              "Was klären Sie mit der Hausverwaltung?",
            ],
          ),
          prompt(
            "lerngruppe",
            "Zusammen Deutsch üben",
            "Sie besuchen denselben Deutschkurs und möchten auch nach dem Unterricht gemeinsam üben. Planen Sie Ihr erstes Treffen.",
            [
              "Wann und wo?",
              "Wen laden Sie noch ein?",
              "Was möchten Sie üben?",
              "Wer bringt was mit?",
            ],
          ),
          prompt(
            "einkaufshilfe",
            "Hilfe nach einer Operation",
            "Ihr Nachbar darf nach einer Operation vier Wochen lang nichts Schweres tragen. Sie möchten ihm gemeinsam beim Einkaufen helfen.",
            [
              "Was braucht er?",
              "Wie oft einkaufen?",
              "Wie teilen Sie die Einkäufe auf?",
              "Wie regeln Sie die Bezahlung?",
            ],
          ),
        ],
      },
      {
        id: "brief",
        skill: "writing",
        kind: "writing",
        title: "Schreiben: Brief oder E-Mail",
        en: "Write a letter or email covering all four points.",
        minutes: 30,
        weight: 100,
        words: 80,
        prompts: [
          prompt(
            "abholen",
            "Abholung aus der Kita",
            "Nächste Woche arbeiten Sie länger als sonst. Ihre Schwester soll Ihr Kind aus der Kita abholen. Schreiben Sie der Kita-Leiterin, Frau Yilmaz.",
            [
              "Warum schreiben Sie?",
              "An welchen Tagen und um wie viel Uhr kommt Ihre Schwester?",
              "Wie heißt Ihre Schwester?",
              "Fragen Sie, ob Sie eine Vollmacht mitgeben müssen.",
            ],
          ),
          prompt(
            "wasserschaden",
            "Ein Wasserfleck an der Decke",
            "An der Decke in Ihrer Küche ist seit gestern ein feuchter Fleck. Er wird immer größer. Schreiben Sie Ihrem Vermieter, Herrn Weber.",
            [
              "Beschreiben Sie das Problem.",
              "Was haben Sie schon unternommen?",
              "Bitten Sie um schnelle Hilfe.",
              "Wann kann jemand in die Wohnung kommen?",
            ],
          ),
          prompt(
            "fundbuero",
            "Tasche im Bus vergessen",
            "Sie haben Ihre Tasche im Bus liegen lassen. Schreiben Sie an das Fundbüro der Stadtwerke.",
            [
              "Wann und mit welcher Linie sind Sie gefahren?",
              "Wie sieht die Tasche aus?",
              "Was ist in der Tasche?",
              "Wie kann man Sie erreichen?",
            ],
          ),
          prompt(
            "kurswechsel",
            "Vom Vormittagskurs in den Abendkurs",
            "Sie haben eine neue Stelle und können bald nicht mehr vormittags zum Deutschkurs kommen. Schreiben Sie an das Büro Ihrer Sprachschule.",
            [
              "Welchen Kurs besuchen Sie gerade?",
              "Warum möchten Sie wechseln?",
              "Ab wann haben Sie abends Zeit?",
              "Fragen Sie nach einem freien Platz.",
            ],
          ),
          prompt(
            "schichttausch",
            "Ein Termin am Freitag",
            "Am Freitag haben Sie einen wichtigen Termin. Sie möchten Ihre Schicht mit Ihrem Kollegen Ben tauschen. Schreiben Sie ihm.",
            [
              "Erklären Sie, warum Sie den Termin nicht verschieben können.",
              "Welche Schicht soll Ben übernehmen?",
              "Wann können Sie für ihn arbeiten?",
              "Bitten Sie um eine Antwort bis morgen.",
            ],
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

export type Readiness = "estimate" | "unknown" | "not-yet" | "close" | "ready";

export interface SkillReadiness {
  skill: "speaking" | "writing";
  /** null until every part has been tried once. */
  score: Score | null;
  tried: number;
  parts: number;
  verdict: Readiness;
}

export function skillTarget(exam: Exam, skill: ExamPart["skill"]) {
  return skill === "speaking" ? (exam.speakingPass ?? exam.pass) : exam.pass;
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
  const target = skillTarget(exam, skill);
  const verdict =
    target === undefined
      ? "estimate"
      : score.percent >= target + 10
        ? "ready"
        : score.percent >= target - 5
          ? "close"
          : "not-yet";
  return { skill, score, tried: tried.length, parts: parts.length, verdict };
}
