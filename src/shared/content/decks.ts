/** Starter decks: words and phrases by situation. Each line: German | English | example. */
export interface DeckEntry {
  de: string;
  en: string;
  example: string;
}
export interface Deck {
  id: string;
  title: string;
  en: string;
  level: string;
  entries: DeckEntry[];
}

function deck(id: string, title: string, en: string, level: string, lines: string): Deck {
  return {
    id,
    title,
    en,
    level,
    entries: lines
      .trim()
      .split("\n")
      .map((line) => {
        const [de = "", meaning = "", example = ""] = line.split("|").map((part) => part.trim());
        return { de, en: meaning, example };
      }),
  };
}

export const DECKS: Deck[] = [
  deck(
    "ankommen",
    "Ankommen",
    "Your first week",
    "A1",
    `
die Adresse | address | Meine Adresse ist Goethestraße 12.
der Schlüssel | key | Wo ist mein Schlüssel?
die Haltestelle | stop | Die Haltestelle ist gleich um die Ecke.
der Ausweis | ID card | Haben Sie Ihren Ausweis dabei?
die Unterschrift | signature | Hier fehlt noch Ihre Unterschrift.
der Termin | appointment | Ich habe um zehn Uhr einen Termin.
Wie schreibt man das? | How do you spell that? | Entschuldigung, wie schreibt man das?
Können Sie das bitte wiederholen? | Could you repeat that? | Können Sie das bitte wiederholen? Es war zu schnell.
langsam | slowly | Können Sie bitte langsam sprechen?
geöffnet | open | Das Amt ist nur bis zwölf Uhr geöffnet.
geschlossen | closed | Am Sonntag sind die Geschäfte geschlossen.
Ich bin neu hier. | I'm new here. | Hallo, ich bin neu hier und suche Zimmer 204.`,
  ),
  deck(
    "einkaufen",
    "Einkaufen & Essen",
    "Shops and restaurants",
    "A1",
    `
die Quittung | receipt | Kann ich bitte eine Quittung haben?
die Tüte | bag | Brauchen Sie eine Tüte?
das Pfand | deposit on bottles | Auf der Flasche ist Pfand.
das Angebot | special offer | Der Käse ist heute im Angebot.
Zusammen oder getrennt? | Together or separately? | Zahlen Sie zusammen oder getrennt?
Stimmt so. | Keep the change. | Hier sind zwanzig Euro. Stimmt so.
Ich hätte gern … | I'd like … | Ich hätte gern zwei Brötchen.
Sonst noch etwas? | Anything else? | Sonst noch etwas? – Nein danke, das ist alles.
probieren | to try, taste | Darf ich den Käse mal probieren?
umtauschen | to exchange | Kann ich die Hose umtauschen?
die Speisekarte | menu | Könnten wir bitte die Speisekarte haben?
die Rechnung | bill | Die Rechnung, bitte.
ausverkauft | sold out | Die Karten sind leider ausverkauft.`,
  ),
  deck(
    "wohnung",
    "Wohnung",
    "Finding and keeping a flat",
    "A2",
    `
die Kaltmiete | basic rent, without utilities | Die Kaltmiete beträgt 750 Euro.
die Nebenkosten | utilities (plural) | Kommen die Nebenkosten noch dazu?
die Kaution | deposit | Die Kaution beträgt drei Monatsmieten.
der Vermieter | landlord | Der Vermieter möchte eine Gehaltsabrechnung sehen.
der Mietvertrag | rental contract | Haben Sie den Mietvertrag schon unterschrieben?
die Besichtigung | viewing | Die Besichtigung ist am Samstag um elf.
einziehen | to move in | Wann kann ich einziehen?
die Hausordnung | house rules | Laut Hausordnung ist ab 22 Uhr Ruhe.
die Heizung | heating | Die Heizung wird nicht warm.
der Zustand | condition | Die Wohnung ist in gutem Zustand.
kündigen | to give notice | Ich möchte meinen Mietvertrag kündigen.
die Frist | deadline, notice period | Die Frist beträgt drei Monate.
der Hausmeister | caretaker | Der Hausmeister kümmert sich darum.
die Wohnungsgeberbestätigung | landlord's confirmation of residence | Für die Anmeldung brauche ich die Wohnungsgeberbestätigung.`,
  ),
  deck(
    "amt",
    "Beim Amt",
    "Offices and paperwork",
    "B1",
    `
die Anmeldung | registration | Für die Anmeldung brauchen Sie einen Termin.
der Antrag | application | Ich möchte einen Antrag stellen.
die Bescheinigung | certificate | Die Bescheinigung schicken wir Ihnen per Post.
die Unterlagen | documents (plural) | Haben Sie alle Unterlagen dabei?
beantragen | to apply for | Ich möchte einen neuen Pass beantragen.
ausfüllen | to fill in | Bitte füllen Sie das Formular aus.
nachreichen | to hand in later | Kann ich das Foto nachreichen?
zuständig | responsible | Wer ist dafür zuständig?
die Gebühr | fee | Die Gebühr zahlen Sie am Automaten.
der Aufenthaltstitel | residence permit | Mein Aufenthaltstitel läuft im Mai ab.
gültig | valid | Der Pass ist noch zwei Jahre gültig.
ablaufen | to expire | Die Frist läuft am Freitag ab.
der Widerspruch | objection | Gegen den Bescheid können Sie Widerspruch einlegen.
der Bescheid | official decision | Der Bescheid kommt in zwei Wochen.
die Sachbearbeiterin | case worker | Die Sachbearbeiterin ruft Sie zurück.`,
  ),
  deck(
    "arzt",
    "Beim Arzt",
    "Feeling ill",
    "A2",
    `
die Schmerzen | pain (plural) | Ich habe starke Schmerzen im Rücken.
das Rezept | prescription | Ich brauche ein Rezept für das Medikament.
die Krankschreibung | sick note | Ich brauche eine Krankschreibung für die Arbeit.
die Überweisung | referral | Haben Sie die Überweisung für die Radiologie dabei?
die Versichertenkarte | health insurance card | Haben Sie Ihre Versichertenkarte dabei?
sich erkälten | to catch a cold | Ich habe mich am Wochenende erkältet.
der Husten | cough | Der Husten wird nachts schlimmer.
das Fieber | fever | Meine Tochter hat 39 Grad Fieber.
nüchtern | on an empty stomach | Kommen Sie bitte nüchtern zur Blutabnahme.
die Nebenwirkung | side effect | Hat das Mittel Nebenwirkungen?
Mir ist schlecht. | I feel sick. | Mir ist schlecht, und ich habe Kopfschmerzen.
Gute Besserung! | Get well soon! | Danke für den Anruf. Gute Besserung!
allergisch gegen | allergic to | Ich bin allergisch gegen Penicillin.`,
  ),
  deck(
    "telefon",
    "Am Telefon",
    "Phrases that save a call",
    "A2",
    `
Einen Moment, bitte. | One moment, please. | Einen Moment, bitte. Ich hole einen Stift.
Ich rufe an, weil … | I'm calling because … | Ich rufe an, weil meine Heizung kaputt ist.
Könnten Sie mich verbinden? | Could you put me through? | Könnten Sie mich mit Frau Klein verbinden?
Ich habe Sie akustisch nicht verstanden. | I didn't catch that. | Entschuldigung, ich habe Sie akustisch nicht verstanden.
Können Sie das buchstabieren? | Can you spell that? | Können Sie den Namen bitte buchstabieren?
Ich melde mich wieder. | I'll get back to you. | Vielen Dank, ich melde mich morgen wieder.
zurückrufen | to call back | Können Sie mich bitte zurückrufen?
besetzt | engaged, busy | Es ist die ganze Zeit besetzt.
Kann ich etwas ausrichten? | Can I take a message? | Sie ist gerade nicht da. Kann ich etwas ausrichten?
eine Nachricht hinterlassen | to leave a message | Möchten Sie eine Nachricht hinterlassen?
Auf Wiederhören. | Goodbye (on the phone). | Vielen Dank für Ihre Hilfe. Auf Wiederhören.
Das passt mir gut. | That works for me. | Dienstag um neun? Das passt mir gut.`,
  ),
  deck(
    "arbeit",
    "Bei der Arbeit",
    "Meetings, colleagues, bosses",
    "B1",
    `
die Besprechung | meeting | Die Besprechung wurde auf drei Uhr verschoben.
der Vorschlag | suggestion | Ich hätte einen Vorschlag.
Bescheid sagen | to let someone know | Sag mir bitte Bescheid, wenn du fertig bist.
sich krankmelden | to call in sick | Ich muss mich heute leider krankmelden.
die Rücksprache | consultation | Das mache ich nur nach Rücksprache mit dem Team.
der Feierabend | end of the working day | Schönen Feierabend!
die Überstunde | overtime hour | Ich habe diese Woche fünf Überstunden gemacht.
erledigen | to get done | Das erledige ich noch heute.
die Aufgabe | task | Wer übernimmt diese Aufgabe?
zuverlässig | reliable | Sie ist sehr zuverlässig.
verschieben | to postpone | Können wir den Termin verschieben?
Mahlzeit! | greeting around lunch | Mahlzeit! Kommst du mit in die Kantine?
der Betriebsrat | works council | Damit solltest du zum Betriebsrat gehen.
die Gehaltsabrechnung | payslip | Die Gehaltsabrechnung kommt am Monatsende.`,
  ),
  deck(
    "smalltalk",
    "Smalltalk",
    "Sounding like a person",
    "B1",
    `
Na? | Hey, how's it going? | Na? Alles klar bei dir?
Das kommt darauf an. | It depends. | Kommst du mit? – Das kommt darauf an, wann.
Echt jetzt? | Seriously? | Echt jetzt? Das glaube ich nicht!
Ach so! | Oh, I see! | Ach so! Jetzt verstehe ich das.
Keine Ahnung. | No idea. | Keine Ahnung, frag mal Anna.
Mir ist beides recht. | Either is fine with me. | Pizza oder Pasta? – Mir ist beides recht.
Lass uns … | Let's … | Lass uns morgen noch mal telefonieren.
Schade! | What a pity! | Du kannst nicht kommen? Schade!
übrigens | by the way | Übrigens, ich ziehe nächsten Monat um.
eigentlich | actually | Eigentlich wollte ich zu Hause bleiben.
halt | just, simply | Das ist halt so.
Viel Spaß! | Have fun! | Ihr geht ins Kino? Viel Spaß!
Ich drücke dir die Daumen. | Fingers crossed for you. | Morgen ist die Prüfung? Ich drücke dir die Daumen.
Das war so nicht gemeint. | I didn't mean it like that. | Entschuldige, das war so nicht gemeint.`,
  ),
  deck(
    "pruefung",
    "Redemittel für die Prüfung",
    "Phrases that carry an oral exam",
    "B1",
    `
Meiner Meinung nach … | In my opinion … | Meiner Meinung nach sollte das Ticket billiger sein.
Ich bin der Meinung, dass … | I believe that … | Ich bin der Meinung, dass Kinder draußen spielen sollten.
Da stimme ich dir zu. | I agree with you. | Da stimme ich dir zu, das ist eine gute Idee.
Das sehe ich anders. | I see it differently. | Das sehe ich anders, denn das kostet zu viel.
Wie wäre es, wenn … | How about if … | Wie wäre es, wenn wir uns um sechs treffen?
Was hältst du davon? | What do you think of that? | Wir könnten einen Kuchen backen. Was hältst du davon?
Ein Vorteil ist, dass … | One advantage is that … | Ein Vorteil ist, dass man flexibel ist.
Ein Nachteil ist, dass … | One disadvantage is that … | Ein Nachteil ist, dass es viel Zeit kostet.
In meinem Heimatland … | In my home country … | In meinem Heimatland essen wir später zu Abend.
Zum Schluss möchte ich sagen, … | Finally, I'd like to say … | Zum Schluss möchte ich sagen, dass mich das Thema sehr interessiert.
Mein Thema ist … | My topic is … | Mein Thema ist „Leben ohne Auto“.
Zuerst spreche ich über … | First I'll talk about … | Zuerst spreche ich über meine Erfahrungen.
Einerseits …, andererseits … | On the one hand …, on the other … | Einerseits ist es praktisch, andererseits ist es teuer.
Darf ich dazu etwas fragen? | May I ask something about that? | Danke für den Vortrag. Darf ich dazu etwas fragen?`,
  ),
  deck(
    "unterwegs",
    "Unterwegs",
    "Trains, buses, delays",
    "A2",
    `
die Verspätung | delay | Der Zug hat zwanzig Minuten Verspätung.
umsteigen | to change trains | Sie müssen in Hannover umsteigen.
der Anschluss | connection | Ich habe meinen Anschluss verpasst.
das Gleis | platform | Der Zug fährt heute von Gleis sieben.
ausfallen | to be cancelled | Der Zug um 14 Uhr fällt leider aus.
die Rückfahrt | return journey | Ich brauche auch ein Ticket für die Rückfahrt.
der Ersatzverkehr | replacement service | Zwischen Bonn und Köln gibt es Ersatzverkehr mit Bussen.
verpassen | to miss | Beeil dich, sonst verpassen wir den Bus!
Ist hier noch frei? | Is this seat taken? | Entschuldigung, ist hier noch frei?
geradeaus | straight ahead | Gehen Sie immer geradeaus bis zur Ampel.
abbiegen | to turn | An der Kreuzung müssen Sie links abbiegen.
in der Nähe | nearby | Gibt es hier in der Nähe eine Apotheke?`,
  ),
];
