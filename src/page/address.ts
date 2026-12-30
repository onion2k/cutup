/** The address of a project: the page's own, and `#project=` with its id. Nothing of it is sent to whoever serves the page. */

/** Which project the address asks for, if any. */
export function addressed(hash: string = location.hash): string | undefined {
  const [, id] = /^#project=(.+)$/.exec(hash) ?? [];
  try {
    return id && decodeURIComponent(id);
  } catch {
    return undefined;
  }
}
/** That of a project, or of the page alone. */
export const addressOf = (id?: string): string =>
  location.pathname + location.search + (id === undefined ? '' : `#project=${encodeURIComponent(id)}`);
