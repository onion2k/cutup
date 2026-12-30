/** What can be folded away, with what is unfolded remembered from one time to the next, as somebody who wants it wants it again. */
const KEY = 'cutup folds';

const open = new Set<string>();
try {
  const had: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (Array.isArray(had)) for (const one of had.slice(0, 50)) if (typeof one === 'string') open.add(one);
} catch {
  // It is damaged, or this browser keeps nothing. All is folded then.
}
export const isOpen = (key: string): boolean => open.has(key);
export function setOpen(key: string, is: boolean): void {
  if (is === open.has(key)) return;
  if (is) open.add(key);
  else open.delete(key);
  try {
    localStorage.setItem(KEY, JSON.stringify([...open]));
  } catch {
    // Then it is only so until the page is closed.
  }
}
/** Has one that is there already go by what is remembered of it. */
export function folds(one: HTMLDetailsElement, key: string): HTMLDetailsElement {
  one.open = isOpen(key);
  one.addEventListener('toggle', () => setOpen(key, one.open));
  return one;
}
/** One that is made, under this name. */
export function fold(name: string, key: string): HTMLDetailsElement {
  const [made, summary] = [document.createElement('details'), document.createElement('summary')];
  summary.textContent = name;
  made.append(summary);
  return folds(made, key);
}
