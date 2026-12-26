// Let Safari apply :active to links and buttons during a touch.
document.addEventListener('touchstart', () => {}, { passive: true });

// Reflow can move a keyboard-focused link far from its old scroll position.
// Only follow a link the reader was still looking at before the layout changed.
document.addEventListener('focusin', ({ target: link }) => {
  if (!link.matches('a[href]:focus-visible')) return;

  // On touch screens, changing toolbar height alone shouldn't move the page.
  const trackHeight = matchMedia('(pointer: fine)').matches;
  let width = innerWidth;
  let height = innerHeight;
  let visible = false;
  const resized = () => width !== innerWidth || (trackHeight && height !== innerHeight);

  function keepInView() {
    if (!visible || !link.matches(':focus-visible') || !document.hasFocus()) return;
    if (window.visualViewport && visualViewport.scale !== 1) return;

    const limit = document.documentElement.clientHeight;
    const margin = 8; // 3px outline, 3px offset and room for rounding
    const rect = link.getBoundingClientRect();
    if (!rect.height || (rect.top >= margin && rect.bottom <= limit - margin)) return;
    const alignTop = rect.top < margin || rect.height + 2 * margin > limit;
    const delta = alignTop ? rect.top - margin : rect.bottom + margin - limit;
    window.scrollBy({ top: delta, behavior: 'instant' });
  }

  function onResize() {
    if (!resized()) return;
    width = innerWidth;
    height = innerHeight;
    keepInView();
  }

  const visibility = new IntersectionObserver((entries) => {
    // WebKit can report the new intersection before the window resize event.
    if (!resized()) visible = entries[entries.length - 1].isIntersecting;
  });
  // Text enlargement and images loading after a resize can both move the link.
  const layout = new ResizeObserver(keepInView);
  visibility.observe(link);
  layout.observe(document.body);
  window.addEventListener('resize', onResize);
  link.addEventListener('blur', () => {
    visibility.disconnect();
    layout.disconnect();
    window.removeEventListener('resize', onResize);
  }, { once: true });
});

// Each line waits until its words and its tick are both on the screen. There's one
// highlighter, so lines that arrive together take turns. Without this script they
// play as soon as the page loads or an answer opens.
const WHOLE = 0.99;
const lines = new Map();
const onScreen = new Set();
let free = 0;

const watch = new IntersectionObserver((entries) => {
  for (const { intersectionRatio, target } of entries) {
    if (intersectionRatio >= WHOLE) onScreen.add(target);
    else onScreen.delete(target);
  }
  const now = performance.now();
  for (const [line, [words, tick]] of lines) {
    // With large text on a phone held sideways, a line can fill the screen. Its tick is enough then.
    const height = tick.getBoundingClientRect().bottom - words.getBoundingClientRect().top;
    const fills = height > innerHeight * 0.75;
    if (!onScreen.has(tick) || !(fills || onScreen.has(words))) continue;
    // Safari can run this script before the styles arrive, so read this only now.
    const turn = parseFloat(getComputedStyle(line).getPropertyValue('--highlight-turn')) || 450;
    const wait = Math.max(0, free - now);
    free = now + wait + turn;
    line.style.setProperty('--wait', `${wait}ms`);
    line.classList.remove('waiting');
    lines.delete(line);
    watch.unobserve(words);
    watch.unobserve(tick);
  }
}, { rootMargin: '2px', threshold: WHOLE }); // a line can end partway through a pixel

for (const mark of document.querySelectorAll('mark')) {
  const line = mark.closest('.said li, .case');
  const parts = [mark.parentElement, line.lastElementChild];
  lines.set(line, parts);
  line.classList.add('waiting');
  for (const part of parts) watch.observe(part);
}

// Native details owns the open state, including keyboard and find-in-page.
// Add the dropdown styles here so the answers stay readable without the script.
for (const question of document.querySelectorAll('.questions details')) {
  const answer = question.querySelector('[data-origin]');
  let cleanup;
  let started = false;

  function finishClose() {
    clearTimeout(cleanup);
    answer.removeEventListener('transitionend', onCloseEnd);
    answer.classList.remove('is-closing');
    answer.inert = false;
  }

  function onCloseEnd(event) {
    if (event.target === answer) finishClose();
  }

  function sync() {
    const { open } = question;
    // Leave an answer that starts open unstyled so it doesn't animate in on load.
    if (!started && open) {
      started = true;
      return;
    }
    started = true;
    answer.classList.add('t-dropdown');
    if (open) {
      finishClose();
      answer.classList.add('is-open');
    } else if (answer.classList.contains('is-open')) {
      // Tab must skip links during the exit. Once hidden, let Find reach them again.
      answer.inert = true;
      answer.classList.replace('is-open', 'is-closing');
      const closeMs = parseFloat(getComputedStyle(answer).getPropertyValue('--dropdown-close-dur')) || 150;
      answer.addEventListener('transitionend', onCloseEnd);
      cleanup = setTimeout(finishClose, closeMs + 50);
    }
  }

  sync();
  // The browser can deliver a Tab keypress before it fires the toggle event.
  new MutationObserver(sync).observe(question, { attributeFilter: ['open'] });
}
