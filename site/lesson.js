// The HTML is a readable sequence on its own. Only hide steps once navigation works.
const lesson = document.querySelector('#lesson');
const slides = [...lesson.querySelectorAll('.slide')];
const controls = lesson.querySelector('.controls');
const steps = [...controls.querySelectorAll('.steps button')];
const previous = controls.firstElementChild;
const next = controls.lastElementChild;
const counter = lesson.querySelector('.counter');
const progress = lesson.querySelector('.progress');
const statusText = lesson.querySelector('[role="status"]');
let current;

function showSlide(index, fromLink = false) {
  if (index === current || index < 0 || index >= slides.length) return;

  slides.forEach((slide, i) => {
    slide.hidden = i !== index;
    steps[i].setAttribute('aria-current', i === index ? 'step' : 'false');
  });
  // Keep the arrow focused even at the end so the reader can step back.
  previous.setAttribute('aria-disabled', index === 0);
  next.setAttribute('aria-disabled', index === slides.length - 1);
  counter.textContent = `${index + 1} / ${slides.length}`;
  progress.style.setProperty('--complete', `${(index + 1) / slides.length * 100}%`);
  if (current !== undefined) {
    const heading = slides[index].querySelector('h2').textContent;
    statusText.textContent = `Slide ${index + 1} of ${slides.length}. ${heading}`;
  }
  // Keep a shared link on the visible slide without adding a Back stop per click.
  if (!fromLink) history.replaceState(history.state, '', '#' + slides[index].id);
  current = index;
}

steps.forEach((button, i) => button.addEventListener('click', () => showSlide(i)));
previous.addEventListener('click', () => showSlide(current - 1));
next.addEventListener('click', () => showSlide(current + 1));
lesson.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const keys = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  showSlide(keys[event.key]);
  if (steps.includes(event.target)) steps[current].focus({ preventScroll: true });
});

// Leave vertical scrolling and pinch zoom to the browser. A second finger cancels a swipe.
const stage = lesson.querySelector('.slides');
let start;
stage.addEventListener('touchstart', (event) => {
  start = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
stage.addEventListener('touchcancel', () => { start = null; });
stage.addEventListener('touchend', (event) => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) {
    showSlide(current + (dx < 0 ? 1 : -1));
  }
});

// A visitor who read the draft on the homepage can pick up at the reply.
// Without this script the same links scroll to the corresponding visible step.
function followLink() {
  const id = location.hash.slice(1);
  const index = slides.findIndex((slide) => slide.id === id);
  if (id === 'builder') document.getElementById('builder').open = true;
  if (index >= 0 || !id || current === undefined) showSlide(Math.max(0, index), true);
}

followLink();
window.addEventListener('hashchange', followLink);
controls.hidden = counter.hidden = progress.hidden = false;
lesson.setAttribute('aria-roledescription', 'slideshow');
