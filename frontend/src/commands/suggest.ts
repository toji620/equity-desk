import { NAMES, RANGES, SYMBOLS, type SupportedSymbol } from "../api/client";
import { parseCommand, type Command } from "./parse";

export interface Suggestion {
  /** The full command, exactly as it could be typed. */
  text: string;
  title: string;
  group: string;
  command: Command;
}

interface Entry extends Omit<Suggestion, "group"> {
  words: string[];
}

const RANGE_NAMES = { "1M": "one month", "3M": "three months", "1Y": "one year" };

function entry(text: string, title: string, synonyms: string): Entry {
  const parsed = parseCommand(text);
  if (!parsed.ok) throw new Error(`${text} is not a command`);
  const words = `${text} ${title} ${synonyms}`.toLowerCase().match(/[a-z0-9]+/g);
  // The command without its spaces, so "nvfa" can find NVDA FA.
  const joined = text.replaceAll(" ", "").toLowerCase();
  return { text, title, command: parsed.command, words: [...(words ?? []), joined] };
}

const ENTRIES: Entry[] = [
  ...SYMBOLS.flatMap((symbol) => [
    ...[...RANGES].reverse().map((range) =>
      entry(
        `${symbol} GP ${range}`,
        `${NAMES[symbol]} price, ${RANGE_NAMES[range]}`,
        "chart graph",
      ),
    ),
    entry(`${symbol} FIL`, `${NAMES[symbol]} filings`, "sec reports 10-K 10-Q 8-K"),
    entry(
      `${symbol} FA`,
      `${NAMES[symbol]} income statement`,
      "financials annual revenue earnings",
    ),
  ]),
  entry("WATCH", "Edit the watchlist", "add remove symbols"),
];

const LIMIT = 8;

/** The best matches for the text, or useful next steps when it is empty. */
export function suggest(
  text: string,
  current: SupportedSymbol,
  recent: string[],
): Suggestion[] {
  const query = text.trim().toLowerCase();
  if (query === "") return nextSteps(current, recent);

  const tokens = query.split(/\s+/);
  const matches = ENTRIES.map((item) => ({ item, score: scoreAll(item, tokens) }))
    .filter(({ score }) => score > 0)
    // Sorting is stable, so equal matches keep the order above.
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

  // A complete command always comes first, so Enter does what was typed.
  const typed = parseCommand(text);
  const exact = typed.ok && ENTRIES.find((item) => same(item.command, typed.command));
  const ordered = exact ? [exact, ...matches.filter((m) => m !== exact)] : matches;
  return ordered.slice(0, LIMIT).map((item) => inGroup(item, "Commands"));
}

function nextSteps(current: SupportedSymbol, recent: string[]): Suggestion[] {
  const find = (text: string) => ENTRIES.find((item) => item.text === text);
  const groups: [string, string[]][] = [
    ["Recent", recent.slice(0, 3)],
    [`${current}, open now`, [`${current} GP 1Y`, `${current} FIL`, `${current} FA`]],
    ["Go to", [...SYMBOLS.map((symbol) => `${symbol} GP 1Y`), "WATCH"]],
  ];
  const seen = new Set<string>();
  return groups.flatMap(([group, texts]) =>
    texts.flatMap((text) => {
      const item = find(text);
      if (!item || seen.has(text)) return [];
      seen.add(text);
      return [inGroup(item, group)];
    }),
  );
}

function inGroup({ text, title, command }: Entry, group: string): Suggestion {
  return { text, title, command, group };
}

const same = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);

/** Every word typed must match something, or the entry is not a match. */
function scoreAll(item: Entry, tokens: string[]): number {
  let total = 0;
  for (const token of tokens) {
    const best = Math.max(...item.words.map((word) => scoreWord(word, token)));
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

function scoreWord(word: string, token: string): number {
  if (word === token) return 3;
  if (word.startsWith(token)) return 2;
  // Letters in order, starting with the first: "nvda" from "nda".
  if (token.length < 2 || word[0] !== token[0]) return 0;
  let at = 0;
  for (const letter of word) if (letter === token[at]) at++;
  return at === token.length ? 1 : 0;
}
