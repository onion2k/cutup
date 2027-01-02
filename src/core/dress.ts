/**
 * What a pack does to a project. A project goes by a copy of what the pack says, so that a pack that is changed, or lost,
 * changes no video. What a project already uses stays, whether the pack has it or not. Files come over by ids that whoever
 * asks has made ready, as they are to be known elsewhere before a project has them.
 */
import { filesOf } from './project';
import { MOST_MEDIA, type Media, type Project } from './project';
import { gradeOf } from './grading';
import { hadFrom, isReady, mapped, nextId, packOf, type Pack, type Packed, type Ready } from './pack';

/** The files of a pack that its cards are made of, which a project is to have from the first. */
export const neededBy = ({ fonts, cards = {} }: Pack): readonly string[] => [
  ...new Set([...Object.values(fonts), ...Object.values(cards).flatMap(({ picture }) => picture ?? [])]),
];
/** The files of a project with some of a pack's, or nothing where there is no room. */
function withFiles(project: Project, packed: Packed, ready: Ready): Pick<Project, 'media' | 'made'> | undefined {
  const fresh = packed.media.flatMap((one): Media[] => {
    const id = Object.hasOwn(ready, one.id) ? ready[one.id] : undefined;
    return id && !project.media.some((other) => other.id === id) ? [{ ...one, id }] : [];
  });
  const media = [...project.media, ...fresh];
  return media.length > MOST_MEDIA ? undefined : { media, made: Math.max(project.made, ...fresh.map(({ id }) => Number(id.slice(1)))) }; // prettier-ignore
}
const usedIn = ({ layers }: Project): ReadonlySet<string> =>
  new Set(layers.flatMap(({ items }) => items.flatMap((item) => (item.what.kind === 'title' ? (item.what.picture ?? []) : filesOf(item))))); // prettier-ignore
/** As text, whatever order its keys are in, as those of a project that was kept and read again are in another. */
const written = (value: unknown): string =>
  JSON.stringify(value, (_, its: unknown) =>
    its && typeof its === 'object' && !Array.isArray(its)
      ? Object.fromEntries(Object.entries(its).sort(([a], [b]) => (a < b ? -1 : 1)))
      : its,
  );

/**
 * Has a project go by a pack, or by what that is now. Another it went by is let go of, with those of its files that nothing
 * uses. A file of the pack that is neither had nor ready is gone on without.
 */
export function wear(project: Project, packed: Packed, ready: Ready): Project {
  const { media: own, from, fonts, cards, always, ...look } = packed;
  const again = project.pack?.from?.id === from.id;
  const wanted = Object.fromEntries(neededBy(packed).flatMap((id) => (Object.hasOwn(ready, id) ? [[id, ready[id]!]] : []))); // prettier-ignore
  const files = { ...wanted, ...hadFrom(project, from.id) };
  const withAll = withFiles(project, packed, files);
  if (!withAll) return project;
  const its = (id: string) => (Object.hasOwn(files, id) && own.some((one) => one.id === id) ? files[id] : undefined);
  const pack: Pack = {
    ...look,
    fonts: mapped(fonts, (id) => its(id)),
    // What was typed in the project and the pack says nothing of is still typed.
    always: { ...(again || !project.pack?.from || isReady(project.pack.from) ? project.pack?.always : {}), ...always },
    // A plan that was made with no pack on is still gone by where the pack has none.
    ...(!look.plan && !project.pack?.from && project.pack?.plan ? { plan: project.pack.plan } : {}),
    from: { ...from, files },
    ...(cards ? { cards: mapped(cards, ({ picture, ...rest }) => {
      const here = picture === undefined ? undefined : its(picture);
      return { ...rest, ...(here ? { picture: here } : {}) };
    }) } : {}),
  }; // prettier-ignore
  const used = usedIn(project);
  const before = again ? [] : Object.values(project.pack?.from?.files ?? {}).filter((id) => !used.has(id));
  const next = { ...project, ...withAll, media: withAll.media.filter(({ id }) => !before.includes(id)), pack, ...(before.includes(project.evened?.to ?? '') ? { evened: {} } : {}) }; // prettier-ignore
  return written([next.media, next.pack]) === written([project.media, project.pack]) ? project : next;
}

/** Goes on with no pack: with all there is on offer, and its cards as they were. */
export function takeOff(project: Project): Project {
  if (!project.pack?.from) return project;
  const { colours, fonts, always } = project.pack;
  return { ...project, pack: { colours, fonts, always } };
}

/** Brings one file of the pack that is worn, such as a clip, which it did not have before. */
export function takeFile(project: Project, packed: Packed, id: string, as: string): Project {
  const { pack } = project;
  if (pack?.from?.id !== packed.from.id || hadFrom(project, packed.from.id)[id]) return project;
  if (!packed.media.some((one) => one.id === id)) return project;
  const withAll = withFiles(project, packed, { [id]: as });
  return withAll ? { ...project, ...withAll, pack: { ...pack, from: { ...pack.from, files: { ...pack.from.files, [id]: as } } } } : project; // prettier-ignore
}

/**
 * The pack with the colours, fonts, words, plan and look over its pictures that a project has now, and which of the project's files are new to it, by the
 * ids they have in the pack. The project is then to wear it, or it would be told that the pack has changed.
 */
export function kept(project: Project, packed: Packed): { readonly pack: Packed; readonly files: Ready } {
  const { colours, fonts, always, plan } = packOf(project);
  const rest = { ...packed };
  delete rest.grade;
  delete rest.plan;
  const grade = gradeOf(project);
  const there = new Map(Object.entries(hadFrom(project, packed.from.id)).map(([id, its]) => [its, id]));
  const files: Record<string, string> = {};
  const media = [...packed.media];
  const idOf = (its: string): string => {
    const had = there.get(its);
    if (had && media.some(({ id }) => id === had)) return had;
    const id = nextId({ ...packed, media });
    there.set(its, id);
    files[id] = its;
    media.push({ ...project.media.find((one) => one.id === its)!, id });
    return id;
  };
  return {
    pack: { ...rest, colours, fonts: mapped(fonts, idOf), always, ...(grade ? { grade } : {}), ...(plan ? { plan } : {}), media, from: { ...packed.from, made: packed.from.made + 1 } }, // prettier-ignore
    files,
  };
}
