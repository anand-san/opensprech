/** Reads word lists people already have: a table copied from anywhere, a CSV, an Anki export, the first version's JSON. */
export interface ImportedCard {
  front: string;
  back: string;
  example: string;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function fromJson(source: string): ImportedCard[] | null {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    return null;
  }
  const file = data as { words?: unknown; cards?: unknown } | null;
  const list = Array.isArray(data) ? data : (file?.words ?? file?.cards);
  if (!Array.isArray(list)) return [];
  const items = list.filter((item): item is Record<string, unknown> => Boolean(item));
  return items.map((item) => ({
    front: text(item.front ?? item.de ?? item.word ?? item.german ?? item.term),
    back: text(item.back ?? item.en ?? item.meaning ?? item.english ?? item.translation),
    example: text(item.example ?? item.sentence),
  }));
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

/** Anki writes its cards in HTML. */
const plainCell = (cell: string) =>
  cell
    .replace(/<(br|\/?div|\/?p|\/?li)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity]!)
    .replace(/\s+/g, " ")
    .trim();

/** One row, with quoted cells. */
function cells(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    // Quotes only mean something around a whole cell
    if (c === '"' && (quoted || !cell)) {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === separator && !quoted) {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  return [...out, cell].map(plainCell);
}

const DASH = / [-–=] /;
const quotes = (line: string) => line.split('"').length - 1;

/** A quoted cell can go on over a few lines. */
function rowsOf(source: string): string[] {
  const lines = source.split(/\r?\n/);
  const rows: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    let row = lines[i]!;
    if (quotes(row) % 2) {
      const end = lines.slice(i + 1, i + 10).findIndex((line) => quotes(line) % 2);
      if (end >= 0) row = lines.slice(i, (i += end + 1) + 1).join("\n");
    }
    if (row.trim() && !row.startsWith("#")) rows.push(row);
  }
  return rows;
}

function fromRows(source: string): ImportedCard[] {
  const rows = rowsOf(source);
  // One file, one separator. Lists written by hand can mix them
  const usual = (has: (row: string) => boolean) => rows.filter(has).length * 2 >= rows.length;
  const marks = ["\t", ";", "|"];
  const separator = marks.find((s) => usual((row) => row.includes(s)));
  const dashes = usual((row) => DASH.test(row));
  return rows.map((row) => {
    const mark =
      separator && row.includes(separator) ? separator : marks.find((s) => row.includes(s));
    const parts =
      mark && (!usual((r) => r.includes(",")) || separator)
        ? cells(row, mark)
        : DASH.test(row) && (dashes || !row.includes(","))
          ? row.split(DASH).map(plainCell)
          : cells(row, ",");
    const [front = "", back = "", example = ""] = parts;
    return { front, back, example };
  });
}

export function readCards(file: string): ImportedCard[] {
  // Excel puts a mark in front, and some systems write ä as a and two dots
  const source = file.replace(/^\uFEFF/, "").normalize("NFC");
  const cards = fromJson(source) ?? fromRows(source);
  const seen = new Set<string>();
  return cards
    .filter(({ front }) => {
      const key = front.toLowerCase();
      // A header row isn't a word
      if (!front || front.length > 200 || seen.has(key)) return false;
      if (/^(german|deutsch|front|word|wort)$/i.test(front)) return false;
      seen.add(key);
      return true;
    })
    .map((card) => ({
      ...card,
      back: card.back.slice(0, 400),
      example: card.example.slice(0, 400),
    }));
}
