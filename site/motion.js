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

// Highlight the grading example once both the answer and its check are in view.
for (const mark of document.querySelectorAll('.case mark')) {
  const example = mark.closest('.case');
  const words = mark.parentElement;
  const verdict = example.querySelector('.verdict');
  const visible = new Set();
  const watch = new IntersectionObserver((entries) => {
    for (const { intersectionRatio, target } of entries) {
      if (intersectionRatio >= 0.99) visible.add(target);
      else visible.delete(target);
    }
    // On a short screen with large text the whole answer may never fit.
    const tall = verdict.getBoundingClientRect().bottom - words.getBoundingClientRect().top > innerHeight * 0.75;
    if (visible.has(verdict) && (tall || visible.has(words))) {
      example.classList.remove('waiting');
      watch.disconnect();
    }
  }, { rootMargin: '2px', threshold: 0.99 });
  example.classList.add('waiting');
  watch.observe(words);
  watch.observe(verdict);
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
