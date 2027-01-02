/**
 * What an assistant can have done to a project, each by a name, with what it takes and a function to a new project and the
 * words for what came of it. All that is done is done by `edits.ts` and the others, as the buttons do. What is here is why
 * something cannot be, which those only say by giving back what they were given, and which an assistant cannot see.
 *
 * Times come in seconds and are put on the nearest frame. What was asked for and what was had can differ, as a thing dropped on
 * another is laid beside it, so the words are always of what is there after.
 */
import { FOLLOWS, NONE, setFollows, type FollowId } from './following';
import { BYS, canLeave, isThroughout, wayOf, WAYS } from './appearing';
import { given, listed, refuse, Refused, shown, isObject, type Field, type Given, type Takes } from './asking';
import { addCaption, captionOf, captionsIn, clearCaptions, endCaption, removeCaption, setCaption, startCaption, type Captioned } from './captions'; // prettier-ignore
import { ALWAYS, cardOf, cardsIn, LATER } from './cards';
import * as edits from './edits';
import { CUE_IDS, NO_CUE, setCue, setCues } from './cues';
import { gradeBy, GRADE_IDS, GRADES, setEvened, setGrade, setUngraded, takesGrade } from './grading';
import { begun, filesToHear } from './fromscript';
import { addPoint, comingOf, effectAt, FAR, marksOf, movementOf, placedAt, removePoint, setComing, setEase, setMovement } from './motion'; // prettier-ignore
import { COLOURS, packOf, usualIn } from './pack';
import {
  endOf,
  FRAMES,
  LIMITS,
  lengthOf,
  LONGEST,
  LONGEST_CAPTION,
  LONGEST_FADE,
  LONGEST_NAME,
  LONGEST_SAID,
  LONGEST_ADDRESS,
  LONGEST_TEXT,
  LONGEST_TRANSITION,
  MOST_EFFECTS,
  MOST_ITEMS,
  MOST_LAYERS,
  MOST_MARKS,
  MOST_SHOTS,
  MOST_ZOOMS,
  overlapAt,
  PARTS,
  RATE,
  SPEEDS,
  suits,
  SPARED,
  type FrameId,
  type Item,
  type Layer,
  type MountKind,
  type Project,
  type Shot,
} from './project';
import { spare, titledAfter } from './plan';
import { countOf, LONGEST_POST, POST_PLACES, postFor, putPost } from './post';
import { asChapter, asPart } from './script';
import { fitOf, placeIn } from './shapes';
import { fill, film, firstEmpty, inOrder, lineUp, roomFor, setShot } from './shots';
import { ACROSS, apartFrom, DOWN, gather, setCaptionSits, setHeight, setSits, sitsOf } from './sitting';
import { cutAll, cuttable, silencesIn, spokenIn, USUAL_HUSH, withPair } from './silences';
import { captionId, cut, fileOf, framesOf, nameOf, seconds } from './telling';
import { fittedSaid, fitToMusic, REACHES, USUAL_WISH } from './onmusic';
import { unheard } from './onbeat';
import { addSound, canBeHeard, CLOSER, punch, setFades, setUnder, soundApart, USUAL_UNDER } from './tools';
import { valueAt } from './varying';
import { addMark, canMark, endsOf, MARKS, marksSeen, removeMark, setMark, WIDTHS } from './marks';
import { momentAt } from './moments';
import { LAYOUT_NAMES, layOut, membersOf, setSide, sidesOf, whyNot, type LayoutId, type Side } from './panes';
import { boxOf, type Ends } from './spots';
import { setAddress, setMount, whyNoMount } from './mounting';
import { MOUNTS } from './mounts';
import { crop, partIn } from './cropping';
import { addRecording, removeRecording, seenIn, setRecordingBy, shapesOf, whyNoRecording } from './recordings'; // prettier-ignore
import { addZoom, canZoom, removeZoom, setZoom, zoomsOf } from './zoom';

/** A transition or an effect, as far as what can be set of it goes. A shader is one of these. */
export interface Choice {
  readonly name: string;
  readonly settings: readonly {
    readonly keys: readonly string[];
    readonly usual: readonly number[];
    readonly least: number;
    readonly most: number;
    readonly words: string;
  }[];
}
/** What is not known from a project alone. */
export interface Known {
  readonly transitions: ReadonlyMap<string, Choice>;
  readonly effects: ReadonlyMap<string, Choice>;
  /** How loud a file is at each of its frames, once it was listened to. */
  readonly loud: (media: string) => ArrayLike<number> | undefined;
}
interface Done {
  readonly project: Project;
  readonly said: string;
}
export interface Doing {
  readonly words: string;
  readonly takes: Takes;
  readonly does: (project: Project, input: unknown, known: Known, where?: string) => Done;
}
const doing = <const T extends Takes>(
  words: string,
  takes: T,
  does: (project: Project, its: Given<T>, known: Known) => Done,
): Doing => ({
  words,
  takes,
  does: (project, input, known, where) => does(project, given(takes, input, where), known),
});

// What is asked about.

const everything = ({ layers }: Project) => layers.flatMap(({ items }) => items);
/** What an id is of, where it is not of what was asked for. */
function kindOf(project: Project, id: string): string {
  if (project.media.some((one) => one.id === id)) return `${id} is a file. `;
  if (project.layers.some((one) => one.id === id)) return `${id} is a layer. `;
  if (project.script?.some((one) => one.id === id)) return `${id} is a shot of the script. `;
  return edits.findItem(project, id) ? `${id} is on the timeline. ` : '';
}
const wrong = (project: Project, id: string, what: string, all: readonly string[]): never =>
  refuse(`There is no ${what} ${shown(id)}. ${kindOf(project, id)}There is: ${listed(all)}.`);

function itemIn(project: Project, id: string) {
  const all = everything(project).map((one) => one.id);
  return edits.findItem(project, id) ?? wrong(project, id, 'item on the timeline by the id', all);
}
function pictureIn(project: Project, id: string, why: string) {
  const found = itemIn(project, id);
  return found.layer.kind === 'picture' ? found : refuse(`${id} is a sound, and ${why}.`);
}
function layerIn(project: Project, id: string): Layer {
  const { layers } = project;
  return layers.find((one) => one.id === id) ?? wrong(project, id, 'layer by the id', layers.map((one) => `${one.id} (${one.kind})`)); // prettier-ignore
}
function fileIn(project: Project, id: string) {
  const { media } = project;
  return media.find((one) => one.id === id) ?? wrong(project, id, 'file by the id', media.map((one) => `${one.id} (${cut(one.name, 30)})`)); // prettier-ignore
}
function shotIn(project: Project, id: string): Shot {
  const { script = [] } = project;
  return (
    script.find((one) => one.id === id) ??
    wrong(
      project,
      id,
      'shot by the id',
      script.map((one) => one.id),
    )
  );
}
function captionIn(project: Project, id: string): Captioned {
  const all = captionsIn(project);
  const one = all.find((one) => captionId(project, one) === id);
  return one ?? wrong(project, id, 'caption by the id', all.map((one) => captionId(project, one))); // prettier-ignore
}
function pictureFile(project: Project, id: string): string {
  const file = fileIn(project, id);
  return file.kind === 'image' ? id : refuse(`${id} is a ${file.kind}, and the picture on a card is an image.`);
}

// What is said.

const named = (project: Project, item: Item) => `${item.id}, “${nameOf(project, item)}”,`;
const spanOf = (item: Item) => `from ${seconds(item.at)} to ${seconds(endOf(item))} s`;
const its = (project: Project, id: string) => edits.findItem(project, id)!.item;
/** Why a layer takes no more, which is one of two things: how much it holds, or how long a video can be. */
const noRoom = ({ items }: Layer): never =>
  refuse(items.length >= MOST_ITEMS ? `A layer holds ${MOST_ITEMS} at most.` : `There is no room for it: a video can be ${seconds(LONGEST)} s at most, and what comes after on the layer has to go on fitting.`); // prettier-ignore
/** It is told from what could not be done, as nobody has to do anything about it. */
const already = (project: Project, said: string): Done => ({ project, said: `${said} already, so nothing was changed.` }); // prettier-ignore

/** The settings of a transition or an effect, each known and within its limits. */
function settingsFor(choice: Choice, id: string, settings: Readonly<Record<string, number>>) {
  const all = choice.settings.flatMap(({ keys, least, most }) => keys.map((key) => ({ key, least, most })));
  for (const [key, value] of Object.entries(settings)) {
    const one = all.find((one) => one.key === key);
    if (!one) refuse(`${id} has no setting ${shown(key)}. It has: ${listed(all.map(({ key, least, most }) => `${key} (${least} to ${most})`))}.`); // prettier-ignore
    else if (value < one.least || value > one.most) refuse(`${key} of ${id} goes from ${one.least} to ${one.most}, and not to ${value}.`); // prettier-ignore
  }
  return settings;
}
/** Which of them is meant, whatever its capitals: `fade` can only be `Fade`. */
function idOf(all: ReadonlyMap<string, Choice>, id: string, what: string): string {
  const same = (one: string) => one.toLowerCase() === id.toLowerCase();
  return all.has(id) ? id : ([...all.keys()].find(same) ?? refuse(`There is no ${what} ${shown(id)}. There is: ${listed([...all.keys()], 200)}.`)); // prettier-ignore
}

const ID = { is: 'text', words: 'The id of an item on the timeline', needed: true } as const;
const at = (words: string) => ({ is: 'seconds', words }) as const;
const limits = (key: keyof typeof LIMITS, words: string) => ({ is: 'number', least: LIMITS[key][0], most: LIMITS[key][1], words }) as const; // prettier-ignore
const PLACE = {
  x: limits('x', 'Where its middle is, from 0 at the left edge of the frame to 1 at the right'),
  y: limits('y', 'The same from the top, 0, to the bottom, 1'),
  size: limits('size', '1 is as large as goes in the frame whole, or as covers it, by fit'),
  turn: limits('turn', 'In degrees, clockwise'),
} as const;
const SETTINGS = { is: 'numbers', words: 'Its settings by their names, as choices has them' } as const;
const CARD_SAYS = {
  text: { is: 'text', most: LONGEST_TEXT, words: 'What it says. A new line is a line of its own' },
  words: { is: 'words', words: 'What else it says, by the names that choices has for the card' },
  picture: { is: 'text', words: 'The id of an image to have on it' },
} as const;

/** What a card says, checked for being words it has a place for. */
function sayOn(project: Project, id: string, to: Given<typeof CARD_SAYS> & { readonly style?: string }): Project {
  const { what } = its(project, id);
  if (what.kind !== 'title') return refuse(`${id} is no card, and says nothing.`);
  const card = cardOf({ style: to.style ?? what.style }, project.pack);
  const names = [...Object.keys(card.asks), ...card.lines.map(({ name }) => name).filter((name) => name !== 'text')];
  const odd = Object.keys(to.words ?? {}).filter((name) => !names.includes(name));
  if (odd.length) refuse(`${card.name} has no place for ${listed(odd.map(shown), 5)}. It has: ${listed(['text', ...new Set(names)])}.`); // prettier-ignore
  for (const [name, words] of Object.entries(to.words ?? {}))
    if (words.length > LONGEST_TEXT) refuse(`${name} has ${words.length} letters, and there is room for ${LONGEST_TEXT}.`); // prettier-ignore
  if (to.picture) pictureFile(project, to.picture);
  return edits.setTitle(project, id, to);
}
function cardIn(project: Project, style: string): string {
  const all = cardsIn(project);
  return all.includes(style) ? style : refuse(`There is no card ${shown(style)}. There is: ${listed(all)}.`);
}

/** The first frame of the video in which there is still something of an item, for a moment that has to be in it. */
function momentIn(item: Item, asked: number | undefined): number {
  const line = asked === undefined ? item.at : framesOf(asked);
  if (line >= item.at && line < endOf(item)) return line;
  return refuse(`${item.id} is there ${spanOf(item)}, and ${asked} s is not in that.`);
}

const spokenOver = (project: Project, { items, i, item }: ReturnType<typeof itemIn>): string => {
  const over = overlapAt(items, i);
  const lost = i > 0 && over > roomFor(project, items[i - 1]!, item);
  return lost ? ' What is heard in either is heard over the other meanwhile.' : '';
};

const FOLLOW_IDS = Object.keys(FOLLOWS) as FollowId[];

export const DOINGS = {
  add: doing(
    'Puts a file on the timeline. A picture goes on the first picture layer, after what is there, and music under all of it, unless a layer or a time is said',
    {
      file: { is: 'text', words: 'The id of a file', needed: true },
      layer: { is: 'text', words: 'The id of a layer' },
      at: at('When it begins'),
    },
    (project, { file: id, layer, at }) => {
      const file = fileIn(project, id);
      if (file.kind === 'font') return refuse(`${id} is a font, and goes on no layer.`);
      const kind = file.kind === 'sound' ? 'sound' : 'picture';
      const to = layer === undefined ? project.layers.find((one) => one.kind === kind) : layerIn(project, layer);
      if (!to) return refuse(`There is no ${kind} layer. Put one in first, by add_layer.`);
      if (to.kind === 'sound' && !file.heard)
        return refuse(`There is no sound in ${id}, and ${to.id} is a sound layer.`);
      if (to.kind === 'picture' && kind === 'sound')
        return refuse(`${id} is a sound, and ${to.id} is a picture layer.`);
      const next = kind === 'sound' && layer === undefined && at === undefined ? addSound(project, id) : edits.add(project, to.id, { media: id }, at === undefined ? undefined : framesOf(at)); // prettier-ignore
      if (next === project) return noRoom(to);
      const fresh = everything(next).find((one) => !everything(project).some((other) => other.id === one.id))!;
      return { project: next, said: `${named(next, fresh)} is on ${edits.findItem(next, fresh.id)!.layer.id} ${spanOf(fresh)}.` }; // prettier-ignore
    },
  ),
  card: doing(
    'Puts a card in: a title before all there is, credits after it, any other at a time, on a layer in front',
    {
      card: { is: 'text', words: 'Which card, as choices has them', needed: true },
      at: at('When it begins. Title and credits have a place of their own, and take none'),
      ...CARD_SAYS,
    },
    (project, { card, at, ...says }) => {
      cardIn(project, card);
      const placed = card === 'title' || card === 'credits' || card === LATER[0];
      if (placed && at !== undefined) refuse(`${card} goes to the ${card === 'title' ? 'start' : 'end'} of the video by itself. Leave the time out, and move it after if it is to be elsewhere.`); // prettier-ignore
      if (!placed && at === undefined) refuse(`Say when ${card} begins, by at.`);
      const layers = project.layers.filter(({ kind }) => kind === 'picture');
      const has = new Set(everything(project).map(({ id }) => id));
      const added = edits.addCard(project, card, framesOf(at ?? 0));
      const fresh = everything(added).find(({ id }) => !has.has(id));
      if (!fresh) return layers.length ? noRoom(layers.at(-1)!) : refuse('There is no picture layer. Put one in first, by add_layer.'); // prettier-ignore
      const next = sayOn(added, fresh.id, says);
      return { project: next, said: `${named(next, its(next, fresh.id))} is there ${spanOf(its(next, fresh.id))}.` };
    },
  ),
  words: doing(
    'Changes what a card says, or which card it is',
    { id: ID, card: { is: 'text', words: 'Which card it is to be, as choices has them' }, ...CARD_SAYS },
    (project, { id, card, ...says }) => {
      itemIn(project, id);
      if (card !== undefined) cardIn(project, card);
      const next = sayOn(project, id, { ...says, ...(card === undefined ? {} : { style: card }) });
      const same = JSON.stringify(its(next, id)) === JSON.stringify(its(project, id));
      return same ? already(project, `${id} says so`) : { project: next, said: `${id} says “${nameOf(next, its(next, id))}” now.` }; // prettier-ignore
    },
  ),
  on_every_card: doing(
    'What all cards of the video say alike',
    Object.fromEntries(Object.entries(ALWAYS).map(([name, words]) => [name, { is: 'text', most: LONGEST_TEXT, words }])) as Record<string, Extract<Field, { is: 'text' }>>, // prettier-ignore
    (project, always) => {
      const said = Object.fromEntries(Object.entries(always).flatMap(([name, text]) => (text === undefined ? [] : [[name, text]]))); // prettier-ignore
      if (!Object.keys(said).length) refuse(`Say which: ${listed(Object.keys(ALWAYS))}.`);
      const same = Object.entries(said).every(([name, text]) => (packOf(project).always[name] ?? '') === text);
      if (same) return already(project, 'They say so');
      return { project: edits.setPack(project, { always: said }), said: `Every card with a place for it has ${listed(Object.keys(said))} so now.` }; // prettier-ignore
    },
  ),
  remove: doing(
    'Takes items off the timeline. Their files stay in the project',
    {
      ids: { is: 'texts', words: 'The ids of items', needed: true },
      close: { is: 'flag', words: 'Whether what comes after on the layer closes the gap' },
    },
    (project, { ids, close }) => {
      if (!ids.length) refuse('Say which, by ids.');
      for (const id of ids) itemIn(project, id);
      const next = edits.remove(project, ids, close);
      return { project: next, said: `${listed([...new Set(ids)])} ${ids.length > 1 ? 'are' : 'is'} off the timeline.` };
    },
  ),
  move: doing(
    'Has an item begin at another time, on its own layer or another. A little over its neighbour the one becomes the other, and far over they lie side by side',
    {
      id: ID,
      at: { ...at('When it is to begin'), needed: true },
      layer: { is: 'text', words: 'The id of a layer' },
    },
    (project, { id, at, layer }) => {
      const { item, layer: from } = itemIn(project, id);
      const to = layer === undefined ? from : layerIn(project, layer);
      if (!suits(item.what, to.kind)) refuse(`${id} is a ${item.what.kind}, and ${to.id} is a ${to.kind} layer.`);
      const frame = framesOf(at);
      if (to === from && item.at === frame) return already(project, `${id} begins there`);
      const next = edits.move(project, id, frame, to.id);
      if (next === project) return noRoom(to);
      const now = its(next, id);
      if (to === from && now.at === item.at) refuse(`${id} cannot begin nearer to ${seconds(frame)} s than it does: what is beside it is in the way.`); // prettier-ignore
      const beside = now.at === frame ? '' : `, as near to ${seconds(frame)} s as it could be`;
      return { project: next, said: `${named(next, now)} is on ${to.id} ${spanOf(now)}${beside}.` };
    },
  ),
  trim: doing(
    'Has an item begin or end at another time of the video, and show what it did at each moment that is left. All else stays where it is',
    { id: ID, from: at('When it is to begin'), to: at('When it is to end') },
    (project, { id, from, to }) => {
      const { item } = itemIn(project, id);
      if (from === undefined && to === undefined) refuse('Say where it is to begin, by from, or to end, by to.');
      if (from !== undefined && to !== undefined && framesOf(from) >= framesOf(to)) refuse('It has to begin before it ends.'); // prettier-ignore
      const [start, end] = [from === undefined ? item.at : framesOf(from), to === undefined ? endOf(item) : framesOf(to)]; // prettier-ignore
      if (start === item.at && end === endOf(item)) return already(project, `${id} is there ${spanOf(item)}`);
      const cut = start === item.at ? project : edits.trimStart(project, id, start);
      const next = end === endOf(item) ? cut : edits.trimEnd(cut, id, end);
      if (next === project) refuse(`${id} cannot go past ${spanOf(item)} there: its file has no more, or what is beside it is in the way.`); // prettier-ignore
      const now = its(next, id);
      const short = now.at === start && endOf(now) === end ? '' : ', which is as far as its file, or what is beside it, lets it'; // prettier-ignore
      return { project: next, said: `${id} is there ${spanOf(now)}${short}.` };
    },
  ),
  length: doing(
    'Has an item last for so long, and all after it on its layer come sooner or later by as much',
    { id: ID, seconds: { ...at('For how long'), needed: true } },
    (project, { id, seconds: lasts }) => {
      const { item, items, i } = itemIn(project, id);
      const to = framesOf(lasts);
      if (to === item.lasts) return already(project, `${id} lasts ${seconds(to)} s`);
      const next = edits.setLength(project, id, to);
      const least = Math.max(1, overlapAt(items, i) + overlapAt(items, i + 1));
      if (next === project) refuse(to < item.lasts ? `${id} cannot be shorter than ${seconds(least)} s, as what is beside it becomes it, and it becomes that.` : `${id} cannot be longer: its file has no more, or the video would be over ${seconds(LONGEST)} s.`); // prettier-ignore
      const now = its(next, id);
      return { project: next, said: `${id} lasts ${seconds(now.lasts)} s, ${spanOf(now)}${now.lasts === to ? '' : `, which is as near to ${seconds(to)} s as it could be`}.` }; // prettier-ignore
    },
  ),
  speed: doing(
    'Has a video or a sound go faster or slower, and show the same part of its file',
    {
      id: ID,
      speed: { is: 'number', least: SPEEDS.least / 100, most: SPEEDS.most / 100, words: '1 is as it was filmed, 2 is twice as fast', needed: true }, // prettier-ignore
    },
    (project, { id, speed }) => {
      const { item, layer } = itemIn(project, id);
      if (!('speed' in item.what)) return refuse(`${id} is ${item.what.kind === 'title' ? 'a card' : item.what.kind === 'empty' ? 'an empty place' : 'an image'}, and has no speed. Its length is set by length.`); // prettier-ignore
      const to = Math.round(speed * 100);
      if (to === item.what.speed) return already(project, `${id} goes at ${to / 100}`);
      const next = edits.setSpeed(project, id, to);
      if (next === project) return to > item.what.speed ? refuse(`${id} would be shorter than it takes to become what is beside it.`) : noRoom(layer); // prettier-ignore
      return { project: next, said: `${id} goes at ${to / 100}, ${spanOf(its(next, id))}.` };
    },
  ),
  split: doing(
    'Cuts an item in two at a time, which nobody sees until one of the two is changed',
    { id: ID, at: { ...at('Where it is cut'), needed: true } },
    (project, { id, at }) => {
      const { item, layer } = itemIn(project, id);
      const frame = framesOf(at);
      if (frame <= item.at || frame >= endOf(item)) refuse(`${id} is there ${spanOf(item)}, and ${at} s is not inside that.`); // prettier-ignore
      const next = edits.split(project, id, frame);
      if (next === project) return layer.items.length >= MOST_ITEMS ? noRoom(layer) : refuse(`${id} is becoming what is beside it at ${at} s, and cannot be cut there.`); // prettier-ignore
      return { project: next, said: `${id} ends at ${seconds(frame)} s, and ${edits.idOf(next)} is the rest of it.` };
    },
  ),
  punch: doing(
    'Has a picture be closer in, or farther out, from a time on, which is a cut that looks meant',
    {
      id: ID,
      at: at('From when. All of it, if it is left out'),
      way: { is: 'choice', of: ['in', 'out'], words: 'in is usual' },
    },
    (project, { id, at, way = 'in' }) => {
      const { item, layer } = pictureIn(project, id, 'has no picture');
      if (item.what.kind === 'title' || item.what.kind === 'empty') refuse(`${id} is ${item.what.kind === 'title' ? 'a card' : 'an empty place'}, and only an image or a video can be gone in to.`); // prettier-ignore
      const frame = momentIn(item, at);
      const next = punch(project, id, frame, way === 'in' ? CLOSER : 1 / CLOSER);
      if (next === project) return layer.items.length >= MOST_ITEMS ? noRoom(layer) : refuse(`${id} cannot be cut at ${seconds(frame)} s, where it is becoming what is beside it, or is as large or as small as can be.`); // prettier-ignore
      const now = frame === item.at ? id : edits.idOf(next);
      return { project: next, said: `${now} is ${way === 'in' ? 'closer in' : 'farther out'}, ${spanOf(its(next, now))}.` }; // prettier-ignore
    },
  ),
  place: doing(
    'Where a picture or a card is in the frame, and how large. Of one that moves by points it is at one time alone',
    {
      id: ID,
      ...PLACE,
      fit: { is: 'choice', of: ['whole', 'fill', 'cover'], words: 'At a size of 1: whole has all of it, cover cuts off what is beyond the frame, and fill has a video cover only a shape near its own, and be whole in any other with its edges carried on round it' }, // prettier-ignore
      only_this_shape: { is: 'flag', words: 'Whether it stays as it is in the other shapes' },
      at: at('For one that moves: when'),
    },
    (project, { id, only_this_shape = false, at, ...changes }) => {
      const { item } = pictureIn(project, id, 'is nowhere in the frame');
      if (!Object.values(changes).some((one) => one !== undefined)) refuse('Say x, y, size, turn or fit.');
      const line = momentIn(item, at);
      const next = placedAt(project, id, changes, only_this_shape, line);
      const now = its(next, id);
      if (JSON.stringify(now) === JSON.stringify(item)) return already(project, `${id} is there`);
      const { place, fit } = placeIn(now, next.frame);
      const [x, y, size, turn] = [place.x, place.y, place.size, place.turn].map((one) => Math.round(valueAt(one, line - now.at) * 1000) / 1000); // prettier-ignore
      return { project: next, said: `${id} is at ${x}, ${y}, ${size} large, turned by ${turn}, ${{ whole: 'whole', fill: 'filling the frame', cover: 'covering the frame' }[fitOf(now.what, fit)]}${only_this_shape ? `, in ${next.frame} alone` : ''}.` }; // prettier-ignore
    },
  ),
  opacity: doing(
    'How solid a picture or a card is, all through it',
    { id: ID, opacity: { ...limits('opacity', '0 is not seen at all, 1 is solid'), needed: true } },
    (project, { id, opacity }) => {
      const { item } = pictureIn(project, id, 'is not seen');
      if (item.opacity === opacity) return already(project, `${id} is so`);
      return { project: edits.change(project, id, { opacity }), said: `${id} is ${opacity} solid.` };
    },
  ),
  volume: doing(
    'How loud something is, all through it',
    { id: ID, volume: { ...limits('volume', '0 is silent, 1 is as it was recorded, 2 is twice that'), needed: true } },
    (project, { id, volume }) => {
      const { item } = itemIn(project, id);
      if (!canBeHeard(project, item)) refuse(`There is no sound in ${id}.`);
      if (item.volume === volume) return already(project, `${id} is so loud`);
      return { project: edits.change(project, id, { volume }), said: `${id} is ${volume} loud.` };
    },
  ),
  fades: doing(
    'For how long a sound comes in from nothing, and goes',
    {
      id: ID,
      in: { is: 'number', least: 0, most: seconds(LONGEST_FADE), words: 'In seconds' },
      out: { is: 'number', least: 0, most: seconds(LONGEST_FADE), words: 'In seconds' },
    },
    (project, { id, in: comes, out }) => {
      const { item } = itemIn(project, id);
      if (!canBeHeard(project, item)) refuse(`There is no sound in ${id}.`);
      if (comes === undefined && out === undefined) refuse('Say in, or out.');
      const to = { ...(comes === undefined ? {} : { in: framesOf(comes) }), ...(out === undefined ? {} : { out: framesOf(out) }) }; // prettier-ignore
      const next = setFades(project, id, to);
      if (next === project) return already(project, `${id} fades so`);
      const { fades = { in: 0, out: 0 } } = its(next, id);
      return { project: next, said: `${id} comes in over ${seconds(fades.in)} s and goes over ${seconds(fades.out)} s.` }; // prettier-ignore
    },
  ),
  sound_apart: doing('Puts the sound of a video on a sound layer, as an item of its own', { id: ID }, (project, { id }) => {
    const { item } = itemIn(project, id);
    if (item.what.kind !== 'video' || !canBeHeard(project, item)) refuse(`${id} is no video with a sound.`);
    if (item.volume === 0) refuse(`${id} is silent, so there is no sound to take off it.`);
    const next = soundApart(project, id);
    if (next === project) refuse('No sound layer has room for it there, and there can be no more of them.');
    return { project: next, said: `The sound of ${id} is ${edits.idOf(next)}, on ${edits.findItem(next, edits.idOf(next))!.layer.id}.` }; // prettier-ignore
  }), // prettier-ignore
  layer_name: doing(
    'Calls a layer by a name of its own on the timeline',
    {
      layer: { is: 'text', words: 'The id of a layer', needed: true },
      name: { is: 'text', words: 'Up to 30 letters. After what is on it, if it is left out' },
    },
    (project, { layer: id, name = '' }) => {
      layerIn(project, id);
      const next = edits.setLayerName(project, id, name);
      const now = edits.layerNamed(name);
      return next === project ? already(project, `${id} is so`) : { project: next, said: now ? `${id} is called ${now}.` : `${id} has no name of its own.` }; // prettier-ignore
    },
  ),
  quieter_under_speech: doing(
    'Has a sound layer go quieter while something is said on the others, as music does',
    {
      layer: { is: 'text', words: 'The id of a sound layer', needed: true },
      on: { is: 'flag', words: 'false has it be as loud as ever' },
      to: { is: 'number', least: 0, most: 1, words: `How much of it is left, ${USUAL_UNDER} if it is left out` },
    },
    (project, { layer: id, on = true, to = USUAL_UNDER }) => {
      const layer = layerIn(project, id);
      if (layer.kind !== 'sound') refuse(`${id} is a picture layer, and only a sound layer can.`);
      const under = on ? to : undefined;
      if (layer.under === under) return already(project, `${id} is so`);
      return { project: setUnder(project, id, under), said: on ? `${to} of ${id} is left while something is said on the others.` : `${id} is as loud as ever.` }; // prettier-ignore
    },
  ),
  cut_silences: doing(
    'Cuts out the stretches in which nobody speaks, of all that is spoken in, or of these',
    { ids: { is: 'texts', words: 'The ids of items with sound' } },
    (project, { ids }, { loud }) => {
      for (const id of ids ?? []) if (!canBeHeard(project, itemIn(project, id).item)) refuse(`There is no sound in ${id}.`); // prettier-ignore
      const all = ids ?? spokenIn(project).map(({ id }) => id);
      if (!all.length) refuse('Nobody says anything in the video yet.');
      const spans = new Map(all.map((id) => {
        const { item } = itemIn(project, id);
        const its = loud(fileOf(project, item)!.id);
        if (!its) return refuse(`It is not known yet how loud ${id} is. Ask again in a moment.`);
        return [id, cuttable(project, withPair(project, id), silencesIn(item, its, USUAL_HUSH))] as const;
      })); // prettier-ignore
      const many = [...spans.values()].flat();
      if (!many.length) return { project, said: `There is no silence of half a second or more in ${ids ? listed(ids) : 'what is said'}, so nothing was changed.` }; // prettier-ignore
      const next = cutAll(project, spans);
      if (next === project) refuse(`There is no room for so many pieces. A layer holds ${MOST_ITEMS}.`);
      return { project: next, said: `Cut out ${many.length} silence${many.length > 1 ? 's' : ''}, ${seconds(many.reduce((sum, { from, to }) => sum + to - from, 0))} s in all.` }; // prettier-ignore
    },
  ),
  cuts_to_music: doing(
    'Moves cuts to the nearest change in the music, with the video as long as it was. Best done last, as line_up and film put pictures back by what is said',
    {
      reach: { is: 'number', least: seconds(REACHES.least), most: seconds(REACHES.most), words: `The most that a cut is moved, in seconds, ${seconds(USUAL_WISH.reach)} if it is left out` }, // prettier-ignore
      heard: {
        is: 'flag',
        words: 'true moves cuts beside clips with sound of their own too, which can cut off what is said',
      },
    },
    (project, { reach = seconds(USUAL_WISH.reach), heard = false }) => {
      if (unheard(project).length) refuse('The music is still being listened to. Ask again in a moment.');
      const fitted = fitToMusic(project, { reach: framesOf(reach), heard });
      const said = fittedSaid(fitted).join(' ');
      if (!fitted.turns || !fitted.cuts) refuse(said);
      return { project: fitted.project, said: fitted.moved ? said : `${said} It is as it was: nothing was changed.` };
    },
  ),
  transition: doing(
    'How the item before becomes this one, and for how long. 0 s is a cut',
    {
      id: { ...ID, words: 'The id of the item that comes, not of the one before it' },
      transition: { is: 'text', words: 'Which, as choices has them' },
      seconds: { is: 'number', least: 0, most: seconds(LONGEST_TRANSITION), words: 'For how long' },
      settings: SETTINGS,
    },
    (project, { id, transition, seconds: lasts, settings }, { transitions }) => {
      const { items, i, item } = pictureIn(project, id, 'comes in by fades');
      const before = items[i - 1];
      if (!before) return refuse(`${id} is the first on its layer, with nothing before it to become it.`);
      if (transition === undefined && lasts === undefined && !settings) refuse('Say transition, seconds or settings.');
      const was = overlapAt(items, i);
      // As long as the pack has it, or a second, where nobody said and there is none yet.
      const wanted = lasts === undefined ? was || edits.joinOf(project, before.what, item.what) || 30 : framesOf(lasts);
      const joined = wanted === was && endOf(before) >= item.at ? project : edits.setJoin(project, id, wanted);
      const found = edits.findItem(joined, id)!;
      const over = overlapAt(found.items, found.i);
      if (!wanted) {
        if (transition !== undefined || settings) refuse('A cut of 0 s has no transition.');
        if (joined === project) return already(project, `${id} comes by a cut`);
        return { project: joined, said: `${id} comes by a cut, at ${seconds(found.item.at)} s.` };
      }
      if (!over) return refuse(`${id} and what is before it have no room to become one another: they are too short, or are spent in other transitions.`); // prettier-ignore
      const look = found.item.transition ?? usualIn(project);
      const asked = transition !== undefined || settings !== undefined;
      const to = asked ? idOf(transitions, transition ?? look.id, 'transition') : look.id;
      if (asked) settingsFor(transitions.get(to)!, to, settings ?? {});
      const own = packOf(project).transitions?.find((one) => one.id === to)?.settings ?? {};
      const next = edits.setTransition(joined, id, { id: to, settings: { ...(to === look.id ? look.settings : own), ...settings } }); // prettier-ignore
      const now = edits.findItem(next, id)!;
      if (JSON.stringify(next.layers) === JSON.stringify(project.layers)) return already(project, `${id} comes by ${to} over ${seconds(over)} s`); // prettier-ignore
      const short = lasts !== undefined && over !== wanted ? ', which is all there is room for' : '';
      return { project: next, said: `${id} comes by ${to} over ${seconds(over)} s, from ${seconds(now.item.at)} s${short}.${spokenOver(next, now)}` }; // prettier-ignore
    },
  ),
  effect: doing(
    'Puts an effect on a picture or a card, or changes the one of that name it has',
    {
      id: ID,
      effect: { is: 'text', words: 'Which, as choices has them', needed: true },
      strength: limits('strength', 'From 0 to 1, which is usual'),
      settings: SETTINGS,
      comes: { is: 'choice', of: ['steady', 'on', 'off', 'both'], words: 'Whether it comes on, goes off, or both, as the item plays' }, // prettier-ignore
    },
    (project, { id, effect: asked, strength, settings = {}, comes }, { effects }) => {
      const { item } = pictureIn(project, id, 'an effect is seen, not heard');
      const effect = idOf(effects, asked, 'effect');
      const choice = effects.get(effect)!;
      settingsFor(choice, effect, settings);
      const i = item.effects.findIndex((one) => one.id === effect);
      if (i < 0 && item.effects.length >= MOST_EFFECTS) refuse(`${id} has ${MOST_EFFECTS} effects, and there can be no more.`); // prettier-ignore
      const nth = i < 0 ? item.effects.length : i;
      const own = packOf(project).effects?.find((one) => one.id === effect)?.settings ?? {};
      const usual = Object.fromEntries(choice.settings.flatMap(({ keys, usual }) => keys.map((key, k) => [key, usual[k]!]))); // prettier-ignore
      const on = i < 0 ? edits.setEffects(project, id, [...item.effects, { id: effect, settings: own, strength: 1 }]) : project; // prettier-ignore
      const set = effectAt(on, id, nth, { settings, ...(strength === undefined ? {} : { strength }) }, usual, item.at, true); // prettier-ignore
      const next = comes === undefined ? set : setComing(set, id, nth, comes, item.at);
      const now = its(next, id);
      if (JSON.stringify(now) === JSON.stringify(item)) return already(project, `${id} has ${effect} so`);
      const { kind, most } = comingOf(now.effects[nth]!);
      return { project: next, said: `${id} has ${effect}, ${Math.round(most * 1000) / 1000} strong${kind === 'steady' ? '' : `, and it goes ${kind === 'both' ? 'on and off' : kind === 'own' ? 'by points' : kind}`}.` }; // prettier-ignore
    },
  ),
  remove_effect: doing(
    'Takes an effect off',
    { id: ID, effect: { is: 'text', words: 'Which it is', needed: true } },
    (project, { id, effect }) => {
      const { effects } = itemIn(project, id).item;
      if (!effects.some((one) => one.id === effect)) refuse(`${id} has no effect ${shown(effect)}. It has: ${listed(effects.map((one) => one.id))}.`); // prettier-ignore
      return { project: edits.setEffects(project, id, effects.filter((one) => one.id !== effect)), said: `${effect} is off ${id}.` }; // prettier-ignore
    },
  ),
  movement: doing(
    'Has a picture or a card move slowly for as long as it is there, or stand still',
    {
      id: ID,
      way: { is: 'choice', of: ['still', 'in', 'out', 'left', 'right', 'up', 'down'], words: 'in and out are closer and farther', needed: true }, // prettier-ignore
      by: { is: 'number', least: FAR.least, most: FAR.most, words: `How far, in parts of the frame, ${FAR.usual} if it is left out` }, // prettier-ignore
    },
    (project, { id, way, by }) => {
      const { item } = pictureIn(project, id, 'has no movement');
      const next = setMovement(project, id, way, item.at, by);
      if (next === project) {
        const was = movementOf(item, project.frame);
        if (was.kind === way && (way === 'still' || by === undefined || Math.abs(was.by - by) < 1e-4)) return already(project, `${id} moves so`); // prettier-ignore
        return refuse(`${id} is too large or too far out to move ${way}. Put it nearer the middle, or smaller, first.`);
      }
      return { project: next, said: way === 'still' ? `${id} stands still.` : `${id} goes ${way} by ${movementOf(its(next, id), next.frame).by || by} all through it.` }; // prettier-ignore
    },
  ),
  point: doing(
    'Has a picture or a card be somewhere at a time, for a movement of your own. It goes from one such point to the next',
    {
      id: ID,
      at: { ...at('When'), needed: true },
      ...PLACE,
      opacity: limits('opacity', '0 is not seen at all, 1 is solid'),
      goes: { is: 'choice', of: ['soft', 'straight', 'hold'], words: 'How it goes on from there: gently, evenly, or not until the next, all at once' }, // prettier-ignore
    },
    (project, { id, at, goes, ...changes }) => {
      const { item } = pictureIn(project, id, 'has no movement');
      const line = momentIn(item, at);
      const { kind } = movementOf(item, project.frame);
      // What is ready-made goes on as it went, by points of its own.
      const own = kind === 'own' || kind === 'still' ? project : setMovement(project, id, 'own', line);
      const put = addPoint(own, id, 'place', line);
      const moved = placedAt(put, id, changes, false, line);
      const next = goes ? setEase(moved, id, 'place', line - item.at, goes) : moved;
      const now = its(next, id);
      const all = marksOf(now, 'place', next.frame);
      if (!all.some((one) => one.at === line - item.at)) refuse(`${id} can have no more points.`);
      if (JSON.stringify(now) === JSON.stringify(item)) return already(project, `${id} is there at ${seconds(line)} s`);
      return { project: next, said: `${id} has ${all.length} point${all.length > 1 ? 's' : ''}, at ${listed(all.map((one) => `${seconds(now.at + one.at)} s`))}.` }; // prettier-ignore
    },
  ),
  remove_point: doing(
    'Takes a point of its movement out',
    { id: ID, at: { ...at('When it is'), needed: true } },
    (project, { id, at }) => {
      const { item } = pictureIn(project, id, 'has no movement');
      const all = marksOf(item, 'place', project.frame);
      const into = framesOf(at) - item.at;
      if (!all.some((one) => one.at === into)) refuse(`${id} has no point at ${at} s. It has: ${listed(all.map((one) => `${seconds(item.at + one.at)} s`))}.`); // prettier-ignore
      return { project: removePoint(project, id, 'place', into), said: `The point of ${id} at ${at} s is out.` };
    },
  ),
  zoom: doing(
    'Goes in to a part of an image or a video for a while, and out again. The box is in parts of the picture itself, from 0 to 1, and is right in every shape',
    {
      id: ID,
      zoom: { is: 'text', words: 'The id of one it has already, to change that' },
      at: at('When it begins, needed for a new one'),
      seconds: { is: 'seconds', words: 'How long it takes with the way there and back, 3 if left out' },
      left: { is: 'number', least: 0, most: 1, words: 'The left edge of the box' }, // prettier-ignore
      top: { is: 'number', least: 0, most: 1, words: 'Its top edge' },
      wide: { is: 'number', least: 0.02, most: 1, words: 'Its width' },
      high: { is: 'number', least: 0.02, most: 1, words: 'Its height' },
    },
    (project, { id, zoom, at, seconds: lasts, left, top, wide, high }) => {
      const { item } = pictureIn(project, id, 'has nothing to go in to');
      if (!canZoom(item)) refuse(`${id} is a card, which there is no going in to.`);
      const zooms = seenIn(project, item).zooms ?? [];
      const was = zoom === undefined ? undefined : (zooms.find((one) => one.id === zoom) ?? wrong(project, zoom, `zoom on ${id} by the id`, zooms.map((one) => one.id))); // prettier-ignore
      const sides = [left ?? was?.box[0], top ?? was?.box[1], wide ?? was?.box[2], high ?? was?.box[3]];
      const box = sides.every((one) => one !== undefined) ? (sides as [number, number, number, number]) : refuse('Say where the box is: left, top, wide and high.'); // prettier-ignore
      if (!was && at === undefined) refuse('Say when it begins, by at.');
      const line = at === undefined ? undefined : momentIn(item, at);
      if (!was && zooms.length >= MOST_ZOOMS) refuse(`${id} can have no more than ${MOST_ZOOMS}.`);
      const there = was ? undefined : momentAt(zooms, line! - item.at);
      if (there) refuse(`${id} has the zoom ${there.id} there already.`);
      const begun = was ? setZoom(project, id, was.id, { box, ...(line === undefined ? {} : { at: line }) }) : addZoom(project, id, line!, box); // prettier-ignore
      if (!was && begun === project) refuse('The box has next to nothing of the picture in it, or there is less than half a second for it there.'); // prettier-ignore
      const its_ = was?.id ?? edits.idOf(begun);
      const now = (from: Project) => seenIn(from, its(from, id)).zooms!.find((one) => one.id === its_)!;
      const next = lasts === undefined ? begun : setZoom(begun, id, its_, { to: item.at + now(begun).at + framesOf(lasts) }); // prettier-ignore
      if (next === project) return already(project, `${its_} is so`);
      const { at: from, lasts: long, box: on } = now(next);
      return { project: next, said: `${id} is gone in to from ${seconds(item.at + from)} to ${seconds(item.at + from + long)} s, by the zoom ${its_}: ${on.join(', ')}.` }; // prettier-ignore
    },
  ),
  layout: doing(
    'Has a clip or a picture share the frame with others for as long as it is there. It is the first, and there is an empty place for each of the others, which fill puts a file in. Those are silent until volume says otherwise',
    {
      id: ID,
      layout: { is: 'choice', of: ['none', ...Object.keys(LAYOUT_NAMES)], words: `${Object.entries(LAYOUT_NAMES).map(([id, name]) => `${id}: ${name}`).join('. ')}. none has the one that is left fill the frame`, needed: true }, // prettier-ignore
    },
    (project, { id, layout }) => {
      itemIn(project, id);
      const to = layout as LayoutId | 'none';
      const why = whyNot(project, id, to);
      if (why) return refuse(why);
      const next = layOut(project, id, to);
      if (next === project) return already(project, `${id} lies so`);
      if (to === 'none') return { project: next, said: `There is one clip in the picture there.` };
      const all = membersOf(next, edits.findItem(next, id) ? id : membersOf(project, id)[0]!.id);
      const empty = all.filter(({ what }) => what.kind === 'empty').map((one) => one.id);
      return { project: next, said: `${listed(all.map((one) => one.id))} are in the picture together, as ${to}.${empty.length ? ` Still empty: ${listed(empty)}.` : ''}` }; // prettier-ignore
    },
  ),
  pane: doing(
    'Where the sides are of the part of the frame that an item of a layout lies in, in the shape on show alone. Another that meets it there goes along',
    {
      id: ID,
      left: { is: 'number', least: 0, most: 1, words: 'From 0 at the left edge of the frame to 1 at the right' },
      right: { is: 'number', least: 0, most: 1, words: 'The same' },
      top: { is: 'number', least: 0, most: 1, words: 'From 0 at the top to 1 at the bottom' },
      bottom: { is: 'number', least: 0, most: 1, words: 'The same' },
    },
    (project, { id, ...sides }) => {
      if (!itemIn(project, id).item.panes) refuse(`${id} is in no layout with parts. Ask for one by layout first.`);
      const given = (['left', 'right', 'top', 'bottom'] as const).filter((side) => sides[side] !== undefined);
      if (!given.length) refuse('Say where a side is to be: left, right, top or bottom.');
      const put = (from: Project, all: typeof given) => all.reduce((so, side) => setSide(so, id, side, sides[side]!), from); // prettier-ignore
      // Each goes no farther than the one across from it, so the other order is for one that is to go past where that was.
      const far = (one: Project) => given.reduce((sum, side) => sum + Math.abs(sidesOf(its(one, id).panes![one.frame])[side] - sides[side]!), 0); // prettier-ignore
      const [next] = [put(project, given), put(project, given.toReversed())].sort((a, b) => far(a) - far(b)) as [Project, Project]; // prettier-ignore
      const now = Object.fromEntries(Object.entries(sidesOf(its(next, id).panes![next.frame])).map(([side, at]) => [side, Math.round(at * 1000) / 1000])) as Record<Side, number>; // prettier-ignore
      const at = `${id} goes from ${now.left} to ${now.right} across and from ${now.top} to ${now.bottom} down in ${next.frame}`; // prettier-ignore
      return next === project ? already(project, at) : { project: next, said: `${at}.` };
    },
  ),
  remove_zoom: doing(
    'Takes a zoom out',
    { id: ID, zoom: { is: 'text', words: 'Which it is', needed: true } },
    (project, { id, zoom }) => {
      const zooms = zoomsOf(seenIn(project, itemIn(project, id).item));
      if (!zooms.some((one) => one.id === zoom)) wrong(project, zoom, `zoom on ${id} by the id`, zooms.map((one) => one.id)); // prettier-ignore
      return { project: removeZoom(project, id, zoom), said: `${zoom} is out of ${id}.` };
    },
  ),
  mark: doing(
    'Draws an arrow, a circle, a box or an underline on an image or a video, as if by hand, to point at something in it. Both ends are in parts of the picture itself, from 0 to 1, and stay on the same thing in every shape and zoom',
    {
      id: ID,
      mark: { is: 'text', words: 'The id of one it has already, to change that' },
      kind: { is: 'choice', of: MARKS, words: 'What it is, needed for a new one' },
      at: at('When it begins, needed for a new one'),
      seconds: {
        is: 'seconds',
        words: 'How long it is there with the half second in which it is drawn, 3 if left out',
      },
      from_left: { is: 'number', least: 0, most: 1, words: 'How far from the left it begins. Of a circle and a box it is one corner of what they go round' }, // prettier-ignore
      from_top: { is: 'number', least: 0, most: 1, words: 'How far from the top' },
      to_left: { is: 'number', least: 0, most: 1, words: 'How far from the left it ends, which is what an arrow points at, or the other corner' }, // prettier-ignore
      to_top: { is: 'number', least: 0, most: 1, words: 'How far from the top' },
      colour: { is: 'choice', of: COLOURS, words: 'Of the pack, accent if left out' },
      line: { is: 'choice', of: Object.keys(WIDTHS) as (keyof typeof WIDTHS)[], words: 'How wide it is' },
    },
    (project, { id, mark, kind, at, seconds: lasts, from_left, from_top, to_left, to_top, colour, line: wide }) => {
      const { item } = pictureIn(project, id, 'has nothing to point at');
      if (!canMark(item))
        refuse(`${id} is ${item.what.kind === 'title' ? 'a card' : 'an empty place'}, which nothing is drawn on.`);
      const marks = seenIn(project, item).marks ?? [];
      const was = mark === undefined ? undefined : (marks.find((one) => one.id === mark) ?? wrong(project, mark, `mark on ${id} by the id`, marks.map((one) => one.id))); // prettier-ignore
      const ends = [from_left ?? was?.from[0], from_top ?? was?.from[1], to_left ?? was?.to[0], to_top ?? was?.to[1]];
      const [a, b, c, e] = ends.every((one) => one !== undefined) ? (ends as [number, number, number, number]) : refuse('Say where it goes: from_left, from_top, to_left and to_top.'); // prettier-ignore
      const as = kind ?? was?.kind ?? refuse('Say what it is, by kind.');
      if (!was && at === undefined) refuse('Say when it begins, by at.');
      if (!was && marks.length >= MOST_MARKS) refuse(`${id} can have no more than ${MOST_MARKS}.`);
      const its_: Ends = [[a, b], [c, e]]; // prettier-ignore
      if (!endsOf(as, its_)) refuse('It is of next to no size. An arrow and an underline are to go somewhere, and a circle and a box to have a width and a height.'); // prettier-ignore
      const line = at === undefined ? undefined : momentIn(item, at);
      const look = { ...(colour ? { colour } : {}), ...(wide ? { wide } : {}) };
      const begun = was
        ? setMark(project, id, was.id, { kind: as, ends: its_, ...look, ...(line === undefined ? {} : { at: line }) })
        : addMark(project, id, line!, { kind: as, from: its_[0], to: its_[1], ...(colour ? { colour } : {}), ...(wide && wide !== 'usual' ? { wide } : {}) }); // prettier-ignore
      if (!was && begun === project) refuse('There is less than half a second for it there.');
      const name = was?.id ?? edits.idOf(begun);
      const now = (from: Project) => seenIn(from, its(from, id)).marks!.find((one) => one.id === name)!;
      const next = lasts === undefined ? begun : setMark(begun, id, name, { to: item.at + now(begun).at + framesOf(lasts) }); // prettier-ignore
      if (next === project) return already(project, `${name} is so`);
      const { at: from, lasts: long, from: first, to: last } = now(next);
      return { project: next, said: `${id} has ${as === 'arrow' || as === 'underline' ? 'an' : 'a'} ${as} from ${seconds(item.at + from)} to ${seconds(item.at + from + long)} s, by the id ${name}: ${first.join(', ')} to ${last.join(', ')}.` }; // prettier-ignore
    },
  ),
  remove_mark: doing(
    'Takes out what was drawn on a clip',
    { id: ID, mark: { is: 'text', words: 'Which it is', needed: true } },
    (project, { id, mark }) => {
      const marks = marksSeen(seenIn(project, itemIn(project, id).item));
      if (!marks.some((one) => one.id === mark)) wrong(project, mark, `mark on ${id} by the id`, marks.map((one) => one.id)); // prettier-ignore
      return { project: removeMark(project, id, mark), said: `${mark} is out of ${id}.` };
    },
  ),
  recording: doing(
    'Gives a picture or a video another recording of the same thing, such as a square one beside a tall one, or puts one in step with the first. Each shape shows the one whose form is nearest. Times, sound and words stay those of the first, and a zoom or a mark is of the one it was made on',
    {
      id: ID,
      file: { is: 'text', words: 'The id of a file of the same kind', needed: true },
      later: { is: 'number', least: -3600, most: 3600, words: 'By how many seconds the same thing comes later in this file than in the first, below 0 if it comes sooner' }, // prettier-ignore
    },
    (project, { id, file, later }) => {
      const { item } = pictureIn(project, id, 'has no picture');
      const has = item.recordings?.some((one) => one.media === file);
      const why = has ? undefined : whyNoRecording(project, id, file);
      if (why) refuse(why);
      const put = has ? project : addRecording(project, id, file);
      const next = later === undefined ? put : setRecordingBy(put, id, file, Math.round(later * RATE * PARTS));
      const now = its(next, id);
      const { by = 0 } = now.recordings!.find((one) => one.media === file)!;
      if (later !== undefined && Math.abs(by - later * RATE * PARTS) > 1) refuse(item.what.kind === 'image' ? 'A picture is at no time.' : `The file is not so long: by ${later} s nothing of it would be seen.`); // prettier-ignore
      if (next === project) return already(project, `${id} has it so`);
      return { project: next, said: `${file} is what is seen of ${id} in ${listed(shapesOf(next.media, now, file))}${by ? `, ${Math.abs(by / PARTS / RATE)} s ${by > 0 ? 'further into' : 'nearer the start of'} its file` : ''}.` }; // prettier-ignore
    },
  ),
  remove_recording: doing(
    'Takes another recording off a picture or a video',
    { id: ID, file: { is: 'text', words: 'Which it is', needed: true } },
    (project, { id, file }) => {
      const all = (itemIn(project, id).item.recordings ?? []).map(({ media }) => media);
      if (!all.includes(file)) wrong(project, file, `other recording of ${id}`, all);
      return { project: removeRecording(project, id, file), said: `${file} is off ${id}.` };
    },
  ),
  show_part: doing(
    'Has the part of a picture or a video that is in a box fill what there is for it, in the shape on show alone. The box is in parts of the picture itself, from 0 to 1, and is whole in the frame, with what is beside it where it has another form',
    {
      id: ID,
      left: { is: 'number', least: 0, most: 1, words: 'The left edge of the box', needed: true },
      top: { is: 'number', least: 0, most: 1, words: 'Its top edge', needed: true },
      wide: { is: 'number', least: 0.02, most: 1, words: 'Its width', needed: true },
      high: { is: 'number', least: 0.02, most: 1, words: 'Its height', needed: true },
    },
    (project, { id, left, top, wide, high }) => {
      const { item } = pictureIn(project, id, 'has no picture');
      if (!canZoom(item)) refuse(`${id} has no picture to show a part of.`);
      if (!boxOf([left, top, wide, high])) refuse('The box has next to nothing of the picture in it.');
      const next = crop(project, id, [left, top, wide, high]);
      if (next === project) return already(project, `${id} lies so in ${project.frame}`);
      const on = partIn(next, id)?.box.map((one) => Math.round(one * 1000) / 1000);
      return { project: next, said: `What is seen of ${id} in ${project.frame} is ${on?.join(', ')}.` };
    },
  ),
  frame_round: doing(
    'Puts a frame round a picture or a video, as round a recording of a screen, on the background of the pack. What is gone in to is so inside it',
    {
      id: ID,
      frame: { is: 'choice', of: ['none', ...(Object.keys(MOUNTS) as MountKind[])], words: 'plain is round corners and a shadow, browser a window with an address, phone a phone, which a tall recording goes in. As it is, if it is left out' }, // prettier-ignore
      address: { is: 'text', most: LONGEST_ADDRESS, words: 'What stands in the address of a browser' },
    },
    (project, { id, frame, address }) => {
      const { item } = pictureIn(project, id, 'has nothing to put a frame round');
      const why = whyNoMount(project, id);
      if (why) refuse(why);
      if (frame === undefined && address === undefined) refuse('Say frame or address.');
      const kind = frame ?? item.mount?.kind ?? 'none';
      if (address !== undefined && kind !== 'browser') refuse('Only a browser has an address.');
      const put = setMount(project, id, kind);
      const next = address === undefined ? put : setAddress(put, id, address);
      if (next === project) return already(project, `${id} is so`);
      const { mount } = its(next, id);
      return { project: next, said: mount ? `${id} has a frame round it: ${mount.kind}${mount.says ? `, ${mount.says}` : ''}.` : `${id} has no frame round it.` }; // prettier-ignore
    },
  ),
  words_come: doing(
    'How the words of a card come on, or those of all captions',
    {
      id: { ...ID, words: 'The id of a card on the timeline, or captions for all of those' },
      way: { is: 'choice', of: ['none', ...Object.keys(WAYS)], words: Object.entries(WAYS).map(([id, { name }]) => `${id}: ${name}`).join('. '), needed: true }, // prettier-ignore
      by: { is: 'choice', of: BYS, words: 'What of them comes one after another' },
      seconds: { is: 'number', least: 0.1, most: 5, words: 'For how long' },
    },
    (project, { id, way, by, seconds: lasts }) => {
      const to = way === 'none' ? 'none' : { id: way, ...(by ? { by } : {}), ...(lasts === undefined ? {} : { lasts: framesOf(lasts) }) }; // prettier-ignore
      if (id === 'captions') {
        if (way !== 'none' && isThroughout(way)) refuse(`${way} goes on for as long as a card is there, and no caption is there long enough.`); // prettier-ignore
        const next = edits.setCaptionsAppear(project, to);
        return next === project ? already(project, 'Captions come so') : { project: next, said: `Captions come by ${way}.` }; // prettier-ignore
      }
      if (itemIn(project, id).item.what.kind !== 'title') refuse(`${id} is no card, and has no words.`);
      const { what } = itemIn(project, id).item;
      const drawn = what.kind === 'title' && edits.isDrawn(project, what);
      if (way !== 'none' && (way === 'build') !== drawn) refuse(drawn ? `${id} is drawn from its text, and can only build up, or none.` : `Only a card that is drawn from its text, such as a bar chart, can build up, and ${id} is none.`); // prettier-ignore
      const next = edits.setAppears(project, id, to);
      return next === project ? already(project, `Its words come so`) : { project: next, said: `The words of ${id} come by ${way}.` }; // prettier-ignore
    },
  ),
  words_leave: doing(
    'How the words of a card leave before it ends',
    {
      id: { ...ID, words: 'The id of a card on the timeline' },
      way: { is: 'choice', of: ['none', ...Object.keys(WAYS).filter(canLeave)], words: Object.entries(WAYS).flatMap(([id]) => (canLeave(id) ? [`${id}: ${wayOf(id)!.goes}`] : [])).join('. '), needed: true }, // prettier-ignore
      by: { is: 'choice', of: BYS, words: 'What of them leaves one after another' },
      seconds: { is: 'number', least: 0.1, most: 5, words: 'For how long' },
    },
    (project, { id, way, by, seconds: lasts }) => {
      const { what } = itemIn(project, id).item;
      if (what.kind !== 'title') return refuse(`${id} is no card, and has no words.`);
      if (way !== 'none' && edits.isDrawn(project, what)) refuse(`${id} is drawn from its text, and has no words that leave by themselves.`); // prettier-ignore
      if (way !== 'none' && isThroughout(what.appears?.id ?? '')) refuse(`The words of ${id} move by ${what.appears!.id} for as long as it is there, and do not leave by themselves.`); // prettier-ignore
      const to = way === 'none' ? 'none' : { id: way, ...(by ? { by } : {}), ...(lasts === undefined ? {} : { lasts: framesOf(lasts) }) }; // prettier-ignore
      const next = edits.setLeaves(project, id, to);
      return next === project ? already(project, 'Its words leave so') : { project: next, said: way === 'none' ? `The words of ${id} stay to its end.` : `The words of ${id} leave by ${way}.` }; // prettier-ignore
    },
  ),
  captions_follow: doing(
    'How all captions go by the words as they are said, as the pack has them unless it is said here',
    { way: { is: 'choice', of: [NONE, ...FOLLOW_IDS], words: FOLLOW_IDS.map((id) => `${id}: ${FOLLOWS[id].name}`).join('. '), needed: true } }, // prettier-ignore
    (project, { way }) => {
      const next = setFollows(project, way);
      return next === project ? already(project, 'Captions go so') : { project: next, said: way === NONE ? 'Captions are there whole.' : `Captions go by what is said: ${FOLLOWS[way].name}.` }; // prettier-ignore
    },
  ),
  captions_place: doing(
    'Where captions are on the picture, all of them or some, as where they lie over what is to be seen. What is left out stays as it is',
    {
      ids: { is: 'texts', words: 'The ids of captions that are to be there by themselves. All of them, if it is left out' }, // prettier-ignore
      across: { is: 'choice', of: ACROSS, words: 'How their lines lie' },
      down: { is: 'choice', of: DOWN, words: 'How far down they are. The bottom of a tall video is above what apps lay over it' }, // prettier-ignore
      height: { is: 'number', least: 0, most: 100, words: 'In place of down, for all captions in the shape on show alone: 0 is as high as they go, and 100 as low' }, // prettier-ignore
      as_all: { is: 'flag', words: 'Has those in ids be where all the others are again, or every one of them' },
    },
    (project, { ids, across, down, height, as_all: back }) => {
      if (back ? across || down || height !== undefined : !across && !down && height === undefined) refuse(back ? 'as_all goes with ids alone.' : 'Say across, down or height, or as_all.'); // prettier-ignore
      if (ids && !ids.length) refuse('Say which, by ids, or leave ids out for all of them.');
      if (height !== undefined && (ids || down)) refuse('A height is of all captions, without ids, and in place of down.'); // prettier-ignore
      const sits = { ...(across ? { across } : {}), ...(down ? { down } : {}) };
      const which = ids?.map((id) => captionIn(project, id));
      const put = (from: Project) =>
        height === undefined ? setSits(from, sits) : setHeight(setSits(from, sits), height);
      const next = which ? which.reduce((all, one) => setCaptionSits(all, one, back ? undefined : sits), project) : back ? gather(project) : put(project); // prettier-ignore
      if (next === project) return already(project, 'They are there');
      const now = sitsOf(next, which && captionOf(next, which[0]!)!.sits);
      const own = which ? 0 : apartFrom(next);
      const there = `${now.height === undefined ? now.down : `height ${now.height}`}, ${now.across}`;
      return { project: next, said: which ? `${listed(ids!)}: ${back ? 'as all the others, ' : ''}${there}.` : `Captions are at the ${there}${own ? `, but for ${own} with a place of their own` : ''}.` }; // prettier-ignore
    },
  ),
  grade: doing(
    'Puts one look over the colours of all pictures and clips, as the pack has it unless it is said here. Cards keep theirs',
    {
      look: { is: 'choice', of: ['none', 'as_pack', ...GRADE_IDS], words: GRADE_IDS.map((id) => `${id}: ${GRADES[id].name}`).join('. '), needed: true }, // prettier-ignore
      strength: limits('strength', 'From 0 to 1, which is usual'),
    },
    (project, { look, strength }) => {
      const packed = project.pack?.grade;
      if (look === 'as_pack' && !packed)
        refuse('The pack that is on says nothing of the colours, or there is none on.');
      const its = look === 'none' ? undefined : look === 'as_pack' ? packed! : gradeBy(look);
      const to = its && { ...its, strength: strength ?? its.strength };
      const next = setGrade(project, to);
      if (next === project) return already(project, 'It looks so');
      return { project: next, said: to ? `All that was filmed is ${look === 'as_pack' ? 'as the pack has it' : look}, ${to.strength} strong.` : 'There is no look over the video.' }; // prettier-ignore
    },
  ),
  even_out: doing(
    'Has the light and the colours of all clips made more alike, or left as they were filmed. Pictures are never changed by it',
    {
      is: { is: 'flag', words: 'Whether they are evened out', needed: true },
      like: { is: 'text', words: 'The id of a clip that they are to look like. Each other, if it is left out' },
    },
    (project, { is, like }) => {
      if (like !== undefined && fileIn(project, like).kind !== 'video') refuse(`${like} is no clip.`);
      if (like !== undefined && !is) refuse('like goes with is alone.');
      const next = setEvened(project, is ? { ...(like === undefined ? {} : { to: like }) } : undefined);
      if (next === project) return already(project, 'They are so');
      return { project: next, said: !is ? 'Clips are as they were filmed.' : `Clips are evened out ${like === undefined ? 'with each other' : `to look like ${like}`}. One that is far too unlike the others is left alone.` }; // prettier-ignore
    },
  ),
  own_colours: doing(
    'Has a clip or a picture keep its own colours, whatever is said of all the video, as one of a screen',
    { id: ID, is: { is: 'flag', words: 'Whether it keeps them', needed: true } },
    (project, { id, is }) => {
      if (!takesGrade(itemIn(project, id).item)) refuse(`${id} is no clip and no picture, and has its own colours anyway.`); // prettier-ignore
      const next = setUngraded(project, id, is);
      return next === project ? already(project, `${id} is so`) : { project: next, said: is ? `${id} keeps its own colours.` : `${id} goes with the rest of the video.` }; // prettier-ignore
    },
  ),
  sounds: doing(
    'Has a sound come with each transition and title, by what the library has for them, or none of them',
    {
      on: { is: 'flag', words: 'Whether they are heard', needed: true },
      volume: limits('volume', 'How loud all of them are, 1 being as usual'),
    },
    (project, { on, volume }) => {
      if (!on && volume !== undefined) refuse('volume goes with on alone.');
      const next = setCues(project, on ? (volume ?? project.cues?.volume ?? 1) : undefined);
      if (next === project) return already(project, 'They are so');
      return { project: next, said: on ? `Transitions and titles are heard, at ${next.cues!.volume}.` : 'Transitions and titles come with no sound.' }; // prettier-ignore
    },
  ),
  sound_as_it_comes: doing(
    'Chooses what is heard as one item comes, where that is not to be as usual. Only heard where sounds are on',
    { id: ID, of: { is: 'choice', of: ['as_usual', NO_CUE, ...CUE_IDS], words: 'Which kind', needed: true } },
    (project, { id, of }) => {
      if (itemIn(project, id).layer.kind !== 'picture') refuse(`${id} is a sound itself.`);
      const next = setCue(project, id, of === 'as_usual' ? undefined : of);
      return next === project ? already(project, `${id} is so`) : { project: next, said: `${id} comes with ${of === 'as_usual' ? 'its usual sound' : of === NO_CUE ? 'no sound' : of}.` }; // prettier-ignore
    },
  ),
  background: doing(
    'Puts a picture behind all there is, filling the frame, on a layer of its own. To be done once the rest is there',
    {
      file: { is: 'text', words: 'The id of a picture. The tool files makes a plain one', needed: true },
      from: at('From when, or from the start'),
      to: at('Up to when, or to the end'),
    },
    (project, { file: id, from = 0, to }) => {
      const file = fileIn(project, id);
      if (file.kind !== 'image') return refuse(`${id} is not a picture, and would not last.`);
      const [length, begins] = [lengthOf(project), framesOf(from)];
      if (!length) refuse('There is nothing on the timeline to be behind.');
      const ends = to === undefined ? length : framesOf(to);
      if (ends <= begins) refuse(`There is nothing between ${seconds(begins)} and ${seconds(ends)} s.`);
      const layered = edits.addLayer(project, 'picture');
      if (layered === project) refuse(`There can be ${MOST_LAYERS.picture} picture layers, and there are.`);
      const layer = edits.idOf(layered);
      const added = edits.add(edits.moveLayer(layered, layer, 0), layer, { media: id }, begins);
      const item = edits.idOf(added);
      const next = edits.change(edits.setLength(added, item, ends - begins), item, { fit: 'cover' });
      const now = its(next, item);
      return { project: next, said: `${item} is behind all of it, on ${layer}, ${spanOf(now)}.` };
    },
  ),
  add_layer: doing(
    'Puts an empty layer in front of the others',
    { kind: { is: 'choice', of: ['picture', 'sound'], words: 'Which kind', needed: true } },
    (project, { kind }) => {
      const next = edits.addLayer(project, kind);
      if (next === project) refuse(`There can be ${MOST_LAYERS[kind]} ${kind} layers, and there are.`);
      return { project: next, said: `${edits.idOf(next)} is a new ${kind} layer, in front.` };
    },
  ),
  remove_layer: doing(
    'Takes a layer away with all that is on it',
    { layer: { is: 'text', words: 'The id of a layer', needed: true } },
    (project, { layer: id }) => {
      const { items } = layerIn(project, id);
      return { project: edits.removeLayer(project, id), said: `${id} is gone${items.length ? `, with ${items.length} on it` : ''}.` }; // prettier-ignore
    },
  ),
  move_layer: doing(
    'Puts a layer in front of others, or behind them',
    {
      layer: { is: 'text', words: 'The id of a layer', needed: true },
      to: { is: 'number', least: 0, most: 5, words: 'How many are to be behind it', needed: true },
    },
    (project, { layer: id, to }) => {
      layerIn(project, id);
      const next = edits.moveLayer(project, id, to);
      return next === project ? already(project, `${id} is there`) : { project: next, said: `From the back to the front: ${listed(next.layers.map((one) => one.id))}.` }; // prettier-ignore
    },
  ),
  shape: doing(
    'The shape of the video that is worked on. It can be saved in the others as well',
    { shape: { is: 'choice', of: Object.keys(FRAMES), words: 'tall is for phones', needed: true } },
    (project, { shape }) => {
      const next = edits.setFrame(project, shape as FrameId);
      return next === project ? already(project, `It is ${shape}`) : { project: next, said: `The video is ${shape}.` };
    },
  ),
  script: doing(
    'Writes all of the script anew. A shot with an id goes on being that shot, with its pictures and its voice, and one that is left out is gone',
    {
      shots: {
        is: 'list',
        most: MOST_SHOTS,
        needed: true,
        words: 'All of the shots, in order',
        of: {
          id: { is: 'text', words: 'Of a shot that is there already' },
          says: { is: 'text', most: LONGEST_SAID, words: 'What is said in it' },
          sees: { is: 'text', most: LONGEST_SAID, words: 'What is seen in it, for whoever films it' },
          part: { is: 'choice', of: ['hook', 'chapter', 'close'], words: 'What it is for in the plan. The hook comes before the title, and is first in the script; the close is last. In a chapter, if it is left out' }, // prettier-ignore
          chapter: { is: 'text', most: LONGEST_NAME, words: 'The name of the chapter that begins with it, where one does' }, // prettier-ignore
        },
      },
    },
    (project, { shots }) => {
      let { made } = project;
      const had = new Set<string>();
      const script = shots.map(({ id, says, sees, part, chapter }): Shot => {
        const was = id === undefined ? undefined : shotIn(project, id);
        if (id !== undefined && had.has(id)) refuse(`${id} is there twice.`);
        if (id !== undefined) had.add(id);
        const its = part ?? (chapter === undefined ? was?.part : undefined);
        if (its !== undefined && its !== 'chapter' && chapter !== undefined)
          refuse(`A chapter cannot begin in the ${its}.`);
        const begins = chapter ?? (part === undefined || part === 'chapter' ? was?.chapter : undefined);
        const shot: Shot = {
          id: id ?? `n${++made}`,
          says: says ?? was?.says ?? '',
          sees: sees ?? was?.sees ?? '',
          ...(was?.like && !says ? { like: was.like } : {}),
        };
        return asChapter(asPart(shot, its === 'chapter' ? undefined : its), begins);
      });
      const ranks = script.map(({ part }) => (part === 'hook' ? 0 : part === 'close' ? 2 : 1));
      if (ranks.some((rank, i) => i && rank < ranks[i - 1]!)) refuse('The hook is to be first in the script, and the close last.'); // prettier-ignore
      if (JSON.stringify(script) === JSON.stringify(project.script ?? []))
        return already(project, 'The script says so');
      const { script: before = [], ...rest } = project;
      const left = everything(project).filter(({ shot }) => before.some(({ id }) => id === shot) && !had.has(shot!));
      const next: Project = { ...rest, made, ...(script.length ? { script } : {}) };
      return {
        // A title that waits for the script says what it begins with now.
        project: SPARED.reduce(
          (so, one) => (script.some(({ part }) => part === one) ? spare(so, one, false) : so),
          titledAfter(project, next),
        ),
        said: `The script has ${script.length} shot${script.length === 1 ? '' : 's'}: ${listed(script.map(({ id }) => id), MOST_SHOTS)}.${left.length ? ` ${listed(left.map(({ id }) => id))} on the timeline ${left.length > 1 ? 'are' : 'is'} of a shot that is gone, and stays there.` : ''}`, // prettier-ignore
      };
    },
  ),
  spare: doing(
    'Says that the video is to do without a hook or a close, so that nobody is asked for one, or that it is not',
    {
      part: { is: 'choice', of: [...SPARED], words: 'Which of the two', needed: true },
      is: { is: 'flag', words: 'Whether it is to do without, which is usual' },
    },
    (project, { part, is = true }) => {
      if (is && project.script?.some((one) => one.part === part)) refuse(`There is a ${part} in the script. It is left out by writing the script without it.`); // prettier-ignore
      const next = spare(project, part, is);
      return next === project ? already(project, 'It is so') : { project: next, said: is ? `The video does without a ${part}.` : `The video is to have a ${part}.` }; // prettier-ignore
    },
  ),
  film: doing(
    'Has a file be what is seen in a shot, or, if it is a sound, what is heard in it, and puts it in its place in the order of the script. The first brings the title and the credits',
    {
      shot: { is: 'text', words: 'The id of a shot', needed: true },
      file: { is: 'text', words: 'The id of a file', needed: true },
    },
    (project, { shot, file: id }) => {
      shotIn(project, shot);
      const file = fileIn(project, id);
      if (file.kind === 'font') refuse(`${id} is a font, and cannot be seen in a shot.`);
      const next = film(project, shot, id);
      if (next === project)
        refuse(`There is no room for ${id} in the video, which can be ${seconds(LONGEST)} s at most.`);
      const has = new Set(everything(project).flatMap((one) => (one.what.kind === 'empty' ? [] : [one.id])));
      const fresh = everything(next).filter((one) => !has.has(one.id) && one.what.kind !== 'empty');
      return { project: next, said: fresh.map((one) => `${named(next, one)} is there ${spanOf(one)}.`).join(' ') };
    },
  ),
  fill: doing(
    'Puts a picture or a video in an empty place, as that is laid. What follows comes sooner if it is shorter',
    {
      id: { is: 'text', words: 'The id of the place. The first, if it is left out' },
      file: { is: 'text', words: 'The id of a file', needed: true },
    },
    (project, { id = firstEmpty(project)?.id, file: media }) => {
      if (id === undefined) return refuse('There is no empty place in it.');
      const { item } = itemIn(project, id);
      if (item.what.kind !== 'empty') refuse(`${id} is not empty.`);
      const file = fileIn(project, media);
      const next = fill(project, id, media);
      if (next === project) refuse(`${media} is a ${file.kind}, and cannot be seen.`);
      return { project: next, said: `${named(next, its(next, id))} is there ${spanOf(its(next, id))}.` };
    },
  ),
  of_shot: doing(
    'Says which shot of the script an item is of, or that it is of none, and leaves it where it is',
    { id: ID, shot: { is: 'text', words: 'The id of a shot. Of none, if it is left out' } },
    (project, { id, shot }) => {
      itemIn(project, id);
      if (shot !== undefined) shotIn(project, shot);
      const next = setShot(project, id, shot);
      return next === project ? already(project, `${id} is so`) : { project: next, said: `${id} is of ${shot ?? 'no shot'}.` }; // prettier-ignore
    },
  ),
  line_up: doing(
    'Puts all that is of a shot in the order of the script, each as long as what is said in it',
    { cards: { is: 'flag', words: 'Whether a title and credits come with it where there are none, which is usual' } },
    (project, { cards = true }) => {
      const shots = new Set(project.script?.map(({ id }) => id));
      if (!everything(project).some(({ shot, what }) => shots.has(shot ?? '') && what.kind !== 'sound')) refuse('No picture on the timeline is of a shot of the script, so there is nothing to line up. Pictures are put on their shots by film.'); // prettier-ignore
      const next = lineUp(project, { cards });
      if (next !== project) return { project: next, said: 'The video is in the order of the script.' };
      if (!inOrder(project)) refuse(`There is no room for it: a video can be ${seconds(LONGEST)} s at most.`);
      return already(project, 'It is lined up');
    },
  ),
  begin_captions: doing(
    'Has the words of the script come as captions, each about when it is said, in place of those there are',
    {},
    (project, _, { loud }) => {
      const files = filesToHear(project);
      if (!files.length) refuse('Nothing that is heard on the timeline says the words of the script. Have the shots read aloud, or put clips with sound on them, first. For words with no voice, put cards on.'); // prettier-ignore
      if (files.some((id) => !loud(id))) refuse('What is said is still being listened to. Ask again in a moment.');
      const next = begun(project, loud);
      const all = captionsIn(next).length;
      const captions = (one: Project) => JSON.stringify(one.media.map((file) => file.captions ?? []));
      if (captions(next) === captions(project)) return all ? already(project, 'They are so') : refuse('There are more words than there is room for captions.'); // prettier-ignore
      return {
        project: next,
        said: `${all === 1 ? 'There is 1 caption' : `There are ${all} captions`}, from the words of the script.`,
      };
    },
  ),
  caption: doing(
    'Puts the words of a caption right, or when it is there',
    {
      id: { is: 'text', words: 'The id of a caption, as state has it. It is another once the start is moved', needed: true }, // prettier-ignore
      says: { is: 'text', most: LONGEST_CAPTION, words: 'What it says' },
      from: at('When it comes'),
      to: at('When it goes'),
    },
    (project, { id, says, from, to }) => {
      const which = captionIn(project, id);
      if (says === undefined && from === undefined && to === undefined) refuse('Say says, from or to.');
      const said = says === undefined ? project : setCaption(project, which, says);
      const [start, end] = [from, to].map((one) => (one === undefined ? undefined : framesOf(one)));
      const wrongTime = (one: number) => refuse(`${id} cannot be there ${one} s: it has to be while its clip is heard, and with room for the captions beside it.`); // prettier-ignore
      const begins = start === undefined || start === which.at ? said : startCaption(said, which, start);
      if (begins === said && start !== undefined && start !== which.at) wrongTime(from!);
      const next = end === undefined || end === which.ends ? begins : endCaption(begins, which, end - 1);
      if (next === begins && end !== undefined && end !== which.ends) wrongTime(to!);
      if (next === project) return already(project, `${id} is so`);
      const now = captionsIn(next).find((one) => one.media === which.media && one.i === which.i);
      return { project: next, said: now ? `${captionId(next, now)} says “${cut(now.says)}” from ${seconds(now.at)} to ${seconds(now.ends)} s.` : `${id} is not seen anywhere now.` }; // prettier-ignore
    },
  ),
  add_caption: doing(
    'Puts a caption in where something is said that has none, for 2 s or up to the next',
    {
      at: { ...at('When it comes'), needed: true },
      says: { is: 'text', most: LONGEST_CAPTION, words: 'What it says', needed: true },
    },
    (project, { at, says }) => {
      if (!says.trim()) refuse('A caption that says nothing is not seen.');
      const made = addCaption(project, framesOf(at));
      if (!made) return refuse(`At ${at} s there is a caption already, or no clip and no voice for it to belong to.`);
      const next = setCaption(made.project, made.which, says);
      return {
        project: next,
        said: `${captionId(next, made.which)} is a new caption, from ${seconds(framesOf(at))} s.`,
      };
    },
  ),
  remove_captions: doing(
    'Takes captions out, or all of them',
    { ids: { is: 'texts', words: 'The ids of captions. All, if it is left out' } },
    (project, { ids }) => {
      if (!ids) return project.media.some(({ captions }) => captions) ? { project: clearCaptions(project), said: 'All captions are out.' } : already(project, 'There are no captions'); // prettier-ignore
      if (!ids.length) refuse('Say which, by ids, or leave ids out for all of them.');
      const all = ids.map((id) => captionIn(project, id)).filter((one, i, all) => all.indexOf(one) === i);
      // From the last, or the numbers of the others would be of something else.
      const next = [...all].sort((a, b) => b.i - a.i).reduce(removeCaption, project);
      return { project: next, said: `${all.length} caption${all.length > 1 ? 's are' : ' is'} out.` };
    },
  ),
  post: doing(
    'Writes the words that go with the video where somebody posts it, in place of those that come of the script. For YouTube the first line is the title. Nothing is posted by it',
    {
      place: { is: 'choice', of: ['linkedin', 'youtube'], words: 'Where it is for', needed: true },
      says: { is: 'text', most: LONGEST_POST, words: 'All of it. As the script has it again, if it is left out' },
    },
    (project, { place, says }) => {
      const next = putPost(project, place, says);
      const { text, own } = postFor(next, place);
      const its = `The post for ${POST_PLACES[place]}`;
      if (next === project) return already(project, `${its} says so`);
      return { project: next, said: own ? `${its} has ${countOf(place, text).words.replace(/^Title/, 'a title')}` : `${its} is as the script has it.` }; // prettier-ignore
    },
  ),
} as const satisfies Record<string, Doing>;
export type DoingId = keyof typeof DOINGS;
const doingOf = (id: string): Doing | undefined => (Object.hasOwn(DOINGS, id) ? DOINGS[id as DoingId] : undefined);

export type Outcome = { readonly project: Project; readonly said: readonly string[] } | { readonly refused: string };
/** As many as an assistant would ask for at once, and a layer can have. */
export const MOST_ASKED = 300;

/**
 * Does a list of these one after another, each `{ do: <name>, … }` with what it takes, or none of them: where one cannot be
 * done it says which, and why. It is all there is to an assistant's change, so it takes anything at all.
 */
export function doAll(project: Project, asked: unknown, known: Known): Outcome {
  let i = -1;
  try {
    if (!Array.isArray(asked)) return refuse(`edits is to be a list, and not ${shown(asked)}.`);
    if (!asked.length) return refuse(`The list is empty. There is: ${listed(Object.keys(DOINGS), 99)}.`);
    if (asked.length > MOST_ASKED) return refuse(`There are ${asked.length} in the list, and there can be ${MOST_ASKED}.`); // prettier-ignore
    let now = project;
    const said: string[] = [];
    for (const one of asked as unknown[]) {
      i++;
      if (!isObject(one) || typeof one.do !== 'string')
        return refuse(`Each is to say what it does by do, and not ${shown(one)}.`);
      const { do: id, ...input } = one;
      const its = doingOf(id) ?? refuse(`There is nothing that does ${shown(id)}. There is: ${listed(Object.keys(DOINGS), 99)}.`); // prettier-ignore
      const done = its.does(now, input, known);
      const same = done.project !== now && JSON.stringify(done.project) === JSON.stringify(now);
      said.push(same ? `${done.said} It was so already, so nothing was changed.` : done.said);
      if (!same) now = done.project;
    }
    return { project: now, said };
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const many = Array.isArray(asked) && asked.length > 1 && i >= 0;
    return { refused: many ? `Number ${i + 1} of ${asked.length} cannot be done, so none was. ${error.message}` : error.message }; // prettier-ignore
  }
}
