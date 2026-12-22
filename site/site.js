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
const EMAIL = '1111@philosophers.group';
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

form.noValidate = true;
when.hidden = !meeting.checked;
form.querySelector('#zone').textContent = `Your time zone, ${zone}, is sent with your message.`;
meeting.addEventListener('change', () => { when.hidden = !meeting.checked; });

// "Talk to us about teaching" already says who is asking.
for (const link of document.querySelectorAll('[data-role]')) {
  link.addEventListener('click', () => {
    form.querySelector(`[name=role][value="${link.dataset.role}"]`).checked = true;
    check(role[0]);
  });
}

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
});

/** The answers as a message a person can read. */
function asText(data) {
  const lines = [data.get('message').trim(), '', `${data.get('name')}, ${data.get('email')}`, `I’m ${data.get('role')}.`];
  if (data.get('organization')) lines.push(`Organization: ${data.get('organization')}`);
  if (data.get('meeting')) lines.push(`I’d like a meeting. ${data.get('times') || 'Any time'} (${zone})`);
  return lines.join('\n');
}

function showUnsent(why, data) {
  const text = asText(data);
  result.textContent = `${why} You can email it to ${EMAIL}, or copy it.`;
  copy.value = text;
  unsent.querySelector('[data-mail]').href = `mailto:${EMAIL}?subject=${encodeURIComponent('About plato')}&body=${encodeURIComponent(text)}`;
  unsent.hidden = false;
  copy.style.height = 'auto';
  copy.style.height = `${copy.scrollHeight + 4}px`;
  unsent.scrollIntoView({ block: 'nearest' });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const wrong = checked.filter((field) => !check(field));
  if (wrong.length) { wrong[0].focus(); return; }

  const data = new FormData(form);
  if (!meeting.checked) data.delete('times');
  else data.set('time_zone', zone);
  unsent.hidden = true;
  result.textContent = '';

  if (!form.action.startsWith('https:')) {
    showUnsent('Nothing has been sent, because this form isn’t connected to an inbox yet. Your message is ready.', data);
    return;
  }
  send.disabled = true;
  result.textContent = 'Sending…';
  try {
    const response = await fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`${response.status}`);
    form.reset();
    when.hidden = true;
    result.textContent = data.has('meeting')
      ? 'Sent, with your request for a meeting. Thank you for writing to us.'
      : 'Sent. Thank you for writing to us.';
  } catch {
    showUnsent('Your message didn’t send. Try again in a minute.', data);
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
