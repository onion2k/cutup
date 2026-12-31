/**
 * Ways to begin a video that hold whoever watches, each a sentence or two with blanks to fill in, for somebody who does not know
 * how to start. They only help with the words: what comes of one is text like any other, and nothing says where it came from.
 */
export interface Blank {
  readonly asks: string;
  /** What somebody might write there, which reads well in its place. */
  readonly such: string;
}
export interface Hook {
  readonly id: string;
  readonly name: string;
  /** What is said, with `{1}` where the first blank is. */
  readonly says: string;
  readonly blanks: readonly Blank[];
}

/** Which of them work is a judgement, by what is said of videos that people stay with. */
export const HOOKS: readonly Hook[] = [
  {
    id: 'number',
    name: 'A surprising number',
    says: '{1} in {2}. And {3}.',
    blanks: [
      { asks: 'How many of what', such: 'forty cakes' },
      { asks: 'How long it took', such: 'one weekend' },
      { asks: 'What nobody would guess', such: 'not one of them rose' },
    ],
  },
  {
    id: 'wrong',
    name: 'What went wrong',
    says: '{1}. Then {2}. Here is what went wrong.',
    blanks: [
      { asks: 'What you did', such: 'I trained for a whole year' },
      { asks: 'What happened', such: 'I missed the start of the race' },
    ],
  },
  {
    id: 'belief',
    name: 'What most people get wrong',
    says: 'Most people think {1}. In fact, {2}.',
    blanks: [
      { asks: 'What they think', such: 'a sharper picture needs a better camera' },
      { asks: 'What is true', such: 'it needs a better lamp' },
    ],
  },
  {
    id: 'question',
    name: 'A question held back',
    says: 'Why {1}? It is not {2}.',
    blanks: [
      { asks: 'Why what', such: 'does bread go stale faster in the fridge' },
      { asks: 'What everybody would say', such: 'the cold' },
    ],
  },
  {
    id: 'before',
    name: 'Before and after',
    says: 'This is {1}. {2} ago it was {3}.',
    blanks: [
      { asks: 'What it is now', such: 'my desk' },
      { asks: 'How long ago', such: 'two hours' },
      { asks: 'What it was', such: 'a door that somebody threw away' },
    ],
  },
];

/** What stands where nothing was written yet. */
export const EMPTY = '___';

/** What a hook says with these in its blanks. A blank that ends a sentence by itself is not given another end. */
export function filled({ says, blanks }: Hook, words: readonly string[]): string {
  const its = blanks.map((_, i) => (words[i] ?? '').replace(/\s+/g, ' ').trim().replace(/\.+$/, '') || EMPTY);
  // By a function, as `$` in what somebody wrote is only that.
  return says.replace(/\{(\d)\}([.?]?)/g, (_, n: string, ends: string, at: number) => {
    const word = its[Number(n) - 1]!;
    const begins = !at || /[.?!] $/.test(says.slice(0, at));
    const said = begins ? word.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()) : word;
    return /[?!…]$/.test(word) ? said : said + ends;
  });
}
