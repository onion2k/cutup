/**
 * What must be true of every project, however it came about, and what is on show at each frame, both worked out the long
 * way round. They share nothing with the code they are held against but the shape and the limits.
 */
import type { Card } from '../src/core/cards';
import type { Item, Project, Sits } from '../src/core/project';
import type { Woven } from '../src/core/weaving';
import { valueAt, type Varying } from '../src/core/varying';

const RANGES: Record<string, [number, number]> = { x: [-2, 3], y: [-2, 3], size: [0.01, 10], turn: [-3600, 3600], opacity: [0, 1], volume: [0, 2], strength: [0, 1], setting: [-Number.MAX_VALUE, Number.MAX_VALUE] }; // prettier-ignore

const SIZES = { wide: [1920, 1080], square: [1080, 1080], portrait: [1080, 1350], tall: [1080, 1920] } as const;
const NAMES = ['paper', 'ink', 'accent', 'second', 'subject'];
/** What must be true of the look of a card. */
export function brokenLook({ name, ground, marks, lines, picture, asks }: Card): string[] {
  const wrong: string[] = [];
  const say = (is: boolean, what: string) => {
    if (!is) wrong.push(what);
  };
  say(name.length > 0, 'a card has no name');
  say(marks.length <= 12 && lines.length <= 12, 'a card has too much on it');
  const colours = [ground, ...marks.flatMap(({ colour, edge }) => [colour, edge]), ...lines.flatMap(({ colour, block }) => [colour, block])]; // prettier-ignore
  say(colours.every((one) => one === undefined || NAMES.includes(one)), 'a card has a colour that is none'); // prettier-ignore
  for (const at of [...marks, ...lines].map(({ at }) => at).concat(picture ?? []))
    for (const [shape, [width, height]] of Object.entries(SIZES)) {
      const [x, y, w, h] = at[shape as keyof typeof SIZES];
      say([x, y, w, h].every(Number.isInteger), 'something on a card is not on whole pixels');
      say(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height, 'something is out of the frame');
    }
  for (const { most, least } of lines)
    say(least >= 12 && least <= most && most <= 400, 'words are of no size there is');
  const own = lines.map(({ name }) => name).filter((one) => !['text', 'series', 'name', 'role', 'link'].includes(one));
  say([...new Set(own)].sort().join() === Object.keys(asks).sort().join(), 'words are asked for that are nowhere, or the reverse'); // prettier-ignore
  return wrong;
}

export function broken(project: Project): string[] {
  const wrong: string[] = [];
  const say = (is: boolean, what: string) => {
    if (!is) wrong.push(what);
  };
  const { script } = project;
  const ids = [project.media, project.layers, script ?? [], ...project.layers.map(({ items }) => items)].flat().map(({ id }) => id); // prettier-ignore
  say(new Set(ids).size === ids.length, 'an id is there twice');
  say(ids.every((id) => Number(id.slice(1)) <= project.made), 'an id was never given out'); // prettier-ignore
  say(!('script' in project) || (script!.length > 0 && script!.length <= 100), 'a script has no shots, or too many');
  for (const { id, says, like } of script ?? [])
    say(
      like === undefined || (!says && !!like.trim() && like.length <= 2000),
      `${id} says something, and what was said before`,
    );
  for (const { id, says, sees } of script ?? [])
    say(says.length <= 2000 && sees.length <= 2000, `${id} says too much, or shows it`);
  const ranks = (script ?? []).map(({ part }) => ['hook', undefined, 'close'].indexOf(part));
  say(
    ranks.every((rank, i) => rank >= (ranks[i - 1] ?? 0)),
    'the hook is not first, or the close not last',
  );
  for (const { id, part, chapter } of script ?? [])
    say(
      chapter === undefined || (!part && chapter.length <= 60),
      `${id} begins a chapter where there is none, or a long one`,
    );
  const { without } = project;
  say(
    !without || (without.length > 0 && new Set(without).size === without.length),
    'it does without nothing, and says so',
  );
  const { letBe } = project;
  say(
    !letBe || (letBe.length > 0 && new Set(letBe.map(({ check }) => check)).size === letBe.length && letBe.every(({ check, much }) => check !== 'missing' && much >= 0 && Number.isFinite(much))), // prettier-ignore
    'nothing is let be, or something twice, or a file that is not here',
  );
  const { post } = project;
  say(
    !post || (Object.keys(post).length > 0 && Object.entries(post).every(([place, text]) => ['linkedin', 'youtube'].includes(place) && text.length <= 5000 && !/[\uD800-\uDBFF]$/.test(text))), // prettier-ignore
    'a post is for no place there is, or is cut in a letter, or there is none and it says so',
  );
  say(!without?.some((part) => script?.some((one) => one.part === part)), 'it does without what it has');
  for (const { id, shot } of project.layers.flatMap(({ items }) => items))
    say(shot === undefined || Number(shot.slice(1)) <= project.made, `${id} is of a shot that is yet to be`);
  for (const { id, heard, lasts, words } of project.media) {
    if (!words) continue;
    say(heard && words.length > 0 && words.length <= 20_000, `${id} has words that nobody says, or none and says so`);
    words.forEach(({ says, from, to }, i) => {
      say(Number.isInteger(from) && Number.isInteger(to) && from < to && to <= lasts, `a word of ${id} is never said`);
      say(from >= (words[i - 1]?.to ?? 0) && !!says.trim() && says.length <= 200, `a word of ${id} is over another`);
    });
  }
  const { aloud } = project;
  const reads = [...(aloud ? [aloud] : []), ...project.media.flatMap(({ voice }) => (voice ? [voice] : []))];
  for (const { by, speed = 101, pause = 31 } of reads)
    say(!!by.trim() && Number.isInteger(speed) && speed >= 70 && speed <= 140 && speed !== 100 && Number.isInteger(pause) && pause >= 10 && pause <= 150 && pause !== 30, 'it is read as nothing can, or as usual and says so'); // prettier-ignore
  say(!aloud || aloud.by !== 'heart' || Object.keys(aloud).length > 1, 'it is read as usual, and says so');
  say(!('follows' in project) || /^[A-Za-z]/.test(project.follows!), 'its captions go by nothing');
  for (const { id, heard, lasts, beats } of project.media) {
    if (!beats) continue;
    const { at, bar } = beats;
    say(heard && at.length <= 5000 && Number.isInteger(bar) && bar >= 0 && (at.length ? bar < at.length : bar === 0), `${id} has beats it cannot have, or bars of none`); // prettier-ignore
    say(at.every((one, i) => Number.isInteger(one) && one > (at[i - 1] ?? -1) && one <= lasts), `a beat of ${id} is out of order, or past its end`); // prettier-ignore
  }
  for (const { id, heard, lasts, turns } of project.media) {
    if (!turns) continue;
    const { at, size, marked } = turns;
    say(heard && at.length <= 1000 && size.length === at.length && Number.isInteger(marked) && marked >= 0 && marked <= at.length, `${id} has changes it cannot have, or more marked than there are`); // prettier-ignore
    say(at.every((one, i) => Number.isInteger(one) && one > (at[i - 1] ?? -1) && one <= lasts), `a change of ${id} is out of order, or past its end`); // prettier-ignore
    say(size.every((one) => Number.isInteger(one) && one >= 1 && one <= 10_000), `a change of ${id} stands out by no amount`); // prettier-ignore
  }
  for (const { id, kind, heard, lasts, cue } of project.media)
    say(!cue || (kind === 'sound' && heard && Number.isInteger(cue.hit) && cue.hit >= 0 && cue.hit <= lasts && Number.isInteger(cue.gain) && cue.gain > 0), `${id} is no sound that can come with a shot`); // prettier-ignore
  const volume = project.cues?.volume;
  say(
    volume === undefined || (volume >= 0 && volume <= 2 && !Object.is(volume, -0)),
    'what comes with shots is too loud',
  );
  for (const { kind, items } of project.layers)
    say(kind === 'picture' || items.every(({ cue }) => cue === undefined), 'a sound has a sound as it comes');
  const { grade, evened } = project;
  for (const one of [grade, project.pack?.grade])
    say(!one || (!!one.id && one.strength >= 0 && one.strength <= 1 && Object.values(one.settings).every(Number.isFinite)), 'there is a look over it that is none'); // prettier-ignore
  say(evened?.to === undefined || project.media.some(({ id, kind }) => id === evened.to && kind === 'video'), 'its clips are to look like one that is gone'); // prettier-ignore
  for (const { id, kind, tone } of project.media)
    say(!tone || (kind === 'video' && Object.values(tone).every((one: number) => Number.isInteger(one) && Math.abs(one) <= 1500)), `${id} was measured as nothing can be`); // prettier-ignore
  for (const { id, what, ungraded } of project.layers.flatMap(({ items }) => items))
    say(
      !ungraded || what.kind === 'video' || what.kind === 'image' || what.kind === 'empty',
      `${id} keeps colours that it has not`,
    );
  const { heights, ...lying } = project.sits ?? {};
  say(!heights || (Object.keys(heights).length > 0 && Object.entries(heights).every(([shape, high]) => ['wide', 'square', 'portrait', 'tall'].includes(shape) && Number.isInteger(high) && high >= 0 && high <= 100)), 'captions are at no height there is'); // prettier-ignore
  const placed = (sits: Sits | undefined, of: string) =>
    say(!sits || (Object.keys(sits).length > 0 && (Object.values(sits) as string[]).every((one) => ['left', 'centre', 'right', 'top', 'middle', 'bottom'].includes(one))), `${of} are nowhere that is known`); // prettier-ignore
  placed(project.sits && (heights && !Object.keys(lying).length ? undefined : lying), 'its captions');
  for (const { id, captions = [] } of project.media) for (const { sits } of captions) placed(sits, `captions of ${id}`);
  for (const { id, kind, lasts, captions } of project.media) {
    if (!captions) continue;
    say(kind === 'video' || kind === 'sound', `${id} has captions and no time for them`);
    say(captions.length > 0 && captions.length <= 1000, `${id} has no captions and says so, or too many`);
    captions.forEach(({ says, from, to }, i) => {
      say(
        Number.isInteger(from) && Number.isInteger(to) && from < to && to <= lasts,
        `a caption of ${id} is never there`,
      );
      say(from >= (captions[i - 1]?.to ?? 0) && says.length <= 200, `a caption of ${id} is over another, or too long`);
    });
  }
  const varies = (varying: Varying, of: string) => {
    const [least, most] = RANGES[of]!;
    const points = typeof varying === 'number' ? [{ at: 0, value: varying }] : varying;
    say(points.length > 0 && points.length <= 100, `${of} has no points, or too many`);
    points.forEach(({ at, value }, i) => {
      say(value >= least && value <= most, `${of} is past its limits`);
      say(Number.isInteger(at) && (!i || at > points[i - 1]!.at), `the points of ${of} are not in order`);
    });
  };
  /** Words by name, of which none is empty or too long. */
  const said = (words: Readonly<Record<string, string>> | undefined, of: string) => {
    if (!words) return;
    const all = Object.values(words);
    say(all.length <= 20 && all.every(({ length }) => length > 0 && length <= 500), `${of} says too much, or nothing`);
  };
  const appears = project.layers.flatMap(({ items }) => items.map(({ what }) => (what.kind === 'title' ? what.appears : undefined))); // prettier-ignore
  for (const one of [...appears, project.appears]) {
    if (!one) continue;
    say(Number.isInteger(one.lasts) && one.lasts >= 3 && one.lasts <= 150, 'words take longer to come than they can, or no time'); // prettier-ignore
    say(
      ['letter', 'word', 'all'].includes(one.by) && !(one.id === 'type' && one.by === 'all'),
      'words come by nothing',
    );
    const goes = ['across', 'ticker', 'roll', 'turns', 'drift', 'grow', 'build', 'wave', 'pulse', 'sway', 'drawn'].includes(one.id); // prettier-ignore
    say(one.gone === undefined || (one.gone > 0 && one.gone < (goes ? (one.whole ?? 0) : one.lasts)), 'words go on coming that were all there'); // prettier-ignore
    say(one.whole === undefined || (goes && Number.isInteger(one.whole) && one.whole > 0), 'a card was cut that says it was not'); // prettier-ignore
    say(!goes || one !== project.appears, 'captions move for as long as they are there');
  }
  for (const { leaves } of project.layers.flatMap(({ items }) => items.map(({ what }) => (what.kind === 'title' ? what : {}) as { leaves?: NonNullable<(typeof appears)[number]> }))) {
    if (!leaves) continue;
    const { id, by, lasts, gone, whole } = leaves;
    say(Number.isInteger(lasts) && lasts >= 3 && lasts <= 150 && whole === undefined && (gone === undefined || (gone > 0 && gone < lasts)), 'words leave for no time that they can'); // prettier-ignore
    say(['letter', 'word', 'all'].includes(by) && !['across', 'ticker', 'roll', 'turns', 'drift', 'grow', 'wave', 'pulse', 'sway', 'drawn', 'bounce', 'count'].includes(id), 'words leave as they cannot'); // prettier-ignore
  } // prettier-ignore
  if (project.pack?.plan) {
    const { plan } = project.pack;
    const order = plan.map(({ kind }) => ['hook', 'title', 'chapter', 'close', 'credits'].indexOf(kind));
    say(order.every((one, i) => one >= (order[i - 1] ?? 0) && (one !== order[i - 1] || one === 2)), 'the plan is out of order'); // prettier-ignore
    say(order.filter((one) => one === 2).length <= 12, 'the plan has too many chapters');
    for (const { name = '', says = '', seconds } of plan)
      say(name.length <= 60 && says.length <= 200 && Number.isInteger(seconds) && seconds >= 1 && seconds <= 120, 'a part of the plan is past its limits'); // prettier-ignore
  }
  if (project.pack) {
    const { colours, fonts, always } = project.pack;
    say(Object.values(colours).length === 5 && Object.values(colours).every((one) => /^#[0-9a-f]{6}$/.test(one)), 'a colour is none'); // prettier-ignore
    const kinds = Object.values(fonts).map((font) => project.media.find(({ id }) => id === font)?.kind);
    say(kinds.every((kind) => kind === 'font'), 'the cards are in a font that is none'); // prettier-ignore
    said(always, 'every card');
    const { from, cards = {} } = project.pack;
    const there = Object.values(from?.files ?? {});
    say(
      there.every((file) => project.media.some(({ id }) => id === file)),
      'the pack brought a file that is gone',
    );
    say(new Set(there).size === there.length, 'the pack brought a file twice');
    for (const { look } of Object.values(cards)) if (look) brokenLook(look).forEach((what) => say(false, what));
    for (const { picture } of Object.values(cards))
      say(!picture || project.media.find(({ id }) => id === picture)?.kind === 'image', 'a card begins with a picture that is none'); // prettier-ignore
  }
  for (const { kind, items, under, name } of project.layers) {
    say(name === undefined || (name.length > 0 && name.length <= 30 && name === name.replace(/\s+/g, ' ').trim()), 'a layer has a name that is none'); // prettier-ignore
    say(under === undefined || (kind === 'sound' && under >= 0 && under <= 1), 'a layer makes way for no speech');
    const same = project.layers.filter((layer) => layer.kind === kind);
    say(same.length <= (kind === 'picture' ? 4 : 2), 'too many layers');
    const on = new Uint8Array(9000);
    items.forEach((item, i) => {
      const { at, lasts, what } = item;
      say(
        Number.isInteger(at) && Number.isInteger(lasts) && at >= 0 && lasts >= 1,
        `${item.id} is not on whole frames`,
      );
      say(at + lasts <= 9000, `${item.id} goes on past the longest video`);
      say((what.kind === 'sound') === (kind === 'sound'), `${item.id} is on the wrong kind of layer`);
      // One that has no end is not gone through frame by frame.
      if (!(at + lasts <= 9000)) return;
      let beside = 0;
      for (let frame = at; frame < at + lasts; frame++) {
        const before = items[i - 1];
        if (before && before.at + before.lasts > frame) beside++;
        on[frame]!++;
      }
      say(beside <= 150, `${item.id} takes too long to come`);
      say(beside > 0 === (item.transition !== undefined), `${item.id} has a transition and no overlap, or the reverse`);
      if (i) say(at >= items[i - 1]!.at && at + lasts >= items[i - 1]!.at + items[i - 1]!.lasts, `${item.id} is out of order`); // prettier-ignore
      if (what.kind === 'empty')
        say(
          Object.keys(what).join() === 'kind,of' && ['video', 'image'].includes(what.of),
          `${item.id} waits for nothing`,
        );
      if (what.kind === 'title') {
        const its = project.media.find(({ id }) => id === what.picture);
        say(!('picture' in what) || its?.kind === 'image', `${item.id} has a picture that is none`);
        said(what.words, item.id);
      }
      if ('media' in what) {
        say(project.media.find(({ id }) => id === what.media)?.kind !== 'font', `${item.id} shows a font`);
        const media = project.media.find(({ id }) => id === what.media);
        say(media !== undefined, `${item.id} shows a file that is gone`);
        if ('speed' in what && media) {
          say(Number.isInteger(what.from) && Number.isInteger(what.speed), `${item.id} has a part of a part`);
          say(what.from >= 0 && what.from + what.speed * lasts <= media.lasts, `${item.id} goes on past its file`);
        }
      }
      if ('shapes' in item) {
        const shapes = Object.keys(item.shapes!);
        say(kind === 'picture' && shapes.length > 0, `${item.id} lies by itself in no shape, or is a sound`);
        say(shapes.every((shape) => Object.hasOwn(SIZES, shape)), `${item.id} lies in a shape that is none`); // prettier-ignore
      }
      for (const own of [item, ...Object.values(item.shapes ?? {})]) {
        for (const of of ['x', 'y', 'size', 'turn'] as const) varies(own.place[of], of);
        say(
          !('fit' in own) || own.fit === 'fill' || own.fit === 'cover',
          `${item.id} neither fills the frame nor says nothing of it`,
        );
      }
      if ('recordings' in item) {
        const files = item.recordings!.map(({ media }) => media);
        say(files.length > 0 && files.length <= 3 && new Set(files).size === files.length, `${item.id} has no other recordings and says so, or too many, or one twice`); // prettier-ignore
        for (const one of item.recordings!) {
          const { media: id, by = 1 } = one;
          const more = Object.keys(one).some((key) => !['media', 'by', 'zooms', 'marks'].includes(key));
          say(['video', 'image'].includes(what.kind) && project.media.find((one) => one.id === id)?.kind === what.kind, `${item.id} has another recording that is gone, or of another kind`); // prettier-ignore
          say('media' in what && what.media !== id && Number.isInteger(by) && by !== 0 && (what.kind === 'video' || by === 1) && !more, `${item.id} has its own file as another, or one that is out of step by nothing`); // prettier-ignore
        }
      }
      for (const drawn of [item, ...(item.recordings ?? [])]) {
        if ('zooms' in drawn) {
          const zooms = drawn.zooms!;
          say(what.kind === 'video' || what.kind === 'image', `${item.id} is no picture, and is gone in to`);
          say(zooms.length > 0 && zooms.length <= 20, `${item.id} has no zooms and says so, or too many`);
          say(new Set(zooms.map(({ id }) => id)).size === zooms.length, `${item.id} has a zoom twice`);
          zooms.forEach(({ id, at, lasts, box: [x, y, wide, high], ...rest }, i) => {
            say(Number(id.slice(1)) <= project.made && !Object.keys(rest).length, `${id} was never given out, or says more than it is`); // prettier-ignore
            say(Number.isInteger(at) && Number.isInteger(lasts) && lasts >= 1, `${id} is not on whole frames`);
            const before = zooms[i - 1];
            say(!before || at >= before.at + before.lasts, `${id} is over another`);
            say(x >= 0 && y >= 0 && wide >= 0.02 && high >= 0.02 && x + wide < 1 + 1e-9 && y + high < 1 + 1e-9, `${id} is not in the picture`); // prettier-ignore
          });
        }
        if ('marks' in drawn) {
          const marks = drawn.marks!;
          say(what.kind === 'video' || what.kind === 'image', `${item.id} is no picture, and is drawn on`);
          say(marks.length > 0 && marks.length <= 12, `${item.id} has no marks and says so, or too many`);
          say(new Set(marks.map(({ id }) => id)).size === marks.length, `${item.id} has a mark twice`);
          marks.forEach(({ id, at, lasts, kind, from, to, colour, wide, ...rest }, i) => {
            say(Number(id.slice(1)) <= project.made && !Object.keys(rest).length, `${id} was never given out, or says more than it is`); // prettier-ignore
            say(Number.isInteger(at) && Number.isInteger(lasts) && lasts >= 1, `${id} is not on whole frames`);
            say(!i || at >= marks[i - 1]!.at, `${id} comes before the one before it`);
            say(
              [...from, ...to].every((one) => one >= 0 && one <= 1),
              `${id} goes out of the picture`,
            );
            const [across, down] = [Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])];
            say(kind === 'circle' || kind === 'box' ? across >= 0.02 - 1e-9 && down >= 0.02 - 1e-9 : ['arrow', 'underline'].includes(kind) && Math.hypot(across, down) >= 0.02 - 1e-9, `${id} is nothing to see`); // prettier-ignore
            say([undefined, 'paper', 'ink', 'second', 'subject'].includes(colour) && [undefined, 'thin', 'thick'].includes(wide), `${id} has no such look`); // prettier-ignore
          });
        }
      }
      if ('panes' in item) {
        say(['video', 'image', 'empty'].includes(what.kind), `${item.id} can be in no layout, and is in one`);
        say(Object.keys(item.panes!).sort().join() === Object.keys(SIZES).sort().join(), `${item.id} is not laid out in every shape`); // prettier-ignore
        for (const { x, y, wide, high, ...rest } of Object.values(item.panes!))
          say(x >= 0 && y >= 0 && wide >= 0.05 - 1e-5 && high >= 0.05 - 1e-5 && x + wide <= 1 + 1e-5 && y + high <= 1 + 1e-5 && !Object.keys(rest).length, `${item.id} is laid out of the frame, or in next to none of it`); // prettier-ignore
      }
      if ('mount' in item) {
        const { kind, says, ...rest } = item.mount!;
        say(['plain', 'browser', 'phone'].includes(kind) && !Object.keys(rest).length, `${item.id} has a frame round it that is none`); // prettier-ignore
        say('panes' in item, `${item.id} has a frame round it and is in no part of the picture`);
        say(says === undefined || (says.length > 0 && says.length <= 80 && says === says.trim() && !/[\n\r]/.test(says)), `${item.id} has an address that is none`); // prettier-ignore
      }
      varies(item.opacity, 'opacity');
      varies(item.volume, 'volume');
      if ('fades' in item) {
        const { in: comes, out: goes, gone = 0, left = 0, ...rest } = item.fades!;
        const each = [comes, goes, gone, left];
        say(
          each.every((one) => Number.isInteger(one) && one >= 0 && one <= 300),
          `${item.id} has a fade that is none`,
        );
        say(comes + goes > 0 && 'speed' in what && !Object.keys(rest).length, `${item.id} says that it does not fade`);
        say(comes ? gone < comes : !gone, `${item.id} comes in by a fade that is over`);
        say(goes ? left < goes : !left, `${item.id} goes by a fade that is over`);
      }
      for (const { settings, strength } of item.effects) {
        varies(strength, 'strength');
        // Whatever a shader has for limits, these are numbers.
        for (const one of Object.values(settings)) varies(one, 'setting');
      }
    });
    say(on.every((many) => many <= 2), 'three are there at once'); // prettier-ignore
  }
  return wrong;
}

/** An item as it is seen in the shape of the project: by the file whose form is the fewest times as wide or as narrow as its place, the first of those that are. */
export function filmed({ media, frame }: Project, item: Item): Item {
  const { what, recordings, panes, mount } = item;
  if (!('media' in what) || !recordings) return item;
  const pane = panes?.[frame];
  const own = mount && pane && Math.abs(2 * pane.x + pane.wide - 1) < 1e-6 && Math.abs(2 * pane.y + pane.high - 1) < 1e-6 && Math.abs(Math.max(pane.wide, pane.high) - 0.84) < 1e-6; // prettier-ignore
  const { wide, high } = pane && !own ? pane : { wide: 1, high: 1 };
  const room = (SIZES[frame][0] * wide) / (SIZES[frame][1] * high);
  const all = [{ media: what.media, zooms: item.zooms, marks: item.marks, by: 0 }, ...recordings].map((one) => {
    const { width, height } = media.find(({ id }) => id === one.media)!;
    return { one, times: Math.max(width / height / room, (room * height) / width) };
  });
  const { one } = all.reduce((best, its) => (its.times < best.times - 1e-9 ? its : best));
  const rest = Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'zooms' && key !== 'marks')) as unknown as Item; // prettier-ignore
  const from = 'speed' in what ? { from: what.from + (one.by ?? 0) } : {};
  return { ...rest, what: { ...what, media: one.media, ...from }, ...(one.zooms ? { zooms: one.zooms } : {}), ...(one.marks ? { marks: one.marks } : {}) }; // prettier-ignore
}

/** Where an item is at a frame of the video in a frame of this shape, and how it lies there. */
export function lies({ at, place, fit, shapes }: Item, frame: number, shape: Project['frame']) {
  const own = shapes?.[shape];
  const [its, how] = own ? [own.place, own.fit] : [place, fit];
  return { ...Object.fromEntries(Object.entries(its).map(([key, one]) => [key, valueAt(one as Varying, frame - at)])), fit: how ?? 'whole' }; // prettier-ignore
}

/**
 * What is wrong with where a picture is that is gone in to, by the corners of the box alone. Once it is there the box is whole
 * in the frame, or the part of it that it has still covers that, and as large as goes or six times as large as it was. Far from any it is where it lies, which `false` says.
 */
export function missed(
  project: Project,
  { at, what, zooms = [], ...item }: Item,
  frame: number,
  place: Record<'x' | 'y' | 'size' | 'turn', number>,
  /** What is left for it in what is round it. */
  left?: { readonly wide: number; readonly high: number },
): string | false | undefined {
  const into = frame - at;
  const near = zooms.filter((one) => into > one.at - 30 && into < one.at + one.lasts + 30);
  if (!near.length) return false;
  const on = zooms.find((one) => into >= one.at + Math.min(21, one.lasts / 3) + 1 && into <= one.at + one.lasts - Math.min(21, one.lasts / 3) - 1); // prettier-ignore
  if (!on || !('media' in what)) return undefined;
  const { width, height } = project.media.find(({ id }) => id === what.media)!;
  const pane = (item.mount ? left : item.panes?.[project.frame]) ?? { wide: 1, high: 1 };
  const [wide, high] = [SIZES[project.frame][0] * pane.wide, SIZES[project.frame][1] * pane.high];
  const rest = lies({ at, what, ...item }, frame, project.frame);
  const [across, down] = [wide / width, high / height];
  const covers = rest.fit === 'cover' || (rest.fit === 'fill' && (what.kind === 'image' || Math.min(across, down) / Math.max(across, down) >= 0.9 - 1e-9)); // prettier-ignore
  const scale = (covers ? Math.max(across, down) : Math.min(across, down)) * place.size;
  const by = (place.turn * Math.PI) / 180;
  const [x, y, w, h] = on.box;
  const all = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([u, v]) => {
    const [a, b] = [(u! - 0.5) * width * scale, (v! - 0.5) * height * scale];
    return [place.x * wide + a * Math.cos(by) - b * Math.sin(by), place.y * high + a * Math.sin(by) + b * Math.cos(by)];
  }); // prettier-ignore
  const spans = [wide, high].map((most, i) => {
    const [from, to] = [Math.min(...all.map((one) => one[i]!)), Math.max(...all.map((one) => one[i]!))];
    return { out: from < -0.01 || to > most + 0.01, full: to - from > most - 0.01 };
  });
  const larger = place.size / (rest as unknown as { size: number }).size;
  if (spans.some(({ out }) => out)) {
    // A part of the frame that the picture covered stays covered, and then it is no smaller than it was, nor larger.
    const inside = [[0, 0], [wide, 0], [0, high], [wide, high]].every(([u, v]) => {
      const [a, b] = [u! - place.x * wide, v! - place.y * high];
      const [own, up] = [a * Math.cos(by) + b * Math.sin(by), b * Math.cos(by) - a * Math.sin(by)];
      return Math.abs(own) <= (width * scale) / 2 + 0.01 && Math.abs(up) <= (height * scale) / 2 + 0.01;
    }); // prettier-ignore
    const stays = (pane.wide < 1 || pane.high < 1) && Math.abs(larger - 1) < 1e-6 && inside;
    return stays ? undefined : 'what is gone in to is cut off';
  }
  return spans.some(({ full }) => full) || Math.abs(larger - 6) < 1e-6
    ? undefined
    : 'what is gone in to could be larger';
}

/** Which part of its file an item shows at a frame of the video, in hundredths of a frame, or which image or title it is. */
export function sourceAt({ at, what }: Item, frame: number): string {
  if (what.kind === 'title') return `title ${what.text}`;
  if (what.kind === 'image') return `image ${what.media}`;
  if (what.kind === 'empty') return 'empty';
  let place = what.from + what.speed / 2;
  for (let i = at; i < frame; i++) place += what.speed;
  return `${what.kind} ${what.media} at ${place}`;
}
/** What every layer has at a frame, from the back to the front, with no word of which item it is. */
export const onAt = (project: Project, frame: number): string[] =>
  project.layers.map(({ items }) =>
    items
      .filter(({ at, lasts }) => at <= frame && frame < at + lasts)
      .map((item) => sourceAt(item, frame))
      .join(' becomes '),
  );
/** Which files are heard at the start of a frame, from where in each, and how loud, with no word of which item it is. */
export function heardAt(project: Project, frame: number): string[] {
  const rises = (part: number) => Math.sin((Math.PI / 2) * Math.min(1, part));
  const all = project.layers.flatMap(({ items }) =>
    items.map((item, i) => [items[i - 1], item, items[i + 1]] as const),
  );
  return all.flatMap(([before, { at, lasts, what, volume, fades }, after]) => {
    if (!('speed' in what) || at > frame || at + lasts <= frame) return [];
    const its = project.media.find(({ id }) => id === what.media);
    const { in: comes = 0, out: goes = 0, gone = 0, left = 0 } = fades ?? {};
    const [on, off] = [frame - at, at + lasts - frame];
    let loud = typeof volume === 'number' ? volume : valueAt(volume, on);
    // Of its own fade and that into the shot beside it the one that takes longer is heard.
    const over = before ? Math.max(0, before.at + before.lasts - at) : 0;
    const next = after ? Math.max(0, at + lasts - after.at) : 0;
    if (comes - gone > over) loud *= rises((on + gone) / comes);
    else if (over > 0) loud *= rises(on / over);
    if (goes - left > next) loud *= rises((off + left) / goes);
    else if (next > 0) loud *= rises(off / next);
    return its?.heard && loud > 1e-9 ? [`${what.media} at ${what.from + on * what.speed} by ${loud.toFixed(9)}`] : [];
  }).sort(); // prettier-ignore
}
/** The captions that could be on show at a frame: what is said then in each file that is heard, or that has no sound to hear. */
export function saidAt(project: Project, frame: number): string[] {
  return project.layers.flatMap(({ items }) =>
    items.flatMap(({ at, lasts, what, volume }) => {
      const file = 'speed' in what ? project.media.find(({ id }) => id === what.media) : undefined;
      if (!file || !('speed' in what) || at > frame || at + lasts <= frame) return [];
      if (file.heard && !(valueAt(volume, frame - at) > 0)) return [];
      const place = what.from + (frame - at) * what.speed + what.speed / 2;
      return (file.captions ?? []).filter((one) => one.from <= place && one.to > place && one.says.trim()).map((one) => one.says); // prettier-ignore
    }),
  );
}
/** It frozen through and through, so that whatever changes it throws. */
export function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(frozen);
  }
  return value;
}

/** Whether a voice is heard over nothing at a frame, for long enough to have a background, or a place beside it is still empty, by going from frame to frame. */
export function backedAt(project: Project, frame: number): boolean {
  const voices = project.layers.flatMap(({ items }) => items.filter(({ what, shot, volume }) => what.kind === 'sound' && !!shot && volume !== 0 && !!project.media.find(({ id }) => id === what.media)?.voice)); // prettier-ignore
  const all = project.layers.flatMap(({ kind, items }) => items.map((item) => ({ kind, item })));
  const looks = project.pack?.cards;
  const over = ({ what }: Item) => what.kind === 'title' && (Object.hasOwn(looks ?? {}, what.style) && looks![what.style]!.look ? !looks![what.style]!.look!.ground : ['strip', 'ticker', 'captions'].includes(what.style)); // prettier-ignore
  const full = all.filter(({ kind, item }) => kind === 'picture' && item.what.kind !== 'empty' && !over(item)).map(({ item }) => item); // prettier-ignore
  /** Whether it is half gone, or half there, beside one that leaves some of the frame bare. */
  const passes = (one: Item, at: number) => !one.panes && project.layers.some(({ items }) => items.includes(one) && full.some((other) => other !== one && other.panes && items.includes(other) && other.at <= at && at < other.at + other.lasts)); // prettier-ignore
  const on = (at: number) => full.filter((item) => item.at <= at && at < item.at + item.lasts && !passes(item, at));
  const seen = on(frame);
  if (seen.some(({ panes }) => !panes)) return false;
  if (seen.length) {
    const panes = seen.map((one) => one.panes![project.frame]);
    const close = (from: number, long: number) => [from, from + long].flatMap((side) => [side - 1e-4, side + 1e-4]);
    const points = (sides: readonly number[]) => [1e-4, 1 - 1e-4, ...sides].filter((one) => one > 0 && one < 1);
    const [across, down] = [points(panes.flatMap(({ x, wide }) => close(x, wide))), points(panes.flatMap(({ y, high }) => close(y, high)))]; // prettier-ignore
    return across.some((u) => down.some((v) => !panes.some(({ x, y, wide, high }, i) => !seen[i]!.mount && x < u && u < x + wide && y < v && v < y + high))); // prettier-ignore
  }
  const ends = Math.max(...all.map(({ item }) => item.at + item.lasts));
  const bare = (at: number) => at >= 0 && at < ends && !on(at).length;
  if (!bare(frame)) return false;
  let [from, to] = [frame, frame];
  while (bare(from - 1)) from--;
  while (bare(to + 1)) to++;
  if (all.some(({ item: { what, at, lasts } }) => what.kind === 'empty' && at <= to && at + lasts > from)) return true;
  return to - from + 1 >= 15 && voices.some(({ at, lasts }) => at <= to && at + lasts > from);
}

/** What is wrong with the script and its captions woven together: all of both are to be there, once each and in order. */
export function unwoven(project: Project, all: readonly Woven[], many: number): string | undefined {
  const { script = [], layers } = project;
  const there = all.flatMap((one) => (one.shot ? one.strands.flatMap(({ captions }) => captions) : one.captions));
  if (there.length !== many || new Set(there).size !== many)
    return 'a caption is twice among the script, or not at all';
  const shots = all.flatMap((one) => (one.shot ? [one] : []));
  if (shots.map(({ shot }) => shot.id).join() !== script.map(({ id }) => id).join()) return 'the script is woven in another order'; // prettier-ignore
  const short = shots.find(({ shot: { says }, strands }) => strands[0]?.from !== 0 || strands.at(-1)!.to !== says.length || strands.some(({ from }, k) => says.slice(strands[k - 1]?.to ?? 0, from).trim())); // prettier-ignore
  if (short) return `words of ${short.shot.id} are in no part of it`;
  const seen = all.flatMap((one) => (one.shot ? one.strands.flatMap(({ sights }) => sights) : one.sights));
  const items = layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : []));
  const its = (one: { readonly at: number; readonly lasts: number }, id?: string) => `${id} ${one.at} ${one.lasts}`;
  if (seen.filter(({ item }) => item).map((one) => its(one, one.item)).sort().join() !== items.map((one) => its(one, one.id)).sort().join()) return 'what is seen is twice beside the script, or not at all, or at another time'; // prettier-ignore
  const behind = seen.filter(({ item }) => !item).sort((a, b) => a.at - b.at);
  if (behind.some(({ at, lasts }, k) => lasts < 1 || at + lasts > (behind[k + 1]?.at ?? Infinity))) return 'a background is twice beside the script'; // prettier-ignore
  const bare = behind.find((one) => !backedAt(project, one.at) || !backedAt(project, one.at + one.lasts - 1));
  return bare && `there is no background at ${bare.at}, and the script says so`;
}
