// The page reads without this script, and the form still opens an email with
// the answers in it. With it, the form checks the answers, sends them without
// leaving the page, and says plainly when nothing was sent.

const form = document.querySelector('.contact-form');
const result = form.querySelector('.result');
const unsent = form.querySelector('.unsent');
const copy = form.querySelector('#copy');
const copyButton = form.querySelector('[data-copy]');
const when = form.querySelector('#when');
const send = form.querySelector('[type=submit]');
const { message, role, name, email, meeting } = form.elements;
const contactEmail = document.querySelector('#contact-email');
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const timings = getComputedStyle(document.documentElement);
function ms(name, fallback) {
  const value = parseFloat(timings.getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

form.noValidate = true;
form.querySelector('#zone').textContent = `Your time zone, ${zone}, is sent with your message.`;

function syncMeeting(event) {
  // Only animate a visitor's choice, not initial layout or history restoration.
  when.classList.toggle('t-resize', event?.type === 'input');
  when.inert = !meeting.checked;
}

// Back can restore the checkbox after this script runs, without a change event.
syncMeeting();
window.addEventListener('pageshow', syncMeeting);
meeting.addEventListener('input', syncMeeting);

// Disabling the field before pageshow would prevent Chromium restoring its value.
form.addEventListener('formdata', ({ formData }) => {
  if (meeting.checked) formData.set('time_zone', zone);
  else formData.delete('times');
});

// A reload would empty the form, and so would this page's own link in the header.
// Keep the message, and nothing else, in this tab until it's sent or the tab closes.
const DRAFT = 'plato-contact-message';
function keepDraft(text) {
  try {
    if (text) sessionStorage.setItem(DRAFT, text);
    else sessionStorage.removeItem(DRAFT);
  } catch { /* A browser can block storage. The form works without it. */ }
}
try {
  if (!message.value) message.value = sessionStorage.getItem(DRAFT) ?? '';
} catch { /* As above. */ }
message.addEventListener('input', () => keepDraft(message.value));

// Suggest a role only if the browser hasn't already restored the visitor's choice.
const audience = new URLSearchParams(location.search).get('role');
if (!role.value && (audience === 'educator' || audience === 'employer')) role.value = `an ${audience}`;

/** Shows or clears one field's error. Returns whether the field is fine. */
function check(field) {
  const holder = field.type === 'radio' ? field.closest('fieldset') : field;
  const wrap = field.closest('.t-input-wrap');
  const ok = field.validity.valid && (field.type === 'radio' || !field.required || field.value.trim() !== '');
  if (ok) holder.removeAttribute('aria-invalid');
  else holder.setAttribute('aria-invalid', 'true');
  wrap.classList.toggle('is-error', !ok);
  wrap.querySelector('.t-input').classList.toggle('is-error', !ok);
  document.getElementById(holder.getAttribute('aria-describedby')).textContent = ok ? '' : field.dataset.error;
  return ok;
}

// Only the first invalid answer moves. All explanations stay until corrected.
function focusError(field) {
  const wrap = field.closest('.field');
  field.focus({ preventScroll: true });
  wrap.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  if (reducedMotion.matches) return;
  const input = wrap.querySelector('.t-input');
  input.classList.remove('is-shaking');
  void input.offsetWidth;
  input.classList.add('is-shaking');
}

form.addEventListener('animationend', (event) => {
  if (event.animationName === 't-input-shake') event.target.classList.remove('is-shaking');
});

// Safari ignores scroll-margin when Tab moves to a field, which can leave the label
// or the error off the screen. Other browsers have already made room for both.
form.addEventListener('keyup', ({ key, target }) => {
  if (key === 'Tab') target.closest('.field')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
});

const checked = [message, role[0], name, email];
form.addEventListener('input', ({ target }) => {
  const field = target.type === 'radio' ? role[0] : target;
  const holder = field.type === 'radio' ? field.closest('fieldset') : field;
  holder.closest('.field')?.querySelector('.is-shaking')?.classList.remove('is-shaking');
  if (holder.hasAttribute('aria-invalid')) check(field);
  if (send.dataset.state === 'done') resetSend();
  if (unsent.dataset.open === 'true') updateUnsent();
});

/** The answers as a message a person can read. */
function asText(data) {
  const lines = [data.get('message').trim(), '', `${data.get('name')}, ${data.get('email')}`, `I’m ${data.get('role')}.`];
  if (data.get('organization')) lines.push(`Organization: ${data.get('organization')}`);
  if (data.get('meeting')) lines.push(`I’d like a meeting. ${data.get('times') || 'Any time'} (${zone})`);
  return lines.join('\n');
}

let unsentNotice, hidePanel, copyReset;

function resetCopy() {
  clearTimeout(copyReset);
  copyButton.dataset.state = 'idle';
}

/** Shows the whole message without a scrollbar of its own. */
function fitCopy() {
  copy.style.height = 'auto';
  copy.style.height = `${copy.scrollHeight + 4}px`;
}

// Turning the phone, resizing the window or zooming text rewraps the message.
let copyWidth = 0;
new ResizeObserver(() => {
  if (copy.clientWidth === copyWidth) return;
  copyWidth = copy.clientWidth;
  if (unsent.dataset.open === 'true') fitCopy();
}).observe(copy);

function updateUnsent() {
  const text = asText(new FormData(form));
  // Clear a previous “Copied” message without announcing every keystroke.
  resetCopy();
  if (result.textContent !== unsentNotice) result.textContent = unsentNotice;
  copy.value = text;
  unsent.querySelector('[data-mail]').href = `${contactEmail.href}?subject=${encodeURIComponent('About plato')}&body=${encodeURIComponent(text)}`;
  fitCopy();
}

function showUnsent(why) {
  clearTimeout(hidePanel);
  unsentNotice = `${why} You can email it to ${contactEmail.textContent}, or copy it.`;
  unsent.hidden = false;
  unsent.inert = false;
  updateUnsent();
  unsent.dataset.open = 'true';
  result.scrollIntoView({ block: 'start' });
}

function closeUnsent() {
  if (unsent.hidden) return;
  resetCopy();
  unsent.inert = true;
  unsent.dataset.open = 'false';
  if (reducedMotion.matches) unsent.hidden = true;
  else hidePanel = setTimeout(() => { unsent.hidden = true; }, ms('--panel-close-dur', 350));
}

let doneReset;
function resetSend() {
  clearTimeout(doneReset);
  send.dataset.state = 'idle';
}

// Long enough for a slow phone connection, short enough that people are still there.
const ANSWER_LIMIT = 15_000;

// Skip the spinner for quick requests. Once visible, keep it long enough to read.
/** Resolves to 'sent', 'refused', or 'unknown' if no answer came back in time. */
async function deliver(data) {
  send.disabled = true;
  send.setAttribute('aria-busy', 'true');
  const waiting = new AbortController();
  const limit = setTimeout(() => waiting.abort(), ANSWER_LIMIT);
  let shownAt;
  const reveal = setTimeout(() => {
    if (reducedMotion.matches) return;
    shownAt = performance.now();
    send.dataset.state = 'loading';
  }, ms('--loading-btn-delay', 300));
  try {
    const response = await fetch(form.action, {
      method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: waiting.signal,
    });
    return response.ok ? 'sent' : 'refused';
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(limit);
    clearTimeout(reveal);
    if (shownAt !== undefined) {
      const remaining = ms('--loading-btn-min', 500) - (performance.now() - shownAt);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    }
    send.disabled = false;
    send.removeAttribute('aria-busy');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  resetSend();
  const wrong = checked.filter((field) => !check(field));
  if (wrong.length) {
    focusError(wrong[0]);
    return;
  }

  if (!form.action.startsWith('https:')) {
    showUnsent('Nothing has been sent, because this form isn’t connected to an inbox yet. Your message is ready.');
    return;
  }
  closeUnsent();
  const data = new FormData(form);
  result.textContent = 'Sending…';
  result.scrollIntoView({ block: 'nearest' });
  // Never erase a new edit made while the request or spinner was pending.
  let edited = false;
  const markEdited = () => { edited = true; };
  form.addEventListener('input', markEdited);
  const outcome = await deliver(data);
  form.removeEventListener('input', markEdited);
  if (outcome === 'sent') {
    if (!edited) {
      form.reset();
      syncMeeting();
      keepDraft('');
    }
    send.dataset.state = 'done';
    doneReset = setTimeout(resetSend, ms('--loading-btn-hold', 1100));
    const confirmation = data.has('meeting')
      ? 'Sent, with your request for a meeting. Thank you for writing to us.'
      : 'Sent. Thank you for writing to us.';
    result.textContent = edited ? `${confirmation} Your later edits are still here and haven’t been sent.` : confirmation;
    result.scrollIntoView({ block: 'nearest' });
  } else {
    resetSend();
    // Without an answer, the message may still have arrived. Don't say it didn't.
    showUnsent(outcome === 'refused'
      ? 'Your message didn’t send. Try again in a minute.'
      : 'We couldn’t confirm that your message was sent.');
  }
});

copyButton.addEventListener('click', async () => {
  const text = copy.value;
  resetCopy();
  // Replace a previous result so copying the same message again is announced.
  if (result.textContent !== unsentNotice) result.textContent = unsentNotice;
  try {
    await navigator.clipboard.writeText(text);
    if (unsent.inert || copy.value !== text) return;
    copyButton.dataset.state = 'copied';
    copyReset = setTimeout(resetCopy, ms('--copy-revert', 1500));
    result.textContent = `Copied. ${unsentNotice}`;
  } catch {
    if (unsent.inert || copy.value !== text) return;
    copy.select();
    result.textContent = `Your browser blocked copying. The message is selected, so you can copy it yourself. ${unsentNotice}`;
  }
});
