/**
 * What of the checks somebody has looked at and wants as it is. That goes along with the video, and is a step that can be undone,
 * and it is over once there is more of the same than there was, as that is something else.
 */
import { CHECKS, type CheckId, type LetBe, type Project } from './project';

/** The project with a list that is not there at all where it is empty. */
export function clean<K extends 'without' | 'letBe'>(project: Project, key: K, all: NonNullable<Project[K]>): Project {
  if (all.length) return { ...project, [key]: all };
  const next: { -readonly [P in keyof Project]: Project[P] } = { ...project };
  delete next[key];
  return next;
}
const known = (id: string): id is CheckId => (CHECKS as readonly string[]).includes(id);
/** Whether so much of it is no more than was let be. */
export const isLetBe = ({ letBe = [] }: Project, id: CheckId, much = 0): boolean =>
  letBe.some((one) => one.check === id && much <= one.much);
/** Has a check say no more of so much. A file that is not there cannot be let be. */
export function letBe(project: Project, id: CheckId, much = 0): Project {
  if (!known(id) || id === 'missing' || !(much >= 0) || isLetBe(project, id, much)) return project;
  const all: readonly LetBe[] = [...(project.letBe ?? []).filter(({ check }) => check !== id), { check: id, much }];
  return clean(project, 'letBe', all);
}
/** Has all of them be said again. */
export const lookAgain = (project: Project): Project => (project.letBe ? clean(project, 'letBe', []) : project);
