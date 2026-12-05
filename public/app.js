const $ = id => document.getElementById(id);
const modal = $('modal');
const modalPanel = modal.querySelector('.modal-panel');
let activeFilter = 'all';
let returnFocusTo = null;

function updateServices() {
  const query = $('search').value.trim().toLocaleLowerCase();
  const cards = [...document.querySelectorAll('.service-card')];
  let visibleCount = 0;

  cards.forEach(card => {
    const matches = (activeFilter === 'all' || card.dataset.cat === activeFilter)
      && card.dataset.search.includes(query);
    card.hidden = !matches;
    if (matches) visibleCount += 1;
  });

  $('result-count').textContent = `${visibleCount} ${visibleCount === 1 ? 'service' : 'services'}`;
  $('empty-state').hidden = visibleCount > 0;
}

$('search').addEventListener('input', updateServices);
document.querySelectorAll('.filter-button').forEach(button => {
  button.addEventListener('click', () => {
    const selected = document.querySelector('.filter-button.active');
    selected.classList.remove('active');
    selected.setAttribute('aria-pressed', 'false');
    button.classList.add('active');
    button.setAttribute('aria-pressed', 'true');
    activeFilter = button.dataset.filter;
    updateServices();
  });
});

document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
    && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $('search').focus();
  }
});

function readChecklist(id) {
  try {
    const saved = JSON.parse(localStorage.getItem(`sahayak-checklist-${id}`) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveChecklist(id, checked) {
  try {
    localStorage.setItem(`sahayak-checklist-${id}`, JSON.stringify(checked));
  } catch {
    // Keep the checklist usable for this visit if browser storage is unavailable.
  }
}

function makeModalHeading(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function updateProgress(task, checked) {
  const count = checked.length;
  const total = task.docs.length;
  $('check-count').textContent = `${count} of ${total} ready`;
  $('check-progress').style.width = `${total ? count / total * 100 : 0}%`;
  $('check-progress').setAttribute('aria-valuenow', String(count));
}

function openTask(id, trigger) {
  const task = window.TASKS.find(item => item.id === id);
  if (!task) return;

  const checked = [...new Set(readChecklist(id).filter(index =>
    Number.isInteger(index) && index >= 0 && index < task.docs.length))];
  const content = $('modalbody');
  content.replaceChildren();
  content.append(
    makeModalHeading('p', 'modal-kicker', task.category),
    makeModalHeading('h2', 'modal-title', task.title),
    makeModalHeading('p', 'modal-meta', `${task.agency} · ${task.time}`),
    makeModalHeading('h3', 'modal-section-title', 'What to bring')
  );

  const progress = document.createElement('div');
  progress.className = 'checklist-progress';
  progress.setAttribute('aria-live', 'polite');
  const count = document.createElement('span');
  count.id = 'check-count';
  const track = document.createElement('div');
  track.className = 'check-progress-track';
  const bar = document.createElement('i');
  bar.id = 'check-progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Documents checked');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(task.docs.length));
  track.append(bar);
  progress.append(count, track);
  content.append(progress);

  const list = document.createElement('ul');
  list.className = 'document-list';
  task.docs.forEach((documentText, index) => {
    const item = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'document-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked.includes(index);
    input.setAttribute('aria-label', documentText);
    const mark = makeModalHeading('span', 'checkmark', input.checked ? '✓' : '');
    mark.setAttribute('aria-hidden', 'true');
    const text = makeModalHeading('span', '', documentText);
    input.addEventListener('change', () => {
      const position = checked.indexOf(index);
      if (input.checked && position === -1) checked.push(index);
      else if (!input.checked && position !== -1) checked.splice(position, 1);
      mark.textContent = input.checked ? '✓' : '';
      saveChecklist(id, checked);
      updateProgress(task, checked);
    });
    label.append(input, mark, text);
    item.append(label);
    list.append(item);
  });
  content.append(list, makeModalHeading('h3', 'modal-section-title', 'Getting started'));

  const steps = document.createElement('ol');
  steps.className = 'step-list';
  task.steps.forEach(step => steps.append(makeModalHeading('li', '', step)));
  content.append(steps);

  const notice = makeModalHeading('p', 'modal-notice',
    'Requirements can vary. Confirm the latest details with the relevant office before your visit.');
  content.append(notice);
  updateProgress(task, checked);

  returnFocusTo = trigger || document.activeElement;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  modal.querySelector('.modal-close').focus();
}

function closeTask() {
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  if (returnFocusTo && document.contains(returnFocusTo)) returnFocusTo.focus();
}

document.querySelectorAll('.service-link').forEach(button => {
  button.addEventListener('click', () => openTask(button.dataset.taskId, button));
});
modal.querySelector('.modal-close').addEventListener('click', closeTask);
modal.querySelector('.modal-backdrop').addEventListener('click', closeTask);
document.addEventListener('keydown', event => {
  if (modal.hidden) return;
  if (event.key === 'Escape') {
    closeTask();
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = [...modalPanel.querySelectorAll('button, input')]
    .filter(element => !element.disabled);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

async function generateDraft(event) {
  event.preventDefault();
  const form = $('draft-form');
  if (!form.reportValidity()) return;

  const button = $('generate');
  const result = $('result');
  const payload = Object.fromEntries(['recipient', 'subject', 'facts', 'name', 'case']
    .map(key => [key, $(key).value.trim()]));
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Preparing your draft…';
  result.hidden = false;
  result.removeAttribute('data-error');
  result.textContent = 'The draft is being prepared. This may take a moment.';

  try {
    const response = await fetch('/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `The request failed (${response.status}).`);
    if (typeof data.draft !== 'string' || !data.draft.trim()) {
      throw new Error('The letter service returned an empty draft. Please try again.');
    }

    result.textContent = '';
    const draft = makeModalHeading('p', 'draft-text', data.draft);
    const copy = document.createElement('button');
    copy.className = 'copy-button';
    copy.type = 'button';
    copy.textContent = 'Copy draft';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(data.draft);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Select and copy the draft above';
      }
    });
    result.append(draft, copy);
  } catch (error) {
    result.dataset.error = 'true';
    result.textContent = error.message || 'The letter service could not be reached. Check your connection and try again.';
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = 'Prepare my draft';
  }
}

$('draft-form').addEventListener('submit', generateDraft);
