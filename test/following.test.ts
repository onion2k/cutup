/** Captions that go by the words as they are said, with each figure worked out by hand. */
import { describe, expect, it } from 'vitest';
import { seenAt } from '../src/core/at';
import { captionsIn } from '../src/core/captions';
import { begun } from '../src/core/fromscript';
import {
  beginsOf,
  followOf,
  FOLLOWS,
  NONE,
  putWords,
  setFollows,
  settledFrom,
  wordsOf,
  wordsWithin,
  type FollowId,
} from '../src/core/following';
import { newPack, setFollows as setPackFollows } from '../src/core/packing';
import { change, setCaptionsAppear, setSpeed, split } from '../src/core/edits';
import { newProject, type Caption, type Project } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { wear } from '../src/core/dress';
import { addShot } from '../src/core/script';
import { randomFrom } from './random';
import { broken } from './rules';

/** Words of so many hundredths of a frame each, right after another. */
const said = (text: string, ...at: readonly (readonly [number, number])[]): Caption[] =>
  text.split(' ').map((says, i) => ({ says, from: at[i]![0], to: at[i]![1] }));
const WORDS = said('Two whole days', [300, 700], [800, 1500], [2000, 2600]);
/** A voice of three seconds that is heard from the first frame, and says one caption. */
function spoken(says = 'Two whole days', words = WORDS, more: Partial<Project> = {}): Project {
  const { project } = readProject({
    ...newProject(),
    made: 900,
    media: [{ id: 'n101', kind: 'sound', name: 'v', lasts: 9000, heard: true, voice: { by: 'heart', parts: [{ says, ends: 9000 }] }, captions: [{ says, from: 200, to: 3000 }], words }], // prettier-ignore
    layers: [{ id: 'n102', kind: 'sound', items: [{ id: 'n103', at: 0, lasts: 90, what: { kind: 'sound', media: 'n101' } }] }], // prettier-ignore
    ...more,
  }) as { project: Project };
  expect(broken(project)).toEqual([]);
  return project;
}
const following = (project: Project, frame: number) => {
  const one = seenAt(project, frame).at(-1);
  return one && 'one' in one ? one.one.following : undefined;
};
const wordsAt = (project: Project, ...frames: number[]) => frames.map((frame) => following(project, frame)?.word);

describe('what was read, by what was heard of it', () => {
  const plain = (words: readonly Caption[]) => words.map(({ says, from, to }) => [says, from, to]);
  it('has the words that were written, when they were heard', () => {
    const parts = [{ says: 'Two whole, days', ends: 3000 }];
    expect(plain(wordsOf(parts, WORDS))).toEqual([['Two', 300, 700], ['whole,', 800, 1500], ['days', 2000, 2600]]); // prettier-ignore
  });
  it('shares out by letters what was heard as another word, and not the quiet beside that', () => {
    // 'a', 'hundred' and 'two' are 2, 8 and 4 of 14, of what '102' takes: 1000 to 2400.
    const heard = said('has 102 levels', [100, 600], [1000, 2400], [2500, 3400]);
    expect(plain(wordsOf([{ says: 'Has a hundred two levels.', ends: 4000 }], heard))).toEqual([['Has', 100, 600], ['a', 1000, 1200], ['hundred', 1200, 2000], ['two', 2000, 2400], ['levels.', 2500, 3400]]); // prettier-ignore
  });
  it('gives one that was not heard at all what is between those beside it, or up to the end', () => {
    const heard = said('one three', [100, 400], [900, 1200]);
    expect(plain(wordsOf([{ says: 'One two three four', ends: 1500 }], heard))).toEqual([['One', 100, 400], ['two', 400, 900], ['three', 900, 1200], ['four', 1200, 1500]]); // prettier-ignore
  });
  it('takes each sentence by itself, though a word is in both', () => {
    const parts = [{ says: 'go on', ends: 1000 }, { says: 'go', ends: 2000 }]; // prettier-ignore
    expect(plain(wordsOf(parts, said('on go', [600, 900], [1100, 1700])))).toEqual([['go', 0, 600], ['on', 600, 900], ['go', 1100, 1700]]); // prettier-ignore
  });
  it('does not take a word for that of another sentence, where its own was not heard', () => {
    const parts = [{ says: 'go', ends: 1000 }, { says: 'on go', ends: 2000 }]; // prettier-ignore
    expect(plain(wordsOf(parts, said('on go', [1100, 1300], [1400, 1700])))).toEqual([['go', 0, 1000], ['on', 1100, 1300], ['go', 1400, 1700]]); // prettier-ignore
  });
  it('is nothing where nothing was heard', () => expect(wordsOf([{ says: 'One', ends: 900 }], [])).toEqual([]));
  it('has every word in order and within its sentence, whatever was heard', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const chance = randomFrom(seed);
      const some = (most: number) => Math.floor(chance() * most);
      const text = (many: number) => Array.from({ length: many }, () => ['a', 'to', 'three', 'Hundred,', '…'][some(5)]!).join(' '); // prettier-ignore
      let ends = 0;
      const parts = Array.from({ length: 1 + some(4) }, () => ({ says: text(1 + some(6)), ends: (ends += 100 + some(4000)) })); // prettier-ignore
      let at = 0;
      const heard = text(1 + some(12)).split(' ').map((says) => ({ says, from: (at += some(600)), to: (at += 1 + some(500)) })); // prettier-ignore
      const words = wordsOf(parts, heard);
      expect(words.map(({ says }) => says).join(' '), `seed ${seed}`).toBe(parts.map(({ says }) => says).join(' '));
      let before = 0;
      for (const { from, to } of words) {
        expect(from, `seed ${seed}`).toBeGreaterThanOrEqual(before);
        expect(to, `seed ${seed}`).toBeGreaterThanOrEqual(from);
        before = to;
      }
      expect(before).toBeLessThanOrEqual(ends);
      let [i, start] = [0, 0];
      for (const { says, ends } of parts) {
        for (const word of says.split(' ')) {
          expect(words[i]!.says).toBe(word);
          expect(words[i]!.from, `seed ${seed}`).toBeGreaterThanOrEqual(start);
          expect(words[i++]!.to, `seed ${seed}`).toBeLessThanOrEqual(ends);
        }
        start = ends;
      }
    }
  });
});

describe('when each word is said', () => {
  const caption = { says: 'Two whole days', from: 200, to: 3000 };
  it('is as it was heard, whatever is written around a word', () => {
    expect(beginsOf(caption, WORDS)).toEqual([300, 800, 2000]);
    expect(beginsOf({ ...caption, says: '“two — Whole, days!”' }, WORDS)).toEqual([300, 700, 800, 2000]);
  });
  it('is shared out by letters where nothing was heard', () => {
    // 4, 6 and 5 of 15, of 2800.
    const [a, b, c] = beginsOf(caption);
    expect([a, Math.round(b!), Math.round(c!)]).toEqual([200, 947, 2067]);
  });
  it('is between those beside it for one that was typed since', () => {
    // From 1500 to 2000 there are two words of 5 and 4.
    expect(beginsOf({ ...caption, says: 'Two whole long hot days' }, WORDS).map(Math.round)).toEqual([300, 800, 1500, 1778, 2000]); // prettier-ignore
    // One in place of another has its time and what is free before it, and one after the last what is left.
    expect(beginsOf({ ...caption, says: 'Two short days off' }, WORDS)).toEqual([300, 700, 2000, 2600]);
  });
  it('takes from the word before where there is no room between the two', () => {
    const tight = said('a b', [200, 1200], [1200, 3000]);
    // The first and the new one, of 2 and 5, share 1000.
    expect(beginsOf({ ...caption, says: 'a then b' }, tight).map(Math.round)).toEqual([200, 486, 1200]);
  });
  it('is never before the caption, nor of a word that is said outside of it', () => {
    expect(beginsOf({ ...caption, from: 500 }, WORDS)).toEqual([500, 800, 2000]);
    const cut = beginsOf({ ...caption, to: 1600 }, WORDS);
    // There is a frame left for the third, so it shares with the second what is from 800 on, 6 to 5.
    expect(cut.map(Math.round)).toEqual([300, 800, 1236]);
    expect(beginsOf({ says: '  ', from: 0, to: 100 }, WORDS)).toEqual([]);
  });
});

describe('what is seen', () => {
  it('is nothing of it until it is asked for', () => expect(following(spoken(), 10)).toBeUndefined());
  it('is the word that is said, by the middle of the frame, up to the next', () => {
    const project = setFollows(spoken(), 'box');
    // The first begins at 300, the second at 800 and the third at 2000.
    expect(wordsAt(project, 1, 2, 3, 7, 8, 19, 20, 29, 30)).toEqual([undefined, -1, 0, 0, 1, 1, 2, 2, undefined]);
    expect(following(project, 8)).toEqual({ style: 'box', word: 1 });
  });
  it('goes by the times that are had later, for a caption that was seen before they were', () => {
    const project = setFollows(spoken(undefined, []), 'box');
    // By letters: 4, 6 and 5 of 15, over the 2,800 that the caption is there, so from 947 and from 2,067.
    expect(wordsAt(project, 8, 9, 20, 21)).toEqual([0, 1, 1, 2]);
    expect(wordsAt(putWords(project, 'n101', WORDS), 8, 9, 19, 20)).toEqual([1, 1, 1, 2]);
  });
  it('has words come for five frames each, and says nothing of them after that', () => {
    const project = setFollows(spoken(), 'arrive');
    // At 8 the middle is 50 past 800, half a frame, and a half is added: 1 of 5.
    expect(following(project, 8)).toEqual({ style: 'arrive', word: 1, way: 'rise', turns: [0.2] });
    expect(following(project, 11)!.turns).toEqual([0.8]);
    expect(following(project, 12)).toEqual({ style: 'arrive', word: 1, way: 'rise' });
    const quick = setFollows(spoken('a b', said('a b', [300, 400], [500, 900])), 'arrive');
    expect(following(quick, 6)!.turns!.map((one) => Math.round(one * 10) / 10)).toEqual([0.8, 0.4]);
    expect(following(setFollows(quick, 'single'), 6)).toMatchObject({ word: 1, way: 'pop', turns: [0.4] });
  });
  it('goes by the text animation that is chosen, and not by its length or its pieces', () => {
    const project = setCaptionsAppear(setFollows(spoken(), 'arrive'), { id: 'drop', by: 'letter', lasts: 60 });
    expect(following(project, 8)).toEqual({ style: 'arrive', word: 1, way: 'drop', turns: [0.2] });
    expect(following(setCaptionsAppear(project, { id: 'type' }), 8)).toEqual({ style: 'arrive', word: 1, way: 'type' });
    const one = seenAt(project, 3).at(-1)!;
    expect('one' in one && one.one.arriving).toBeFalsy();
  });
  it('stays on its words through a cut, a trim and another speed', () => {
    const project = setFollows(spoken(), 'box');
    const cut = split(project, 'n103', 9);
    expect(wordsAt(cut, 3, 8, 9, 20)).toEqual([0, 1, 1, 2]);
    // Twice as fast: 800 is past at frame 3.5, whose middle is 700 + 100 = 3 -> 700, 4 -> 900.
    const fast = setSpeed(project, 'n103', 200);
    expect(wordsAt(fast, 1, 3, 4, 9, 10)).toEqual([0, 0, 1, 1, 2]);
    expect(following(setFollows(fast, 'arrive'), 4)!.turns).toEqual([0.7, 0.2]);
  });
  it('is gone to where all of it is there', () => {
    const at = (id: FollowId) => {
      const project = setFollows(spoken(), id);
      return settledFrom(project, captionsIn(project)[0]!);
    };
    expect([at('box'), at('arrive'), at('single')]).toEqual([2, 25, 8]);
    const project = setFollows(spoken(), 'arrive');
    expect(following(project, 25)).toEqual({ style: 'arrive', word: 2, way: 'rise' });
  });
});

describe('who says it', () => {
  it('is the project, or else its pack', () => {
    const pack = setPackFollows(newPack('mine', 'Mine'), 'box');
    const worn = wear(spoken(), pack, {});
    expect([followOf(spoken()), followOf(worn)]).toEqual([undefined, 'box']);
    const none = setFollows(worn, NONE);
    expect([none.follows, followOf(none)]).toEqual([NONE, undefined]);
    // What the pack says anyway is left to the pack.
    expect('follows' in setFollows(none, 'box')).toBe(false);
    expect(followOf(setFollows(worn, 'single'))).toBe('single');
    expect(setFollows(worn, 'box')).toBe(worn);
    expect(setPackFollows(pack, 'nothing')).toBe(pack);
    expect('follows' in setPackFollows(pack, '')).toBe(false);
    expect(readPack(JSON.parse(writePack(pack)))).toMatchObject({ pack: { follows: 'box' }, problems: [] });
  });
  it('is written and read again, and one that is not known is kept and is as none', () => {
    for (const id of Object.keys(FOLLOWS) as FollowId[]) {
      const project = setFollows(spoken(), id);
      expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
    }
    const newer = spoken(undefined, undefined, { follows: 'spiral' });
    expect([newer.follows, followOf(newer), following(newer, 8)]).toEqual(['spiral', undefined, undefined]);
    for (const odd of [3, null, '__proto__', {}, 'constructor'])
      expect(followOf(spoken(undefined, undefined, { follows: odd as string }))).toBeUndefined();
  });
});

describe('words with their times', () => {
  it('are only those that can be, in order', () => {
    const all = [...WORDS.slice(0, 2), { says: 'over', from: 1400, to: 1600 }, { says: ' ', from: 1600, to: 1700 }, { says: 'x', from: 1700.5, to: 1800 }, { says: 5, from: 1700, to: 1800 }, { says: 'back', from: 1800, to: 1800 }, WORDS[2]!, { says: 'late', from: 8000, to: 9001 }]; // prettier-ignore
    expect(wordsWithin(all, 9000)).toEqual(WORDS);
    expect(spoken(undefined, all as Caption[]).media[0]!.words).toEqual(WORDS);
    expect(putWords(spoken(), 'n101', WORDS)).toMatchObject(spoken());
    expect('words' in spoken(undefined, []).media[0]!).toBe(false);
    const image = readProject({ ...newProject(), media: [{ id: 'n1', kind: 'image', name: 'i', words: WORDS }] });
    expect(JSON.stringify(image)).not.toContain('whole');
  });
  it('have captions begin at the first word of each, and end with its last or as the next begins', () => {
    const says = 'This is the first of them, and it is long. Then more.';
    const words = says.split(' ').map((says, i) => ({ says, from: 1000 + i * 400, to: 1300 + i * 400 }));
    const written = addShot({ ...spoken(says, words), script: [] }, { says });
    const shot = written.script![0]!.id;
    const project = change(written, 'n103', {}) && { ...written, layers: written.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, shot })) })) }; // prettier-ignore
    const parts = [{ says: 'This is the first of them, and it is long.', ends: 5000 }, { says: 'Then more.', ends: 9000 }]; // prettier-ignore
    const read = { ...project, media: project.media.map((one) => ({ ...one, voice: { by: 'heart', parts } })) };
    const { captions } = begun(read, () => undefined).media[0]!;
    // "them," is the 6th word and "long." the 10th. The last goes on for half a second.
    expect(captions).toEqual([
      { says: 'This is the first of them, and it is long.', from: 1000, to: 5000 },
      { says: 'Then more.', from: 5000, to: 5700 + 1500 },
    ]);
    // Where next to nothing is quiet between two sentences, nothing is seen to blink there: this ends at 4,900 and no later than its part.
    const soon = begun({ ...read, media: read.media.map((one) => ({ ...one, voice: { by: 'heart', parts: [{ ...parts[0]!, ends: 4950 }, parts[1]!] } })) }, () => undefined); // prettier-ignore
    expect(soon.media[0]!.captions![0]).toMatchObject({ from: 1000, to: 5000 });
  });
  it('have captions at their own times though the last of them goes on past the last whole frame, with no blink between', () => {
    // As the voice says it, to the hundredth of a frame: 166 whole frames, and the last word up to 16,657.
    const parts = [
      { says: 'This puzzle game was made with AI.', ends: 6064 },
      { says: "It has a hundred and sixty-two levels, and it isn't much fun.", ends: 16_698 },
    ];
    const words = said(parts.map(({ says }) => says).join(' '), [259, 709], [859, 1759], [1909, 2734], [2884, 3259], [3409, 4009], [4084, 4459], [4609, 6034], [6232, 6532], [6682, 7057], [7132, 7207], [7357, 8482], [8632, 8857], [9082, 10_432], [10_582, 12_307], [12_682, 12_907], [12_982, 13_132], [13_282, 14_032], [14_182, 14_857], [15_082, 16_657]); // prettier-ignore
    const { project } = readProject({
      ...newProject(),
      made: 900,
      script: [{ id: 'n104', says: parts.map(({ says }) => says).join(' '), shows: '' }],
      media: [
        { id: 'n101', kind: 'sound', name: 'v', lasts: 16_698, heard: true, voice: { by: 'heart', parts }, words },
      ],
      layers: [{ id: 'n102', kind: 'sound', items: [{ id: 'n103', at: 0, lasts: 166, shot: 'n104', what: { kind: 'sound', media: 'n101' } }] }], // prettier-ignore
    }) as { project: Project };
    expect(begun(project, () => undefined).media[0]!.captions).toEqual([
      { says: 'This puzzle game was made with AI.', from: 259, to: 6232 },
      { says: 'It has a hundred and sixty-two levels,', from: 6232, to: 12_682 },
      { says: "and it isn't much fun.", from: 12_682, to: 16_600 },
    ]);
  });
});
