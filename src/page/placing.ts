/** Where captions can be, as one choice of nine, and what each is called. */
import type { Across, Down, Sits } from '../core/project';
import { ACROSS, DOWN } from '../core/sitting';

export const SIDES: Readonly<Record<Across, string>> = {
  left: 'On the left',
  centre: 'Centred',
  right: 'On the right',
};
const WORDS: Readonly<Record<Down, string>> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };

export const placeName = ({ across, down }: Required<Sits>): string => `${WORDS[down]}, ${SIDES[across].toLowerCase()}`;
export const idOf = ({ across, down }: Required<Sits>): string => `${down} ${across}`;
export const placeBy = (id: string): Required<Sits> => {
  const [down, across] = id.split(' ') as [Down, Across];
  return { across, down };
};
/** From the bottom up, as that is where they mostly are. */
export const PLACES: readonly (readonly [id: string, words: string])[] = [...DOWN].reverse().flatMap((down) =>
  ACROSS.map((across) => [idOf({ across, down }), placeName({ across, down })] as const),
); // prettier-ignore
