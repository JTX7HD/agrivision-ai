/** Scroll position as a chapter number: 0 = hero centred, 12.5 = halfway between chapters 12 and 13. */
export function chapterElements(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.agh #story .ch'));
}

export function storyIndex(secs: HTMLElement[]): number {
  const vh = innerHeight;
  const c = secs.map((s) => {
    const r = s.getBoundingClientRect();
    return r.top + r.height / 2 - vh / 2;
  });
  if (c.length === 0 || c[0] >= 0) return 0;
  for (let i = 0; i < c.length - 1; i++) {
    if (c[i] <= 0 && c[i + 1] > 0) return i + -c[i] / (c[i + 1] - c[i]);
  }
  return c.length - 1;
}
