/** The journal: what is read of one, what comes of two, what is due, and what is made of what somebody types. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addLook,
  addPost,
  COUNTS,
  DAY,
  dueIn,
  isDue,
  join,
  markOf,
  LONGEST_NOTE,
  looksOf,
  MOST_LOOKS,
  MOST_POSTS,
  newEntry,
  placeName,
  postsOf,
  readCount,
  readEntries,
  readJournal,
  readLink,
  removeLook,
  removePost,
  savedFrom,
  setEntry,
  setLook,
  setPost,
  tableOf,
  takeOut,
  topicAs,
  topicsOf,
  videosOf,
  weekOf,
  writeJournal,
  type Entry,
  type Journal,
  type Look,
} from '../src/core/journal';
import { between, oneOf, randomFrom, type Random } from './random';

const NOW = 1_798_700_000_000;
const read = (text: string) => {
  const its = readJournal(text);
  if ('refused' in its) throw new Error(its.refused);
  return its;
};
const again = (journal: Journal) => read(writeJournal(journal));
/** A video with one post, made so many days ago, with numbers read so many days after it. */
const posted = (id: string, ago: number, ...looks: readonly [days: number, views: number][]): Entry =>
  looks.reduce(
    (entry, [days, views], i) => addLook(entry, `${id}p`, `${id}l${i}`, NOW - ago * DAY + days * DAY, { views }, NOW),
    addPost(newEntry(id, { name: id }, NOW), `${id}p`, { place: 'linkedin', at: NOW - ago * DAY }, NOW),
  );
const only = (entry: Entry) => postsOf(entry)[0]!;

describe('a journal as it is kept', () => {
  const text = readFileSync('test/journals/1.json', 'utf8');
  it('is read as version 1 wrote it, and written so again', () => {
    const { all, left } = read(text);
    expect(left).toBe(0);
    expect(all.map(({ id }) => id)).toEqual(['a1', 'a2', 'a3']);
    expect(all[1]).toEqual({ id: 'a2', changed: 1798662000003, gone: true });
    const [logo, named] = [all[0] as Entry, all[2] as Entry];
    expect([logo.name, logo.topic, logo.note]).toEqual(['Stop opening with your logo', 'Opinion', 'Two people asked about the font.\nOne wrote later.']); // prettier-ignore
    expect(postsOf(logo).map(({ place, at }) => [place, at])).toEqual([['linkedin', 1796716800000], ['youtube', 1796803200000]]); // prettier-ignore
    expect(postsOf(logo).map(looksOf)).toEqual([
      [{ id: 'c1', changed: 1797321600000, at: 1797321600000, views: 4900, reactions: 142, comments: 63 }],
      [{ id: 'c3', changed: 1797408000000, at: 1797408000000, views: 0 }],
    ]);
    expect(named).toEqual({ id: 'a3', changed: 1798662000004, name: 'Files, named', topic: '', note: '', posts: [] });
    expect(writeJournal(all)).toBe(text);
  });
  it('is nothing in a file that was only just made, and is refused where it is something else', () => {
    expect(readJournal('')).toEqual({ all: [], left: 0 });
    expect(readJournal(' \n')).toEqual({ all: [], left: 0 });
    for (const [wrong, why] of [
      ['{', 'not a journal'],
      [text.slice(0, 300), 'not a journal'],
      ['[]', 'not a journal'],
      ['null', 'not a journal'],
      ['{"videos":[]}', 'not a journal'],
      ['{"cutup":"journal","videos":[]}', 'not a journal'],
      ['{"cutup":"journal","version":1}', 'not a journal'],
      ['{"cutup":"journal","version":0,"videos":[]}', 'not a journal'],
      ['{"cutup":"journal","version":2,"videos":[]}', 'newer'],
      ['{"cutup":"journal","version":2}', 'newer'],
    ])
      expect(readJournal(wrong!), wrong).toEqual({ refused: why });
  });
  it('counts what it cannot read, at any depth, and has the rest', () => {
    const look = { id: 'l', changed: 1, at: 2, views: 3 };
    const post = { id: 'p', changed: 1, place: 'x', link: '', at: 2, looks: [look] };
    const video = { id: 'v', changed: 1, name: 'V', topic: '', note: '', posts: [post] };
    const left = (value: unknown) => readEntries(value).left;
    expect(readEntries([video])).toEqual({ all: [video], left: 0 });
    for (const wrong of [
      7,
      null,
      [],
      {},
      { ...video, id: 'a b' },
      { ...video, id: 7 },
      { ...video, changed: 'x' },
      { ...video, changed: 1.5 },
      video,
    ])
      // prettier-ignore
      expect(readEntries([video, wrong]), JSON.stringify(wrong)).toEqual({ all: [video], left: 1 });
    expect(left([{ ...video, posts: 'x' }])).toBe(1);
    expect(left([{ ...video, posts: [post, { ...post, id: 'q', at: '2' }, { ...post, id: 'r', at: 9e15 }] }])).toBe(2);
    expect(left([{ ...video, posts: [{ ...post, looks: [look, { ...look, id: 'm', views: -1 }, { ...look, id: 'n', views: 1.5 }] }] }])).toBe(2); // prettier-ignore
    expect(left(JSON.parse('[{"__proto__":{"id":"v","changed":1}}]'))).toBe(1);
  });
  it('has no link but to a page, no place but a name, and no text without an end', () => {
    const [entry] = readEntries([{ id: 'v', changed: 1, name: ` a\n b `, topic: 't'.repeat(99), note: `${'x'.repeat(LONGEST_NOTE - 1)}\u{1F600}`, posts: [{ id: 'p', changed: 1, place: 'javascript:', link: 'javascript:alert(1)', at: 0 }] }]).all as [Entry]; // prettier-ignore
    expect([entry.name, entry.topic.length, entry.note.length]).toEqual(['a b', 40, LONGEST_NOTE - 1]);
    expect(only(entry)).toMatchObject({ place: 'other', link: '', looks: [] });
    const place = (place: string) => only(setPost(entry, 'p', { place }, 2)).place;
    expect([place('mastodon'), placeName('mastodon'), placeName('x'), placeName('constructor')]).toEqual(['mastodon', 'mastodon', 'X', 'constructor']); // prettier-ignore
  });
});

describe('a change', () => {
  const entry = posted('a', 7, [7, 100]);
  it('gives back the very same video where nothing comes of it', () => {
    for (const same of [
      setEntry(entry, { name: ' a ' }, NOW + 5),
      setPost(entry, 'ap', { place: 'linkedin', at: only(entry).at }, NOW + 5),
      setPost(entry, 'none', { place: 'x' }, NOW),
      setPost(entry, 'ap', { at: NaN }, NOW),
      setLook(entry, 'ap', 'al0', { views: 100 }, NOW + 5),
      setLook(entry, 'ap', 'al0', {}, NOW),
      addLook(entry, 'ap', 'new', NOW, {}, NOW),
      addLook(entry, 'ap', 'new', NOW, { views: -1 }, NOW),
      addLook(entry, 'ap', 'al0', NOW, { views: 1 }, NOW),
      addPost(entry, 'ap', { at: 1 }, NOW),
      addPost(entry, 'new', { at: NaN }, NOW),
      removePost(entry, 'none', NOW),
      removeLook(entry, 'ap', 'none', NOW),
      removeLook(removeLook(entry, 'ap', 'al0', NOW), 'ap', 'al0', NOW) && entry,
    ])
      expect(same).toBe(entry);
  });
  it('is later than what was there, though the clock was set back', () => {
    const next = setEntry(entry, { topic: 'How-to' }, 5);
    expect(next).toMatchObject({ topic: 'How-to', changed: NOW + 1 });
    expect(join([next], [entry])).toEqual([next]);
    // Only what was changed says so, or the name of one would undo the numbers of the other.
    const read = setLook(entry, 'ap', 'al0', { views: 7, comments: 2 }, NOW + 9);
    expect([read.changed, only(read).changed, looksOf(only(read))[0]!.changed]).toEqual([NOW, NOW, NOW + 9]);
    // A mark says that something is new, also where a clock that is ahead has written later.
    const ahead = setEntry(posted('b', 1), { topic: 'Ads' }, NOW + 99);
    const marks = [[entry], [read], [entry, ahead], [read, ahead], []].map(markOf);
    expect(new Set(marks).size).toBe(5);
    // Nor does it go by how much there is.
    expect(markOf([setEntry(entry, { note: 'ab' }, NOW)])).not.toBe(markOf([setEntry(entry, { note: 'ba' }, NOW)]));
    expect(markOf(join([ahead], [read]))).toBe(markOf(join([read], [ahead])));
  });
  it('has no more posts or numbers than there is room for', () => {
    let full = entry;
    for (let i = 0; i < 200; i++) {
      full = addPost(full, `p${i}`, { at: i }, NOW);
      full = addLook(full, 'ap', `l${i}`, NOW + i, { views: i }, NOW);
    }
    expect(postsOf(full)).toHaveLength(MOST_POSTS);
    expect(looksOf(postsOf(full).find(({ id }) => id === 'ap')!)).toHaveLength(MOST_LOOKS);
    expect(postsOf(addPost(removePost(full, 'p3', NOW), 'more', { at: 1 }, NOW))).toHaveLength(MOST_POSTS);
  });
});

describe('two journals', () => {
  it('are one with all of both, by the later of each thing', () => {
    const first = posted('a', 7);
    const here = setEntry(first, { name: 'Here' }, NOW + 1);
    const there = addLook(setEntry(first, { note: 'There' }, NOW + 2), 'ap', 'l', NOW, { views: 5 }, NOW + 1);
    const moved = setPost(here, 'ap', { place: 'x' }, NOW + 1);
    const [one] = join([moved, posted('b', 1)], [there, posted('c', 1)]) as Entry[];
    // Its name and its note are one thing, its place another, and its numbers a third.
    expect(one).toMatchObject({ name: 'a', note: 'There' });
    expect(only(one!)).toMatchObject({ place: 'x', looks: [{ views: 5 }] });
    expect(join([posted('b', 1)], [posted('a', 1)]).map(({ id }) => id)).toEqual(['a', 'b']);
  });
  it('have nothing again that was deleted in one of them, whatever was done to it since', () => {
    const entry = posted('a', 7, [7, 1]);
    const late = setPost(setLook(setEntry(entry, { name: 'New' }, NOW + 50), 'ap', 'al0', { views: 2 }, NOW + 50), 'ap', { place: 'x' }, NOW + 50); // prettier-ignore
    expect(join([takeOut(entry, NOW + 1)], [late])).toEqual([{ id: 'a', changed: NOW + 50, gone: true }]);
    expect(videosOf(join([late], [takeOut(entry, NOW + 1)]))).toEqual([]);
    expect(postsOf(join([late], [removePost(entry, 'ap', NOW + 1)])[0] as Entry)).toEqual([]);
    expect(looksOf(only(join([removeLook(entry, 'ap', 'al0', NOW + 1)], [late])[0] as Entry))).toEqual([]);
  });

  /** Does to one what somebody could, and says what it did. */
  const change = (random: Random, journal: Journal, id: () => string, now: number): Journal => {
    const all = videosOf(journal);
    const entry = all.length ? oneOf(random, all) : undefined;
    const post = entry && postsOf(entry).length ? oneOf(random, postsOf(entry)) : undefined;
    const look = post && looksOf(post).length ? oneOf(random, looksOf(post)) : undefined;
    const put = (next: Journal[number]) => join(journal, [next]);
    const text = () => oneOf(random, ['', 'One', 'Two', 'three']);
    const views = between(random, 0, 3);
    const which = between(random, 0, 11);
    if (!entry || which < 2) return put(addPost(newEntry(id(), { name: text() }, now), id(), { at: now }, now));
    if (which === 2) return put(takeOut(entry, now));
    if (which < 5)
      return put(setEntry(entry, { name: text(), topic: text(), project: oneOf(random, ['p1', 'p2']) }, now));
    if (!post || which === 5) return put(addPost(entry, id(), { at: now, place: 'x' }, now));
    if (which === 6) return put(removePost(entry, post.id, now));
    if (which === 7) return put(setPost(entry, post.id, { place: oneOf(random, ['x', 'tiktok']) }, now));
    if (!look || which < 10) return put(addLook(entry, post.id, id(), now, { views }, now));
    if (which === 10) return put(removeLook(entry, post.id, look.id, now));
    return put(setLook(entry, post.id, look.id, { views, comments: 1 }, now));
  };
  /** Every id in it, with whether it is gone. */
  const ids = (journal: Journal) =>
    new Map(
      journal.flatMap((entry) => [
        [entry.id, 'gone' in entry] as const,
        ...('gone' in entry ? [] : entry.posts.flatMap((post) => [
          [post.id, 'gone' in post] as const,
          ...('gone' in post ? [] : post.looks.map((look) => [look.id, 'gone' in look] as const)),
        ])),
      ]),
    ); // prettier-ignore

  it('come to the same in any order, and however often, with nothing lost, at random', () => {
    let [ties, went] = [0, 0];
    for (let seed = 1; seed <= 400; seed++) {
      const random = randomFrom(seed);
      let made = 0;
      const id = () => `i${++made}`;
      // Few moments, so that many things are changed at the same one.
      const some = (from: Journal, most: number) => {
        let journal = from;
        for (let i = between(random, 0, most); i > 0; i--) journal = change(random, journal, id, between(random, 1, 4));
        return journal;
      };
      const base = some([], 6);
      const [a, b, c] = [some(base, 8), some(base, 8), some(base, 8)];
      const all = join(join(a, b), c);
      const say = `seed ${seed}`;
      expect(join(c, join(b, a)), say).toEqual(all);
      expect(join(a, join(b, c)), say).toEqual(all);
      expect(join(all, a), say).toEqual(all);
      expect(join(all, all), say).toEqual(all);
      expect(again(all), say).toEqual({ all, left: 0 });
      const whole = ids(all);
      for (const one of [a, b, c])
        for (const [key, gone] of ids(one)) {
          // What is not there any more was in something that is gone.
          if (whole.has(key)) expect(whole.get(key)! || !gone, `${say}, ${key}`).toBe(true);
          went += Number(gone);
        }
      const lost = [a, b, c].flatMap((one) => [...ids(one).keys()]).filter((key) => !whole.has(key));
      if (lost.length) expect([...whole.values()], say).toContain(true);
      ties += Number(
        a.some((one) =>
          b.some((two) => one.id === two.id && one.changed === two.changed && markOf([one]) !== markOf([two])),
        ),
      );
    }
    expect(Math.min(ties, went)).toBeGreaterThan(50);
  });
});

describe('what is due', () => {
  it.each([
    [6.4, [], false],
    [6.5, [], true],
    [10, [], true],
    [10.1, [], false],
    // Numbers of the first day, or the fourth, are not those of a week.
    [7, [[1, 5], [4.9, 6]], true],
    [7, [[5, 5]], false],
  ] as [number, [number, number][], boolean][])('of a post of %s days ago with %j', (ago, looks, due) => {
    expect(isDue(only(posted('a', ago, ...looks)), NOW)).toBe(due);
  }); // prettier-ignore
  it('is of any place, the one with the least time left first, and of none that is deleted', () => {
    const [a, b, c] = [posted('a', 7), posted('b', 9), posted('c', 8)];
    const two = addPost(a, 'second', { place: 'x', at: NOW - 9.5 * DAY }, NOW);
    expect(dueIn([two, b, takeOut(c, NOW)], NOW).map(({ post }) => post.id)).toEqual(['second', 'bp', 'ap']);
    expect(isDue(only(posted('a', -3)), NOW)).toBe(false);
  });
  it('takes the numbers nearest to seven days for those of the week', () => {
    const week = (...days: number[]) => weekOf(only(posted('a', 30, ...days.map((day, i): [number, number] => [day, i]))))?.views; // prettier-ignore
    expect([week(), week(4.9, 10.1), week(5), week(10), week(5, 7, 9), week(5, 8), week(1, 6, 30)]).toEqual([undefined, undefined, 0, 0, 1, 1, 1]); // prettier-ignore
  });
});

describe('what is on show', () => {
  it('has those posted last first', () => {
    const [old, late] = [posted('old', 30), posted('late', 1)];
    const both = addPost(posted('both', 40), 'x', { at: NOW }, NOW);
    expect(videosOf([old, late, both]).map(({ id }) => id)).toEqual(['both', 'late', 'old']);
  });
  it('knows the video that a project was saved as, the last of them, and none that is deleted', () => {
    const of = (id: string, ago: number, project: string) => setEntry(posted(id, ago), { project }, NOW);
    const all = [of('a', 9, 'p'), of('b', 2, 'p'), of('c', 1, 'q'), posted('d', 0)];
    expect([savedFrom(all, 'p')?.id, savedFrom(all, 'q')?.id, savedFrom(all, 'r')]).toEqual(['b', 'c', undefined]);
    expect(savedFrom(join(all, [takeOut(all[1]!, NOW)]), 'p')?.id).toBe('a');
    // It goes through a file, stays as the rest is changed, and is left out where it is no id.
    expect(readJournal(writeJournal(all))).toEqual({ all, left: 0 });
    expect(setEntry(all[0]!, { name: 'Other' }, NOW)).toMatchObject({ project: 'p' });
    expect(newEntry('a', { project: 'no id' }, NOW)).toEqual(newEntry('a', {}, NOW));
  });
  it('has the topics that are used most first, each once', () => {
    const about = (id: string, topic: string) => newEntry(id, { topic }, NOW);
    const all = [about('a', 'Opinion'), about('b', 'How-to'), about('c', 'How-to'), about('d', ''), about('e', 'Ads'), takeOut(about('f', 'x'), 1)]; // prettier-ignore
    expect(topicsOf(all)).toEqual(['How-to', 'Ads', 'Opinion']);
    expect([topicAs(all, ' how-TO '), topicAs(all, ' New  one'), topicAs(all, '')]).toEqual(['How-to', 'New one', '']);
  });
});

describe('what is typed', () => {
  it.each([
    ['1240', 1240],
    ['1,240', 1240],
    ['1.240', 1240],
    [' 1 240 ', 1240],
    ['1\u202f240\u00a0', 1240],
    ['1,234,567', 1234567],
    ['0', 0],
    ['1.2K', 1200],
    ['1,25k', 1250],
    ['3m', 3000000],
    ['12k', 12000],
    ['', 'none'],
    ['  ', 'none'],
    ['12.5', 'wrong'],
    ['1,24', 'wrong'],
    ['1,234.567', 'wrong'],
    ['-3', 'wrong'],
    ['1e3', 'wrong'],
    ['about 40', 'wrong'],
    ['9'.repeat(20), 'wrong'],
  ])('%j is %j', (typed, count) => expect(readCount(typed)).toBe(count));

  const AT = Date.UTC(2026, 11, 30, 8, 10, 0, 5);
  const LINKEDIN = String((BigInt(AT) << 22n) + 12345n);
  it.each([
    [`https://www.linkedin.com/posts/someone_a-post-activity-${LINKEDIN}-AbCd?utm_source=share`, 'linkedin', AT],
    [`https://linkedin.com/feed/update/urn:li:activity:${LINKEDIN}/`, 'linkedin', AT],
    [`https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A${LINKEDIN}`, 'linkedin', AT],
    [`  https://www.linkedin.com/posts/x-ugcPost-${LINKEDIN}-a `, 'linkedin', AT],
    ['https://lnkd.in/eAbCd', 'linkedin', undefined],
    [`https://www.tiktok.com/@me/video/${(BigInt(Math.floor(AT / 1000)) << 32n) + 9n}`, 'tiktok', AT - 5],
    [`https://x.com/me/status/${((BigInt(AT) - 1288834974657n) << 22n) + 7n}?s=20`, 'x', AT],
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube', undefined],
    ['https://www.youtube.com/shorts/abc', 'youtube', undefined],
    ['https://www.instagram.com/reel/abc/', 'instagram', undefined],
    // A time that cannot be is not said, and nor is one out of half a number.
    ['https://x.com/me/status/999999999999999', 'x', 1289073393236],
    ['https://www.linkedin.com/posts/a-activity-9999999999999999999-a', 'linkedin', undefined],
    [`https://www.linkedin.com/posts/a-activity-${LINKEDIN}1-a`, 'linkedin', undefined],
  ])('%s is of a place and a time', (link, place, at) => {
    expect(readLink(link, AT + 1000)).toEqual(at === undefined ? { place } : { place, at });
  });
  it('knows no other link, and none that only looks like one', () => {
    for (const link of [
      '',
      'linkedin.com/posts/a',
      'https://example.com/linkedin.com',
      'https://notlinkedin.com/a',
      'https://linkedin.com.example.com/a',
      'https://linkedin.com@example.com/a',
      'https://netflix.com/',
    ])
      // prettier-ignore
      expect(readLink(link, AT), link).toBeUndefined();
  });
});

describe('the table', () => {
  it('has a row to each time numbers were read, and nothing that a spreadsheet would run', () => {
    let entry = posted('a', 10, [1, 5], [7, 1240]);
    entry = setEntry(entry, { name: '=1+1', topic: 'How, to', note: 'Said "yes"\nand no' }, NOW);
    entry = setPost(entry, 'ap', { says: '=2+2' }, NOW);
    const rows = tableOf([entry, newEntry('b', { name: 'No post' }, 1), takeOut(posted('c', 1), NOW)], (at) => `d${Math.round((at - NOW) / DAY)}`); // prettier-ignore
    expect(rows.split('\r\n')).toEqual([
      'Video,Topic,Place,Posted,Link,Numbers from,Days after,Views,Reactions,Comments,Note,Words of the post',
      `'=1+1,"How, to",LinkedIn,d-10,,d-9,1,5,,,"Said ""yes""\nand no",'=2+2`,
      `'=1+1,"How, to",LinkedIn,d-10,,d-3,7,1240,,,"Said ""yes""\nand no",'=2+2`,
      'No post,,,,,,,,,,,',
      '',
    ]);
  });
});

it('has a way to say every number it keeps', () => {
  const all: Required<Pick<Look, (typeof COUNTS)[number]>> = { views: 1, reactions: 2, comments: 3 };
  const entry = addLook(posted('a', 7), 'ap', 'l', NOW, all, NOW);
  expect(looksOf(only(again([entry]).all[0] as Entry))[0]).toMatchObject(all);
});

describe('the words that were posted', () => {
  const words = 'The hook.\n\nAnd more. 😀';
  const mine = addPost(newEntry('a', { name: 'a' }, NOW), 'ap', { place: 'linkedin', at: NOW, says: words }, NOW);
  it('are read as the first journal that had any wrote them', () => {
    const text = readFileSync('test/journals/2.json', 'utf8');
    const { all, left } = read(text);
    expect([left, all.map((one) => only(one as Entry).says)]).toEqual([0, ['The hook.\n\nAnd more. 😀', undefined]]);
    expect(writeJournal(all)).toBe(text);
  });
  it('are kept as they were, and not there where there are none', () => {
    expect(only(again([mine]).all[0] as Entry).says).toBe(words);
    expect(only(posted('b', 1))).not.toHaveProperty('says');
    expect(only(setPost(mine, 'ap', { says: '' }, NOW))).not.toHaveProperty('says');
    for (const wrong of [7, null, ['x'], ''])
      expect(only(readEntries([{ ...mine, posts: [{ ...only(mine), says: wrong }] }]).all[0] as Entry)).not.toHaveProperty('says'); // prettier-ignore
    const long = setPost(mine, 'ap', { says: `a${'😀'.repeat(3000)}` }, NOW);
    expect(only(long).says!.length).toBe(4999);
  });
  it('are changed by themselves, and stay as something else of the post is', () => {
    const next = setPost(mine, 'ap', { says: 'Other.' }, NOW);
    expect(only(next)).toMatchObject({ says: 'Other.', place: 'linkedin', changed: NOW + 1 });
    expect(setPost(next, 'ap', { says: 'Other.' }, NOW)).toBe(next);
    expect(only(setPost(next, 'ap', { place: 'x' }, NOW)).says).toBe('Other.');
  });
  it('are joined as the rest of a post is, and come back where an older page left them out', () => {
    const next = setPost(mine, 'ap', { says: 'Later.' }, NOW);
    for (const both of [join([mine], [next]), join([next], [mine])]) expect(only(both[0] as Entry).says).toBe('Later.');
    const { says, ...bare } = only(mine);
    expect(says).toBe(words);
    const older = { ...mine, posts: [bare] };
    for (const both of [join([mine], [older]), join([older], [mine])]) expect(only(both[0] as Entry).says).toBe(words);
  });
});
