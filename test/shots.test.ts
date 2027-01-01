/** From the script to the timeline: where a clip that is dropped on its shot goes, and what lining up does to all the rest. */
import { describe, expect, it } from 'vitest';
import { add, addLayer, addMedia, change, findItem, idOf, move, remove, setJoin, setTransition, split } from '../src/core/edits'; // prettier-ignore
import type { Item, Project } from '../src/core/project';
import { addShot, beginning, changeShot, moveShot, removeShot } from '../src/core/script';
import {
  film,
  itemsOf,
  lineUp,
  nextToFilm,
  opened,
  setShot,
  stops,
  stretches,
  voicedInLine,
  withTitles,
} from '../src/core/shots';
import { soundApart } from '../src/core/tools';
import { ME, unread, voiced } from '../src/core/voice';
import { broken } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

/** Three shots, and the files of `files`. A short title is there for 75 frames, another card for 120, and a join takes 30. */
function begun(...says: string[]) {
  const all = files();
  const ids: string[] = [];
  let { project } = all;
  for (const words of says.length ? says : ['One.', 'Two.', 'Three.']) {
    project = addShot(project, { says: words });
    ids.push(idOf(project));
  }
  const [one, two, three] = ids as [string, string, string];
  return { ...all, project, one, two, three };
}
const good = (project: Project) => {
  expect(broken(project)).toEqual([]);
  expect(lineUp(project, { cards: false }), 'once more').toBe(project);
  return project;
};
const layer = (project: Project, id = PICTURES) => project.layers.find((one) => one.id === id)!.items;
const name = ({ what, shot }: Item) => (what.kind === 'title' ? what.style : (shot ?? '-'));
const order = (project: Project) => layer(project).map(name).join(' ');
const lastOf = (project: Project, shot: string) => itemsOf(project, shot).at(-1)!.id;
/** A sound of so many seconds that is said for a shot, put where the voices go. */
function say(project: Project, shot: string, seconds: number): Project {
  const file = addMedia(project, { kind: 'sound', name: 'v', lasts: seconds * 3000, width: 0, height: 0, heard: true });
  return voiced(file, shot, idOf(file), { by: ME, parts: [{ says: 'x', ends: seconds * 3000 }] });
}

describe('a clip dropped on its shot', () => {
  it('stands in the order of the script, between the title card and the credits', () => {
    const { project, long, short, image, one, two, three } = begun();
    const first = good(film(project, one, long));
    // The clip is heard, so it is brief to and from the cards: 12 frames.
    expect(line(first)).toBe('0-75 63-363 351-471');
    expect(order(first)).toBe(`title ${one} credits`);
    const second = good(film(first, three, short));
    // Nothing is said over by the next shot, and what says nothing has the usual 30.
    expect(line(second)).toBe('0-75 63-363 363-423 393-513');
    const third = good(film(second, two, image));
    expect(order(third)).toBe(`title ${one} ${two} ${three} credits`);
    expect(line(third)).toBe('0-75 63-363 363-423 393-453 423-543');
    // The same whichever came first.
    expect(line(film(film(film(project, two, image), three, short), one, long))).toBe(line(third));
  });
  it('waits no longer for a title than it takes to read', () => {
    const { project, long, one } = begun('Most teams buy an AI tool too soon. Why?');
    // Eight words: 15 frames, and 8 for each.
    expect(line(good(film(project, one, long)))).toBe('0-79 67-367 355-475');
  });
  it('is asked for by the first shot that has none', () => {
    const { project, long, image, one, two, three } = begun();
    expect(nextToFilm(project)!.id).toBe(one);
    expect(nextToFilm(film(film(project, one, long), three, image))!.id).toBe(two);
    // One that is only heard is still to be seen, and one with nothing in it is not.
    expect(nextToFilm(say(film(project, one, long), two, 1))!.id).toBe(two);
    expect(nextToFilm(changeShot(film(project, one, long), two, { says: ' ' }))!.id).toBe(three);
    expect(nextToFilm(begun('One.').project && files().project)).toBeUndefined();
  });
  it('is by the usual transition of the pack, and the title says how the script begins', () => {
    const { project, long, one } = begun('Two days in Rome. We walked.');
    const pack = { colours: { paper: '#ffffff', ink: '#000000', accent: '#000000', second: '#000000', subject: '#000000' }, fonts: {}, always: {} }; // prettier-ignore
    const next = good(film({ ...project, pack: { ...pack, transitions: [{ id: 'WhipPan', settings: {} }] } }, one, long)); // prettier-ignore
    expect(layer(next).map(({ transition }) => transition?.id)).toEqual([undefined, 'WhipPan', 'WhipPan']);
    expect(layer(next)[0]!.what).toMatchObject({ text: 'Two days in Rome' });
    // One that has neither card has none put in.
    const none = good(film({ ...project, pack: { ...pack, cards: {} } }, one, long));
    expect(line(none)).toBe('0-300');
  });
  it('has both of two that were filmed for one shot, in the order they came', () => {
    const { project, long, short, one, two } = begun();
    const all = good(film(film(film(project, one, long), two, long), one, short));
    expect(layer(all).map((item) => ('media' in item.what ? item.what.media : ''))).toEqual(['', long, short, long, '']); // prettier-ignore
    expect(itemsOf(all, one)).toHaveLength(2);
  });
  it('does not bring back cards that were taken out', () => {
    const { project, long, short, one, two } = begun();
    const first = film(project, one, long);
    const bare = remove(first, [layer(first)[0]!.id, layer(first)[2]!.id], true);
    const next = good(film(bare, two, short));
    expect(order(next)).toBe(`${one} ${two}`);
    expect(order(good(lineUp(next)))).toBe(`title ${one} ${two} credits`);
  });
  it('is there for about as long as its words, if it is a still, or for as long as they are heard', () => {
    // 20 words are 8 s by 150 a minute.
    const { project, image, one, two, three } = begun('word '.repeat(20), 'Hi', '');
    const lasts = (from: Project, shot: string) => itemsOf(film(from, shot, image), shot)[0]!.lasts;
    expect([one, two, three].map((shot) => lasts(project, shot))).toEqual([240, 60, 120]);
    // With 12 frames of quiet after it, and 30 to become the credits.
    expect(lasts(say(project, one, 4), one)).toBe(120 + 12 + 30);
  });
  it('is cut short where there is no room for all of it, and refused where there is none', () => {
    const { project, one, two } = begun();
    const hour = addMedia(project, { kind: 'video', name: 'hour', lasts: 10_800_000, width: 9, height: 9, heard: true }); // prettier-ignore
    const next = good(film(hour, one, idOf(hour)));
    expect(line(next)).toBe('0-75 63-8892 8880-9000');
    expect(film(next, two, idOf(hour))).toBe(next);
  });
  it('is nothing where there is no such shot or file, or it is a font, and has a layer made where there is none', () => {
    const { project, long, one } = begun();
    expect(film(project, 'n999', long)).toBe(project);
    expect(film(project, one, 'n999')).toBe(project);
    const font = addMedia(project, { kind: 'font', name: 'f', lasts: 0, width: 0, height: 0, heard: false });
    expect(film(font, one, idOf(font))).toBe(font);
    const bare = { ...project, layers: project.layers.filter(({ kind }) => kind === 'sound') };
    expect(itemsOf(film(bare, one, long), one)).toHaveLength(1);
  });
  it('is what the shot says, if it is a sound', () => {
    const { project, song, long, one } = begun();
    const next = good(film(film(project, one, long), one, song));
    expect(line(next, SOUNDS)).toBe('63-1863');
    // Nothing is seen from the end of the clip on.
    expect(line(next)).toBe('0-75 63-363 1875-1995');
  });
});

describe('lining up', () => {
  /** A title, three clips of 300, 60 and 60 frames, and credits: see the first test. */
  const all = () => {
    const from = begun();
    const { project, long, short, image, one, two, three } = from;
    return { ...from, project: film(film(film(project, one, long), two, image), three, short) };
  };
  it('puts them in the order the script has since', () => {
    const { project, one, two, three } = all();
    const moved = moveShot(project, three, 0);
    expect(line(moved)).toBe(line(project));
    const next = good(lineUp(moved));
    expect(order(next)).toBe(`title ${three} ${one} ${two} credits`);
    expect(line(next)).toBe('0-75 45-105 105-405 405-465 435-555');
  });
  it('changes nothing where all of it is in order, or nothing is of any shot', () => {
    const { project, long } = all();
    expect(lineUp(project)).toBe(project);
    const none = begun().project;
    expect(lineUp(none)).toBe(none);
    const unsaid = add(none, PICTURES, { media: long });
    expect(lineUp(unsaid)).toBe(unsaid);
    const bare = { ...project };
    delete (bare as { script?: unknown }).script;
    expect(lineUp(bare)).toBe(bare);
  });
  it('leaves a cut a cut, and a transition as long and as it was', () => {
    const { project, one, three } = all();
    const [, a, b, c] = layer(project).map(({ id }) => id) as [string, string, string, string];
    const cut = setTransition(setJoin(setJoin(project, b, 0), c, 10), c, { id: 'InkBleed', settings: {} });
    expect(lineUp(cut)).toBe(cut);
    // The pieces of one clip go together, with the cut between them.
    const pieces = split(cut, a, 200);
    const next = good(lineUp(moveShot(pieces, one, 2)));
    expect(order(next).split(' ').slice(2)).toEqual([three, one, one, 'credits']);
    const [, , ink, first, second] = layer(next);
    expect(ink!.transition!.id).toBe('InkBleed');
    expect(second!.at).toBe(first!.at + first!.lasts);
  });
  it('closes gaps, and has pieces with something gone from between them meet in a cut', () => {
    const { project, one } = all();
    const a = lastOf(project, one);
    const cut = split(split(project, a, 200), idOf(split(project, a, 200)), 250);
    const gone = remove(cut, [itemsOf(cut, one)[1]!.id]);
    expect(line(gone)).toBe('0-75 63-200 250-363 363-423 393-453 423-543');
    expect(line(good(lineUp(gone)))).toBe('0-75 63-200 200-313 313-373 343-403 373-493');
  });
  it('keeps what is of no shot by what it came after', () => {
    const { project, image, one, two, three } = all();
    const after = add(project, PICTURES, { media: image }, 300);
    expect(order(after)).toBe(`title ${one} - ${two} ${three} credits`);
    expect(order(good(lineUp(moveShot(after, one, 1))))).toBe(`title ${two} ${one} - ${three} credits`);
    // One whose shot is gone is of none.
    expect(order(good(lineUp(moveShot(removeShot(project, two), three, 0))))).toBe(`title ${three} ${one} ${two} credits`); // prettier-ignore
    // A clip before the title card stays before it.
    const cold = film(
      remove(
        project,
        layer(project).map(({ id }) => id),
      ),
      one,
      image,
    );
    const hook = move(cold, lastOf(cold, one), 0);
    expect(order(hook)).toBe(`${one} title credits`);
    expect(order(good(lineUp(hook)))).toBe(`${one} title credits`);
  });
  it('has the next shot wait for what is said, holding a still, and seeing nothing after a clip', () => {
    const { project, image, one } = begun();
    const still = film(project, one, image);
    expect(line(still)).toBe('0-75 45-105 75-195');
    const heard = good(lineUp(say(still, one, 3)));
    expect(line(heard, SOUNDS)).toBe('45-135');
    expect(line(heard)).toBe('0-75 45-177 147-267');

    const { short, long, two, ...from } = begun();
    const clips = good(lineUp(say(film(film(from.project, one, short), two, long), one, 5)));
    expect(line(clips, SOUNDS)).toBe('45-195');
    expect(line(clips)).toBe('0-75 45-105 207-507 495-615');
  });
  it('holds the last still until all is said, though nothing comes after it', () => {
    const { project, image, one } = begun();
    const still = film(project, one, image);
    const bare = remove(still, layer(still).filter(({ what }) => what.kind === 'title').map(({ id }) => id), true); // prettier-ignore
    const said = good(lineUp(say(move(bare, lastOf(bare, one), 0), one, 3), { cards: false }));
    expect([line(said), line(said, SOUNDS)]).toEqual(['0-90', '0-90']);
  });
  it('keeps the pieces of a voice as far from each other where music has them come later', () => {
    const { project, long, one, two } = begun();
    const said = say(film(film(project, one, long), two, long), two, 2);
    const cut = split(said, layer(said, SOUNDS)[0]!.id, 385);
    const pieces = move(cut, idOf(cut), 475);
    expect(line(pieces, SOUNDS)).toBe('363-385 475-513');
    const jingle = addMedia(pieces, { kind: 'sound', name: 'j', lasts: 10_000, width: 0, height: 0, heard: true });
    const music = add(jingle, SOUNDS, { media: idOf(jingle) }, 40);
    // The clip goes to 63, where the music is until 140.
    const next = good(lineUp(moveShot(music, two, 0)));
    expect(line(next, SOUNDS)).toBe('40-140 140-162 252-290');
  });
  it('takes each voice along with its shot, though none of its pictures is there', () => {
    const { project, long, one, two, three } = begun();
    let said = [one, two, three].reduce((so, shot) => say(so, shot, 1), project);
    said = good(film(film(said, one, long), three, long));
    // The second is heard over nothing: 63 + 300 to its end, and 12 more.
    expect(line(said, SOUNDS)).toBe('63-93 363-393 405-435');
    const next = good(lineUp(moveShot(said, two, 2)));
    expect(layer(next, SOUNDS).map(({ shot }) => shot)).toEqual([one, three, two]);
  });
  it('leaves a voice that was put later in its shot there', () => {
    const { project, long, one, two } = begun();
    const said = say(film(film(project, one, long), two, long), two, 1);
    const voice = layer(said, SOUNDS)[0]!;
    const later = move(said, voice.id, voice.at + 50);
    expect(lineUp(later)).toBe(later);
    const next = lineUp(moveShot(later, two, 0));
    expect(line(next, SOUNDS)).toBe('113-143');
  });
  it('takes what lies over a clip along, and its own sound, and leaves music', () => {
    const { project, song, long, one, three, two } = all();
    const [clip] = itemsOf(project, one);
    let more = soundApart(project, clip!.id);
    const sound = idOf(more);
    more = addLayer(more, 'sound');
    more = add(more, idOf(more), { media: song }, 0);
    const music = idOf(more);
    more = addLayer(more, 'picture');
    more = add(more, idOf(more), { text: '', style: 'strip' }, 200);
    const strip = idOf(more);
    const next = good(lineUp(moveShot(more, three, 0)));
    const at = (id: string) => findItem(next, id)!.item.at;
    expect([at(clip!.id), at(sound), at(strip), at(music)]).toEqual([105, 105, 242, 0]);
    // So does the sound of a clip that is of no shot, as the title card comes before both.
    const alone = add(begun().project, PICTURES, { media: long });
    const apart = soundApart(alone, idOf(alone));
    const [its, both] = [idOf(apart), film(apart, two, long)];
    const lined = good(lineUp(both));
    expect(order(lined)).toBe(`title - ${two} credits`);
    expect(findItem(lined, its)!.item.at).toBe(45);
    expect(findItem(lined, idOf(alone))!.item.at).toBe(45);
  });
  it('refuses what would be too long, and all of it', () => {
    const { project, long, one } = begun();
    const file = addMedia(project, { kind: 'video', name: 'x', lasts: 900_000, width: 9, height: 9, heard: false });
    const full = setShot(add(file, PICTURES, { media: idOf(file) }), idOf(add(file, PICTURES, { media: idOf(file) })), one); // prettier-ignore
    expect(line(full)).toBe('0-9000');
    expect(lineUp(full)).toBe(full);
    expect(film(full, one, long)).toBe(full);
  });
});

describe('a voice', () => {
  const read = (project: Project, shot: string, seconds: number) => {
    const file = addMedia(project, { kind: 'sound', name: 'v', lasts: seconds * 3000, width: 0, height: 0, heard: true }); // prettier-ignore
    return voicedInLine(file, shot, idOf(file), { by: 'heart', parts: [{ says: 'x', ends: seconds * 3000 }] });
  };
  it('of a shot with nothing filmed comes after the shots before it, and what is after it waits', () => {
    const { project, long, one, two, three } = begun();
    // 0-75, 63-363 and the credits: the voice is not under the title, and is over before the credits.
    const last = good(read(film(project, one, long), three, 2));
    expect(line(last, SOUNDS)).toBe('363-423');
    expect(line(last)).toBe('0-75 63-363 435-555');
    // Between two clips, the second waits for it.
    const between = good(read(film(film(project, one, long), three, long), two, 1));
    expect(line(between, SOUNDS)).toBe('363-393');
    expect(line(between)).toBe('0-75 63-363 405-705 693-813');
  });
  it('is a video by itself: the first brings the title, after the hook, and the credits, after the last', () => {
    const { project, long, one, two, three } = begun();
    const script = project.script!.map((shot) => (shot.id === one ? { ...shot, part: 'hook' as const } : shot));
    const from = { ...project, script };
    const heard = (now: Project, shot: string, seconds: number) => opened(now, read(now, shot, seconds));
    const first = good(heard(from, one, 2));
    // Quiet for 12 frames after the hook, then the title for 75, and the credits after it.
    expect(line(first, SOUNDS)).toBe('0-60');
    expect(line(first)).toBe('72-147 117-237');
    const all = good(heard(heard(first, two, 1), three, 1));
    expect(line(all, SOUNDS)).toBe('0-60 147-177 189-219');
    expect(line(all)).toBe('72-147 231-351');
    expect(lineUp(all)).toBe(all);
    // A clip goes with its voice, between the two.
    expect(order(good(film(all, two, long)))).toBe(`title ${two} credits`);
    // Not again once somebody has taken them out, but where they are asked for, and then where they were.
    const plain = { ...all, layers: all.layers.map((its) => (its.id === PICTURES ? { ...its, items: [] } : its)) };
    expect(line(heard(plain, three, 1))).toBe('');
    expect(line(good(withTitles(plain)))).toBe('72-147 231-351');
  });
  it('is laid out by the script with nothing else to see than what begins and ends a video', () => {
    const { project, image, one } = begun();
    const heard = read(add(project, PICTURES, { media: image }, 0), one, 2);
    expect(line(heard)).toBe('0-120');
    expect(lineUp(heard)).toBe(heard);
    // The credits are after what is said all the same.
    expect(line(good(withTitles(heard)))).toMatch(/^0-/);
  });
  it('moves nothing about that somebody laid out by hand, but comes after what is shown before it all the same', () => {
    const { project, long, one, two } = begun();
    const filmed = film(project, one, long);
    const apart = move(filmed, lastOf(filmed, one), 200);
    expect(lineUp(apart, { cards: false })).not.toBe(apart);
    const next = read(apart, two, 1);
    expect(line(next)).toBe(line(apart));
    expect(line(next, SOUNDS)).toBe('500-530');
  });
  it('is not to be read for a shot whose clip is heard, unless that was turned off or says nothing', () => {
    const { project, long, short, image, one, two, three } = begun();
    const all = film(film(film(project, one, long), two, short), three, image);
    const left = (from: Project) => unread(from).map(({ id }) => id);
    expect(left(all)).toEqual([two, three]);
    const clip = lastOf(all, one);
    expect(left(change(all, clip, { volume: 0 }))).toEqual([one, two, three]);
    // Its sound is heard as well where that was taken off it.
    expect(left(soundApart(all, clip))).toEqual([two, three]);
  });
});

it('something there already is said to be of a shot, or of none, and stays where it is', () => {
  const { project, long, one, two } = begun();
  const there = add(add(project, PICTURES, { media: long }), PICTURES, { media: long });
  const [a, b] = layer(there).map(({ id }) => id) as [string, string];
  const next = setShot(setShot(there, a, two), b, one);
  expect(line(next)).toBe(line(there));
  expect(order(good(lineUp(next)))).toBe(`title ${one} ${two} credits`);
  expect(setShot(next, a, two)).toBe(next);
  expect(setShot(next, a, 'n999')).toBe(next);
  expect(setShot(next, 'n999', one)).toBe(next);
  expect(findItem(setShot(next, a, undefined), a)!.item).not.toHaveProperty('shot');
  expect(setShot(there, a, undefined)).toBe(there);
});

it('a script begins with its first words', () => {
  const { project, one } = begun('', ' … Hello\nthere. You');
  expect(beginning(project.script)).toBe('Hello');
  expect(beginning(changeShot(project, one, { says: 'Why  now? Because' }).script)).toBe('Why now');
  expect(beginning([])).toBeUndefined();
});

describe('where the shots are', () => {
  const where = (project: Project) => stretches(project).map(({ i, from, to }) => `${i + 1}: ${from}-${to}`);

  it('is from where each begins to where the next does, in the order they come', () => {
    const { project, one, two, three, short } = begun();
    expect([where(project), stops(project)]).toEqual([[], []]);
    const all = [one, two, three].reduce((from, shot) => film(from, shot, short), project);
    // The title goes into the first, each into the next, and the last into the credits.
    const items = layer(all);
    expect(where(all)).toEqual([1, 2, 3].map((n) => `${n}: ${items[n]!.at}-${n < 3 ? items[n + 1]!.at : items[3]!.at + 60}`)); // prettier-ignore
    const overs = items.map((item, i) => (i ? items[i - 1]!.at + items[i - 1]!.lasts - item.at : 0));
    expect(stops(all)).toEqual(items.map((item, i) => item.at + overs[i]!));
    // Cut in two it is still one shot.
    const cut = split(all, items[1]!.id, items[1]!.at + 30);
    expect([where(cut), stops(cut)]).toEqual([where(all), stops(all)]);
  });

  it('is twice where it is in two places, and up to the end of what is said', () => {
    const { project, one, two, short } = begun();
    const bare = [one, two].reduce((from, shot) => add(from, PICTURES, { media: short }, shot === one ? 0 : 100), project); // prettier-ignore
    const [a, b] = layer(bare).map(({ id }) => id) as [string, string];
    const again = add(bare, PICTURES, { media: short }, 200);
    const all = setShot(setShot(setShot(again, a, one), b, two), idOf(again), one);
    expect(where(all)).toEqual(['1: 0-60', '2: 100-160', '1: 200-260']);
    expect(stops(all)).toEqual([0, 100, 200]);
    // A voice of 4 seconds goes on after its picture, and no farther than the next.
    expect(where(say(setShot(setShot(bare, a, one), b, two), one, 4))[0]).toBe('1: 0-100');
  });

  it('is by its voice where nothing was filmed for it', () => {
    const { project, one, two } = begun();
    const said = say(say(project, one, 2), two, 1);
    const [first, second] = layer(said, SOUNDS);
    expect(where(said)).toEqual([`1: ${first!.at}-${first!.at + 60}`, `2: ${second!.at}-${second!.at + 30}`]);
    expect(stops(said)).toEqual([first!.at, second!.at]);
  });
});

it('brings only the cards that it is asked for', () => {
  const { project, one, short } = begun();
  const bare = add(project, PICTURES, { media: short }, 0);
  const shot = setShot(bare, idOf(bare), one);
  expect(order(good(lineUp(shot, { cards: ['credits'] })))).toBe(`${one} credits`);
  expect(order(good(lineUp(shot, { cards: ['title'] })))).toBe(`title ${one}`);
  expect(lineUp(shot, { cards: [] })).toBe(shot);
  expect(lineUp(shot, { cards: ['title', 'credits'] })).toEqual(lineUp(shot));
});
