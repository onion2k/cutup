/** Where captions can be, as one choice of nine, and what each is called. */
import type { Across, Down, Sits } from '../core/project';
import { ACROSS, DOWN, type Sitting } from '../core/sitting';

export const SIDES: Readonly<Record<Across, string>> = {
  left: 'On the left',
  centre: 'Centred',
  right: 'On the right',
};
const WORDS: Readonly<Record<Down, string>> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };

export const placeName = ({ across, down, height }: Sitting): string =>
  `${height === undefined ? WORDS[down] : `${height}% down`}, ${SIDES[across].toLowerCase()}`;
export const idOf = ({ across, down, height }: Sitting): string => `${height ?? down} ${across}`;
/** Of one at a height only how its lines lie, as that stays as it is. */
export const placeBy = (id: string): Sits => {
  const [down, across] = id.split(' ') as [Down, Across];
  return DOWN.includes(down) ? { across, down } : { across };
};
/** From the bottom up, as that is where they mostly are. */
export const PLACES: readonly (readonly [id: string, words: string])[] = [...DOWN].reverse().flatMap((down) =>
  ACROSS.map((across) => [idOf({ across, down }), placeName({ across, down })] as const),
); // prettier-ignore
/** All there are for captions that are so, with the three at the height they have, where they have one. */
export const placesFor = (now: Sitting): typeof PLACES =>
  now.height === undefined ? PLACES : [...ACROSS.map((across) => [idOf({ ...now, across }), placeName({ ...now, across })] as const), ...PLACES]; // prettier-ignore
