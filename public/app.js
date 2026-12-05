const $ = id => document.getElementById(id);

const checklistStyles = document.createElement('style');
checklistStyles.textContent = `
  .checklist-progress{display:flex;align-items:center;gap:12px;margin:0 0 10px;font-size:9px;color:#6b6b73}
  .check-progress-track{height:5px;flex:1;background:#eceef3;border-radius:9px;overflow:hidden}
  #check-progress{display:block;height:100%;width:0;background:#3473ed;border-radius:9px;transition:width .18s ease}
  .panel .document-list{list-style:none;padding:0;margin:0}
  .panel .document-list li{padding:0}
  .document-check{width:100%;display:flex;align-items:flex-start;gap:10px;text-align:left;padding:10px 3px;border:0;background:transparent;color:#555;font:10px/1.6 'DM Sans',sans-serif;cursor:pointer}
  .document-check input{position:absolute;opacity:0;width:1px;height:1px}
  .document-check:hover{color:#222}
  .checkmark{width:16px;height:16px;flex:none;display:grid;place-items:center;border:1px solid #cfd0d5;border-radius:50%;color:#fff;font-size:10px;margin-top:1px}
  .document-check input:checked+.checkmark{background:#4b9b70;border-color:#4b9b70}
  .document-check input:focus-visible+.checkmark{outline:3px solid #3473ed55;outline-offset:2px}
  .document-check input:checked~span:last-child{color:#85858b;text-decoration:line-through;text-decoration-color:#b8b8bf}
`;
document.head.append(checklistStyles);

function updateClock() {
  $('clock').textContent = new Intl.DateTimeFormat('en-NP', {
    weekday: 'short', hour: 'numeric', minute: '2-digit'
  }).format(new Date());
}
updateClock();
setInterval(updateClock, 30000);

let filter = 'all';
function applyFilters() {
  const query = $('search').value.toLowerCase();
  document.querySelectorAll('.card').forEach(card => {
    card.hidden = !((filter === 'all' || card.dataset.cat === filter) && card.dataset.search.includes(query));
  });
}
$('search').addEventListener('input', applyFilters);
document.querySelectorAll('.filters button').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelector('.filters .active').classList.remove('active');
    button.classList.add('active');
    filter = button.dataset.filter;
    applyFilters();
  });
});

function readChecklist(id) {
  try { return JSON.parse(localStorage.getItem(`sahayak-checklist-${id}`) || '[]'); }
  catch { return []; }
}

function saveChecklist(id, checked) {
  try { localStorage.setItem(`sahayak-checklist-${id}`, JSON.stringify(checked)); }
  catch { /* Checklist still works for this visit if storage is unavailable. */ }
}

function updateProgress(task, checked) {
  const count = checked.length;
  const total = task.docs.length;
  $('check-count').textContent = `${count} of ${total} ready`;
  $('check-progress').style.width = `${total ? count / total * 100 : 0}%`;
  $('check-progress').setAttribute('aria-valuenow', String(count));
}

function openTask(id) {
  const task = TASKS.find(item => item.id === id);
  if (!task) return;
  const checked = readChecklist(id).filter(index => Number.isInteger(index) && index >= 0 && index < task.docs.length);
  const rows = task.docs.map((document, index) => `
    <li><label class="document-check">
      <input type="checkbox" data-document-index="${index}" ${checked.includes(index) ? 'checked' : ''}>
      <span class="checkmark" aria-hidden="true">${checked.includes(index) ? '✓' : ''}</span>
      <span>${document}</span></label></li>`).join('');
  $('modalbody').innerHTML = `
    <small class="kicker">${task.category.toUpperCase()}</small>
    <h2>${task.title}</h2><p>${task.agency} · ${task.time}</p>
    <h3>What to bring</h3>
    <div class="checklist-progress"><span id="check-count"></span><div class="check-progress-track"><i id="check-progress" role="progressbar" aria-label="Documents checked" aria-valuemin="0" aria-valuemax="${task.docs.length}" aria-valuenow="${checked.length}"></i></div></div>
    <ul class="document-list">${rows}</ul>
    <h3>Getting started</h3><ol>${task.steps.map(step => `<li>${step}</li>`).join('')}</ol>
    <p class="notice">Requirements can vary. Confirm the latest details with the relevant office before your visit.</p>`;
  updateProgress(task, checked);
  $('modalbody').querySelectorAll('.document-check input').forEach(input => {
    input.addEventListener('change', () => {
      const index = Number(input.dataset.documentIndex);
      const at = checked.indexOf(index);
      if (input.checked && at < 0) checked.push(index);
      else if (!input.checked && at >= 0) checked.splice(at, 1);
      input.nextElementSibling.textContent = input.checked ? '✓' : '';
      saveChecklist(id, checked);
      updateProgress(task, checked);
    });
  });
  $('modal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeTask() {
  $('modal').classList.remove('open');
  document.body.style.overflow = '';
}
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeTask(); });

async function generateDraft() {
  const button = $('generate');
  const result = $('result');
  result.hidden = false;
  result.textContent = '';
  const payload = Object.fromEntries(['recipient', 'subject', 'facts', 'name', 'case']
    .map(key => [key, $(key).value.trim()]));
  button.disabled = true;
  button.textContent = 'Writing your draft…';
  try {
    const response = await fetch('/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    const pre = document.createElement('pre');
    pre.textContent = data.draft;
    result.replaceChildren(pre);
    const copy = document.createElement('button');
    copy.textContent = 'Copy draft';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(data.draft);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Select and copy the draft above';
      }
    });
    result.append(copy);
  } catch (error) {
    result.textContent = error.message || 'Could not reach the letter service. Check your connection and try again.';
  } finally {
    button.disabled = false;
    button.textContent = 'Generate my draft　✦';
  }
}
