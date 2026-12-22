// The page reads without this script, and the form still opens an email with
// the answers in it. With it, the form checks the answers, sends them without
// leaving the page, and says plainly when nothing was sent.

const form = document.querySelector('.contact-form');
const result = form.querySelector('.result');
const unsent = form.querySelector('.unsent');
const copy = form.querySelector('#copy');
const when = form.querySelector('#when');
const send = form.querySelector('[type=submit]');
const { message, role, name, email, meeting } = form.elements;
const contactEmail = document.querySelector('#contact-email');
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

form.noValidate = true;
form.querySelector('#zone').textContent = `Your time zone, ${zone}, is sent with your message.`;

function syncMeeting() {
  when.hidden = !meeting.checked;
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

// Suggest a role only if the browser hasn't already restored the visitor's choice.
const audience = new URLSearchParams(location.search).get('role');
if (!role.value && (audience === 'educator' || audience === 'employer')) role.value = `an ${audience}`;

/** Shows or clears one field's error. Returns whether the field is fine. */
function check(field) {
  const holder = field.type === 'radio' ? field.closest('fieldset') : field;
  const ok = field.validity.valid && (field.type === 'radio' || !field.required || field.value.trim() !== '');
  if (ok) holder.removeAttribute('aria-invalid');
  else holder.setAttribute('aria-invalid', 'true');
  document.getElementById(holder.getAttribute('aria-describedby')).textContent = ok ? '' : field.dataset.error;
  return ok;
}

const checked = [message, role[0], name, email];
form.addEventListener('input', ({ target }) => {
  const field = target.type === 'radio' ? role[0] : target;
  const holder = field.type === 'radio' ? field.closest('fieldset') : field;
  if (holder.hasAttribute('aria-invalid')) check(field);
  if (!unsent.hidden) updateUnsent();
});

/** The answers as a message a person can read. */
function asText(data) {
  const lines = [data.get('message').trim(), '', `${data.get('name')}, ${data.get('email')}`, `I’m ${data.get('role')}.`];
  if (data.get('organization')) lines.push(`Organization: ${data.get('organization')}`);
  if (data.get('meeting')) lines.push(`I’d like a meeting. ${data.get('times') || 'Any time'} (${zone})`);
  return lines.join('\n');
}

let unsentNotice;
function updateUnsent() {
  const text = asText(new FormData(form));
  // Clear a previous “Copied” message without announcing every keystroke.
  if (result.textContent !== unsentNotice) result.textContent = unsentNotice;
  copy.value = text;
  unsent.querySelector('[data-mail]').href = `${contactEmail.href}?subject=${encodeURIComponent('About plato')}&body=${encodeURIComponent(text)}`;
  copy.style.height = 'auto';
  copy.style.height = `${copy.scrollHeight + 4}px`;
}

function showUnsent(why) {
  unsentNotice = `${why} You can email it to ${contactEmail.textContent}, or copy it.`;
  unsent.hidden = false;
  updateUnsent();
  unsent.scrollIntoView({ block: 'nearest' });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const wrong = checked.filter((field) => !check(field));
  if (wrong.length) {
    // On its own, focus() leaves the label off the screen in Safari.
    wrong[0].focus({ preventScroll: true });
    wrong[0].closest('.field').scrollIntoView({ block: 'nearest' });
    return;
  }

  unsent.hidden = true;
  result.textContent = '';

  if (!form.action.startsWith('https:')) {
    showUnsent('Nothing has been sent, because this form isn’t connected to an inbox yet. Your message is ready.');
    return;
  }
  const data = new FormData(form);
  send.disabled = true;
  result.textContent = 'Sending…';
  try {
    const response = await fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`${response.status}`);
    form.reset();
    syncMeeting();
    result.textContent = data.has('meeting')
      ? 'Sent, with your request for a meeting. Thank you for writing to us.'
      : 'Sent. Thank you for writing to us.';
  } catch {
    showUnsent('Your message didn’t send. Try again in a minute.');
  } finally {
    send.disabled = false;
  }
});

unsent.querySelector('[data-copy]').addEventListener('click', async () => {
  copy.select();
  try {
    await navigator.clipboard.writeText(copy.value);
    result.textContent = 'Copied.';
  } catch {
    result.textContent = 'Your browser blocked copying. The message is selected, so you can copy it yourself.';
  }
});
