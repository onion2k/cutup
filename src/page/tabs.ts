/** One panel at a time. At a desk the details have a place of their own, and are there beside whichever is chosen. */
export interface Tabs {
  go(tab: 'files' | 'script' | 'captions' | 'transitions' | 'effects' | 'details'): void;
}
/** `turned` is told once another is in sight, and `lead` which side somebody is led to, as that may be hidden. */
export function createTabs(turned: () => void, lead: (side: 'left' | 'right') => void): Tabs {
  const panels = document.getElementById('panels')!;
  const all = [...panels.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const desk = matchMedia('(min-width: 900px)');
  const go = (tab: string) => {
    // They are there already.
    if (tab === 'details' && desk.matches) return;
    panels.dataset.tab = tab;
    for (const one of all) {
      const is = one.id === `tab-${tab}`;
      one.setAttribute('aria-selected', String(is));
      one.tabIndex = is ? 0 : -1;
    }
    turned();
  };
  for (const one of all) one.addEventListener('click', () => go(one.id.slice(4)));
  panels.querySelector('[role="tablist"]')!.addEventListener('keydown', (event) => {
    const { key } = event as KeyboardEvent;
    const by = { ArrowLeft: -1, ArrowRight: 1 }[key];
    const there = all.filter((one) => one.offsetParent);
    const i = there.indexOf(document.activeElement as HTMLButtonElement);
    if (!by || i < 0) return;
    const next = there[(i + by + there.length) % there.length]!;
    next.focus();
    go(next.id.slice(4));
  });
  // The one that is only there on a phone cannot be the one chosen at a desk.
  desk.addEventListener('change', ({ matches }) => {
    if (matches && panels.dataset.tab === 'details') go('files');
    else turned();
  });
  return {
    go(tab) {
      lead(tab === 'details' ? 'right' : 'left');
      go(tab);
    },
  };
}
