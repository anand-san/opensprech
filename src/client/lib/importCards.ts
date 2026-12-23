/** Reads word lists people already have: a table copied from anywhere, a CSV, an Anki export, Moin's old JSON. */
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
  const list = Array.isArray(data)
    ? data
    : ((data as { words?: unknown; cards?: unknown }).words ?? (data as { cards?: unknown }).cards);
  if (!Array.isArray(list)) return [];
  return (list as Record<string, unknown>[]).map((item) => ({
    front: text(item.front ?? item.de ?? item.word ?? item.german ?? item.term),
    back: text(item.back ?? item.en ?? item.meaning ?? item.english ?? item.translation),
    example: text(item.example ?? item.sentence),
  }));
}

/** One line of CSV, with quoted cells. */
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
  return [...out, cell].map((part) => part.replace(/<[^>]+>/g, "").trim());
}

export function readCards(source: string): ImportedCard[] {
  const json = fromJson(source);
  const cards =
    json ??
    source
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.startsWith("#"))
      .map((line) => {
        const separator = ["\t", ";", "|"].find((s) => line.includes(s));
        const parts = separator
          ? cells(line, separator)
          : / [-–=] /.test(line)
            ? line.split(/ [-–=] /).map((part) => part.trim())
            : cells(line, ",");
        const [front = "", back = "", example = ""] = parts;
        return { front, back, example };
      });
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
