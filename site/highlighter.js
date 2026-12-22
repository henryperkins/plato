// The highlighter waits until the words it marks are on the screen. Without
// this script it plays as soon as the page loads or an answer opens.

const samples = new Set([...document.querySelectorAll('mark')].map((mark) => mark.closest('.said, .case')));
// The bottom third doesn't count, so the first words are well in view.
const watch = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    target.classList.remove('waiting');
    watch.unobserve(target);
  }
}, { rootMargin: '0px 0px -30%' });

for (const sample of samples) {
  sample.classList.add('waiting');
  watch.observe(sample);
}
