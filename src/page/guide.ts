/** What the apps of phones lay over a tall video, shown on the picture for whoever wants to keep words clear of it. */
import { clearOf } from '../core/clear';
import type { Project } from '../core/project';

export function createGuide(project: () => Project): { show(): void } {
  const button = document.getElementById('guide')!;
  const over = document.createElement('div');
  const clear = document.createElement('div');
  over.className = 'covered';
  over.append(clear);
  let on = false;
  const show = () => {
    const its = clearOf(project().frame);
    button.hidden = !its;
    button.setAttribute('aria-pressed', String(on));
    if (!its || !on) {
      over.remove();
      return;
    }
    const { left, top, right, bottom } = its;
    clear.style.inset = [top, 1 - right, 1 - bottom, left].map((part) => `${part * 100}%`).join(' ');
    // Under the box of what is chosen, which is taken hold of.
    if (!over.isConnected) document.getElementById('handles')!.prepend(over);
  };
  button.addEventListener('click', () => {
    on = !on;
    show();
  });
  return { show };
}
