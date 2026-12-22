// Let Safari apply :active to links and buttons during a touch.
document.addEventListener('touchstart', () => {}, { passive: true });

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
  const chevron = question.querySelector('.t-icon-swap');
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
    chevron.dataset.state = open ? 'b' : 'a';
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
