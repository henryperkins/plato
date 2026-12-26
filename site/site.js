// A mailto action prepares a draft. Only a connected HTTPS inbox can confirm a send.

const form = document.querySelector('.contact-form');
const result = form.querySelector('.result');
const unsent = form.querySelector('.unsent');
const mail = unsent.querySelector('[data-mail]');
const copy = form.querySelector('#copy');
const copyButton = form.querySelector('[data-copy]');
const copyResult = form.querySelector('.copy-result');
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
form.querySelector('#zone').textContent = `Your request will include your time zone, ${zone}.`;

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
// Only the message persists in this tab. Opening a mail app does not confirm delivery.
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

function valid(field) {
  return field.validity.valid && (field.type === 'radio' || !field.required || field.value.trim() !== '');
}

/** Shows or clears one field's error. Returns whether the field is fine. */
function check(field) {
  const holder = field.type === 'radio' ? field.closest('fieldset') : field;
  const wrap = field.closest('.t-input-wrap');
  const ok = valid(field);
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
  if (data.get('meeting')) {
    const times = data.get('times')?.trim();
    lines.push(`I’d like a meeting.${times ? ' ' + times : ''} (${zone})`);
  }
  return lines.join('\n');
}

let unsentNotice, hidePanel, copyReset;

function resetCopy() {
  clearTimeout(copyReset);
  copyButton.dataset.state = 'idle';
  copyResult.textContent = '';
}

// The draft is hidden on load. Check browser support independently of its layout.
const sizesToContent = CSS.supports('field-sizing', 'content');

function fitCopy() {
  if (sizesToContent) return;
  copy.style.height = 'auto';
  copy.style.height = `${copy.scrollHeight + 4}px`;
}

// The label spans the same grid column and changes height with text settings.
// Watching it avoids a resize loop when we adjust the draft's own height.
if (!sizesToContent) {
  new ResizeObserver(() => {
    requestAnimationFrame(() => {
      if (unsent.dataset.open === 'true') fitCopy();
    });
  }).observe(copy.labels[0]);
}

function updateUnsent() {
  const text = asText(new FormData(form));
  const ready = checked.every(valid);
  const notice = ready
    ? `${unsentNotice} You can email it to ${contactEmail.textContent}, or copy it.`
    : `${unsentNotice} Check your answers before opening the email.`;
  // Preserve the text for recovery even while an edit makes the draft invalid.
  resetCopy();
  if (result.textContent !== notice) result.textContent = notice;
  copy.value = text;
  mail.hidden = !ready;
  if (ready) mail.href = `${contactEmail.href}?subject=${encodeURIComponent('About plato')}&body=${encodeURIComponent(text)}`;
  else mail.removeAttribute('href');
  fitCopy();
}

function showUnsent(why) {
  clearTimeout(hidePanel);
  unsentNotice = why;
  unsent.hidden = false;
  unsent.inert = false;
  updateUnsent();
  unsent.dataset.open = 'true';
  // Keep the keyboard's current stop visible. Tab goes straight to the mail link.
  const start = document.activeElement === send ? send : result;
  start.scrollIntoView({ block: 'start' });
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

function validate() {
  const wrong = checked.filter((field) => !check(field));
  if (wrong.length) {
    if (unsent.dataset.open === 'true') updateUnsent();
    focusError(wrong[0]);
    return false;
  }
  return true;
}

// Check the live values again in case a field changed without an input event.
mail.addEventListener('click', (event) => {
  if (!validate()) event.preventDefault();
  else updateUnsent();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  resetSend();
  if (!validate()) return;

  if (!form.action.startsWith('https:')) {
    // Enter in a text field submits without moving focus to the button.
    if (form.contains(document.activeElement)) send.focus({ preventScroll: true });
    showUnsent('Nothing has been sent.');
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
  try {
    await navigator.clipboard.writeText(text);
    if (unsent.inert || copy.value !== text) return;
    copyButton.dataset.state = 'copied';
    copyReset = setTimeout(() => { copyButton.dataset.state = 'idle'; }, ms('--copy-revert', 1500));
    copyResult.textContent = 'Copied.';
    copyResult.scrollIntoView({ block: 'nearest' });
  } catch {
    if (unsent.inert || copy.value !== text) return;
    copyResult.textContent = 'Your browser blocked copying. Copy the selected text below.';
    copy.select();
    copyResult.scrollIntoView({ block: 'start' });
  }
});
