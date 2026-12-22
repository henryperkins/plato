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
    const turn = parseFloat(getComputedStyle(line).getPropertyValue('--highlight-turn')) || 650;
    const wait = Math.max(0, free - now);
    free = now + wait + turn;
    line.style.setProperty('--wait', `${wait}ms`);
    line.classList.remove('waiting');
    stopWatching(line);
  }
}, { rootMargin: '2px', threshold: WHOLE }); // a line can end partway through a pixel

function stopWatching(line) {
  for (const part of lines.get(line) ?? []) {
    watch.unobserve(part);
    onScreen.delete(part);
  }
  lines.delete(line);
}

function watchHighlights(sample) {
  for (const mark of sample.querySelectorAll('mark')) {
    const line = mark.closest('.said li, .case');
    const parts = [mark.parentElement, line.lastElementChild];
    lines.set(line, parts);
    line.style.removeProperty('--wait');
    line.classList.add('waiting');
    for (const part of parts) watch.observe(part);
  }
}

watchHighlights(document);

const proof = document.querySelector('.proof');
if (proof) {
  const controls = proof.querySelector('.sample-controls');
  const next = controls.querySelector('button');
  const status = controls.querySelector('[role="status"]');
  const draft = proof.querySelector('.sample-draft');
  const request = proof.querySelector('.sample-request');
  const evidence = proof.querySelector('.said');
  const stages = [
    ['draft', 'Original draft', 'Next: revised request'],
    ['revision', 'Revised request', 'Next: evidence'],
    ['evidence', 'Words matched to objectives', 'Replay sample'],
  ];
  let step = stages.length - 1;

  next.addEventListener('click', () => {
    step = (step + 1) % stages.length;
    const [stage, label, action] = stages[step];
    proof.dataset.sampleStage = stage;
    draft.hidden = stage !== 'draft';
    request.hidden = stage === 'draft';
    next.textContent = action;
    status.textContent = `${label} (${step + 1} of ${stages.length})`;
    if (stage === 'draft') {
      // Replay replaces the homepage's one sample, including any still-queued rows.
      for (const line of evidence.children) stopWatching(line);
      free = 0;
    } else if (stage === 'evidence') {
      watchHighlights(evidence);
    }
  });
  controls.hidden = false;
}

// Native details owns the open state, including keyboard and find-in-page.
// Add the dropdown styles here so the answers stay readable without the script.
for (const question of document.querySelectorAll('.questions details')) {
  const answer = question.querySelector('[data-origin]');
  let closing;
  // Leave the initial state unstyled so a default-open answer doesn't animate in.
  let wasOpen = question.open;

  function finishClose() {
    closing = undefined;
    answer.classList.remove('is-closing');
    answer.inert = false;
  }

  function sync() {
    const { open } = question;
    if (open === wasOpen) return;
    wasOpen = open;
    answer.classList.add('t-dropdown');
    if (open) {
      finishClose();
      answer.classList.add('is-open');
    } else {
      // Tab must skip links during the exit. Once hidden, let Find reach them again.
      answer.inert = true;
      answer.classList.remove('is-open');
      answer.classList.add('is-closing');
      // Wait for the rendered transition, not a timer that can expire before the first frame.
      const fade = answer.getAnimations?.().find((animation) => animation.transitionProperty === 'opacity');
      if (!fade) {
        finishClose();
      } else {
        closing = fade;
        const done = () => { if (closing === fade) finishClose(); };
        fade.finished.then(done, done); // Reopening or turning on reduced motion can cancel the fade.
      }
    }
  }

  // The browser can deliver a Tab keypress before it fires the toggle event.
  new MutationObserver(sync).observe(question, { attributeFilter: ['open'] });
}
