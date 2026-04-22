// ── Constants ────────────────────────────────────────────────────────────────
const COLORS = [
  '#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f',
  '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac',
  '#af7aa1', '#6b9ac4', '#d4a373', '#8ecae6', '#219ebc',
];

const STORAGE_KEY = 'projectCockpit_v2';

// ── State ────────────────────────────────────────────────────────────────────
// Top-level store: { activeProjectId, projects: { id: projectData, ... } }
let store = {
  activeProjectId: null,
  projects: {},
};

// Currently-displayed project (shortcut into store.projects[activeId])
let project = null;

// ── Helpers ──────────────────────────────────────────────────────────────────
function genId() {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function monthsBetween(start, end) {
  const months = [];
  const [sy, sm] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  let y = sy, m = sm;
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return months;
}

function formatMonth(m) {
  const [y, mo] = m.split('-');
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${names[parseInt(mo, 10) - 1]} ${y}`;
}

function getMonths() {
  if (!project || !project.startMonth || !project.endMonth) return [];
  return monthsBetween(project.startMonth, project.endMonth);
}

function personColor(index) {
  return COLORS[index % COLORS.length];
}

function defaultDateRange() {
  const now = new Date();
  const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const endDate = new Date(now);
  endDate.setMonth(endDate.getMonth() + 11);
  const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}`;
  return { start, end };
}

// ── Persistence ──────────────────────────────────────────────────────────────
const isDemo = new URLSearchParams(window.location.search).has('demo');

let saveTimer = null;
function saveStore() {
  if (isDemo) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch('/api/store', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(store),
    }).catch(err => console.warn('Save failed:', err));
  }, 300);
}

async function loadStore() {
  try {
    const res = await fetch('/api/store');
    const data = await res.json();
    if (data && data.projects) {
      store = data;
    }
  } catch (err) {
    console.warn('Load failed, starting with empty store:', err);
  }
}

// ── Project CRUD ─────────────────────────────────────────────────────────────
function createProject(name) {
  const id = genId();
  const { start, end } = defaultDateRange();
  store.projects[id] = {
    id,
    projectName: name || 'New Project',
    startMonth: start,
    endMonth: end,
    requiredFte: 3,
    persons: [],
    nextPersonId: 1,
  };
  store.activeProjectId = id;
  saveStore();
  return id;
}

function deleteProject(id) {
  delete store.projects[id];
  if (store.activeProjectId === id) {
    const ids = Object.keys(store.projects);
    store.activeProjectId = ids.length ? ids[0] : null;
  }
  saveStore();
}

function switchProject(id) {
  if (!store.projects[id]) return;
  store.activeProjectId = id;
  project = store.projects[id];
  saveStore();
  renderProjectView();
  renderSidebar();
}

// ── Sidebar ──────────────────────────────────────────────────────────────────
function renderSidebar() {
  const list = document.getElementById('project-list');
  list.innerHTML = '';

  const ids = Object.keys(store.projects);
  ids.forEach(id => {
    const p = store.projects[id];
    const li = document.createElement('li');
    li.className = 'project-item' + (id === store.activeProjectId ? ' active' : '');
    li.textContent = p.projectName || 'Untitled';
    li.addEventListener('click', () => switchProject(id));
    list.appendChild(li);
  });
}

// ── Project View ─────────────────────────────────────────────────────────────
function renderProjectView() {
  const emptyState = document.getElementById('empty-state');
  const projectView = document.getElementById('project-view');

  if (!store.activeProjectId || !store.projects[store.activeProjectId]) {
    project = null;
    emptyState.style.display = '';
    projectView.style.display = 'none';
    document.getElementById('page-title').textContent = 'Select a project';
    return;
  }

  project = store.projects[store.activeProjectId];
  emptyState.style.display = 'none';
  projectView.style.display = '';
  document.getElementById('page-title').textContent = project.projectName;

  // Sync form fields
  document.getElementById('project-name').value = project.projectName;
  document.getElementById('start-month').value = project.startMonth;
  document.getElementById('end-month').value = project.endMonth;
  document.getElementById('required-fte').value = project.requiredFte;

  renderTable();
  renderChart();
}

// ── Allocation Table ─────────────────────────────────────────────────────────
function renderTable() {
  if (!project) return;
  const months = getMonths();
  const headerRow = document.getElementById('table-header');
  const tbody = document.getElementById('table-body');

  headerRow.innerHTML = '<th class="sticky-col">Person</th>';
  months.forEach(m => {
    const th = document.createElement('th');
    th.textContent = formatMonth(m);
    headerRow.appendChild(th);
  });
  const actionsTh = document.createElement('th');
  actionsTh.className = 'actions-col';
  headerRow.appendChild(actionsTh);

  tbody.innerHTML = '';
  project.persons.forEach((person, pIdx) => {
    const tr = document.createElement('tr');

    // Name cell
    const nameTd = document.createElement('td');
    nameTd.className = 'sticky-col person-name-cell';
    const colorDot = document.createElement('span');
    colorDot.className = 'color-dot';
    colorDot.style.backgroundColor = personColor(pIdx);
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'name-input';
    nameInput.value = person.name;
    nameInput.placeholder = 'Name';
    nameInput.addEventListener('change', () => {
      person.name = nameInput.value;
      saveStore();
      renderChart();
    });
    nameTd.appendChild(colorDot);
    nameTd.appendChild(nameInput);
    tr.appendChild(nameTd);

    // Month cells
    months.forEach(m => {
      const td = document.createElement('td');
      td.className = 'alloc-cell';
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'alloc-input';
      input.min = 0;
      input.max = 100;
      input.step = 5;
      input.value = person.allocations[m] ?? 0;

      const updateCell = () => {
        let val = parseInt(input.value, 10);
        if (isNaN(val)) val = 0;
        val = Math.max(0, Math.min(100, val));
        input.value = val;
        person.allocations[m] = val;
        td.style.background = `linear-gradient(to right, ${personColor(pIdx)}22 ${val}%, transparent ${val}%)`;
        saveStore();
        renderChart();
      };
      input.addEventListener('change', updateCell);

      const pct = person.allocations[m] ?? 0;
      td.style.background = `linear-gradient(to right, ${personColor(pIdx)}22 ${pct}%, transparent ${pct}%)`;

      const suffix = document.createElement('span');
      suffix.className = 'pct-suffix';
      suffix.textContent = '%';
      td.appendChild(input);
      td.appendChild(suffix);
      tr.appendChild(td);
    });

    // Delete button
    const delTd = document.createElement('td');
    delTd.className = 'actions-col';
    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.textContent = '\u00d7';
    delBtn.title = 'Remove person';
    delBtn.addEventListener('click', () => {
      project.persons = project.persons.filter(p => p.id !== person.id);
      saveStore();
      renderTable();
      renderChart();
    });
    delTd.appendChild(delBtn);
    tr.appendChild(delTd);

    tbody.appendChild(tr);
  });
}

// ── Chart ────────────────────────────────────────────────────────────────────
let chartInstance = null;

function renderChart() {
  if (!project) return;
  const months = getMonths();
  const canvas = document.getElementById('saturation-chart');
  const ctx = canvas.getContext('2d');

  if (chartInstance) chartInstance.destroy();

  const datasets = project.persons.map((person, idx) => ({
    label: person.name || `Person ${person.id}`,
    data: months.map(m => (person.allocations[m] ?? 0) / 100),
    backgroundColor: personColor(idx),
    borderColor: personColor(idx),
    borderWidth: 1,
  }));

  const totalFte = months.map(m =>
    project.persons.reduce((sum, p) => sum + (p.allocations[m] ?? 0) / 100, 0)
  );

  datasets.push({
    label: `Required (${project.requiredFte} FTE)`,
    data: months.map(() => project.requiredFte),
    type: 'line',
    borderColor: '#e15759',
    borderWidth: 2,
    borderDash: [6, 3],
    pointRadius: 0,
    fill: false,
    order: -1,
  });

  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: { labels: months.map(formatMonth), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            label(ctx) {
              if (ctx.dataset.type === 'line') return ctx.dataset.label;
              const pct = (ctx.parsed.y * 100).toFixed(0);
              return `${ctx.dataset.label}: ${pct}% (${ctx.parsed.y.toFixed(2)} FTE)`;
            },
            footer(items) {
              const total = items
                .filter(i => i.dataset.type !== 'line')
                .reduce((s, i) => s + i.parsed.y, 0);
              const sat = project.requiredFte > 0
                ? ((total / project.requiredFte) * 100).toFixed(0) : '—';
              return `Total: ${total.toFixed(2)} FTE — Saturation: ${sat}%`;
            },
          },
        },
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 16 },
        },
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: {
          stacked: true,
          beginAtZero: true,
          title: { display: true, text: 'FTE' },
          ticks: { callback: v => v.toFixed(1) },
        },
      },
    },
  });

  renderSummary(months, totalFte);
}

function renderSummary(months, totalFte) {
  const container = document.getElementById('saturation-summary');
  container.innerHTML = '';

  if (months.length === 0) {
    container.innerHTML = '<p class="hint">Set a start and end month to begin.</p>';
    return;
  }

  const avgFte = totalFte.reduce((a, b) => a + b, 0) / totalFte.length;
  const req = project.requiredFte;
  const avgSat = req > 0 ? (avgFte / req) * 100 : 0;
  const minSat = req > 0 ? (Math.min(...totalFte) / req) * 100 : 0;
  const maxSat = req > 0 ? (Math.max(...totalFte) / req) * 100 : 0;

  function badge(label, value, unit = '%') {
    const cls = value >= 100 ? 'good' : value >= 70 ? 'warn' : 'bad';
    const div = document.createElement('div');
    div.className = `summary-badge ${cls}`;
    div.innerHTML = `<span class="badge-value">${value.toFixed(0)}${unit}</span><span class="badge-label">${label}</span>`;
    return div;
  }

  container.appendChild(badge('Avg Saturation', avgSat));
  container.appendChild(badge('Min Saturation', minSat));
  container.appendChild(badge('Max Saturation', maxSat));
  container.appendChild(badge('Avg FTE', avgFte, ''));
}

// ── Person management ────────────────────────────────────────────────────────
function addPerson() {
  if (!project) return;
  const months = getMonths();
  const person = { id: project.nextPersonId++, name: '', allocations: {} };
  months.forEach(m => person.allocations[m] = 0);
  project.persons.push(person);
  saveStore();
  renderTable();
  renderChart();

  const rows = document.querySelectorAll('#table-body tr');
  const lastRow = rows[rows.length - 1];
  if (lastRow) lastRow.querySelector('.name-input').focus();
}

// ── Demo seeding ─────────────────────────────────────────────────────────────
function seedDemoProjects() {
  const { start, end } = defaultDateRange();
  const months = monthsBetween(start, end);

  // Project 1
  const id1 = genId();
  const persons1 = [
    { name: 'Alice (Lead)',     profile: [100,100,100,100,100, 80, 80, 80, 80, 60, 50, 40] },
    { name: 'Bob',              profile: [ 50, 80,100,100,100,100,100,100, 80, 60, 40,  0] },
    { name: 'Charlie',          profile: [  0,  0, 30, 50, 80, 80,100,100,100,100, 80, 60] },
    { name: 'Diana',            profile: [ 20, 40, 60, 60, 60, 60, 60, 60, 40, 20,  0,  0] },
    { name: 'Eve (Contractor)', profile: [  0,  0,  0,  0, 50, 80, 80, 80, 80, 80, 80, 80] },
    { name: 'Frank',            profile: [ 30, 30, 30, 30, 30, 30,  0,  0,  0,  0,  0,  0] },
  ].map((d, i) => {
    const allocs = {};
    months.forEach((m, j) => allocs[m] = d.profile[j] ?? 0);
    return { id: i + 1, name: d.name, allocations: allocs };
  });

  store.projects[id1] = {
    id: id1,
    projectName: 'Cloud Migration Platform',
    startMonth: start,
    endMonth: end,
    requiredFte: 4,
    persons: persons1,
    nextPersonId: persons1.length + 1,
  };

  // Project 2
  const id2 = genId();
  const persons2 = [
    { name: 'Grace',  profile: [100,100,100,100, 80, 80, 60, 60, 40, 40, 20,  0] },
    { name: 'Hank',   profile: [ 50, 50, 80, 80,100,100,100,100, 80, 60, 40, 20] },
    { name: 'Ivy',    profile: [  0, 20, 40, 60, 60, 80, 80, 80, 80, 60, 40, 20] },
  ].map((d, i) => {
    const allocs = {};
    months.forEach((m, j) => allocs[m] = d.profile[j] ?? 0);
    return { id: i + 1, name: d.name, allocations: allocs };
  });

  store.projects[id2] = {
    id: id2,
    projectName: 'Mobile App Redesign',
    startMonth: start,
    endMonth: end,
    requiredFte: 2.5,
    persons: persons2,
    nextPersonId: persons2.length + 1,
  };

  store.activeProjectId = id1;
}

// ── Event Wiring ─────────────────────────────────────────────────────────────
async function init() {
  if (isDemo) {
    seedDemoProjects();
  } else {
    await loadStore();
  }

  // Settings inputs
  document.getElementById('project-name').addEventListener('change', e => {
    if (!project) return;
    project.projectName = e.target.value;
    document.getElementById('page-title').textContent = project.projectName;
    saveStore();
    renderSidebar();
  });
  document.getElementById('start-month').addEventListener('change', e => {
    if (!project) return;
    project.startMonth = e.target.value;
    saveStore();
    renderTable();
    renderChart();
  });
  document.getElementById('end-month').addEventListener('change', e => {
    if (!project) return;
    project.endMonth = e.target.value;
    saveStore();
    renderTable();
    renderChart();
  });
  document.getElementById('required-fte').addEventListener('change', e => {
    if (!project) return;
    project.requiredFte = parseFloat(e.target.value) || 0;
    saveStore();
    renderChart();
  });

  document.getElementById('add-person-btn').addEventListener('click', addPerson);

  document.getElementById('add-project-btn').addEventListener('click', () => {
    const id = createProject();
    switchProject(id);
  });

  document.getElementById('delete-project-btn').addEventListener('click', () => {
    if (!project) return;
    if (!confirm(`Delete "${project.projectName}"?`)) return;
    deleteProject(project.id);
    renderSidebar();
    renderProjectView();
  });

  // Sidebar toggle for mobile
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  renderSidebar();
  renderProjectView();
}

document.addEventListener('DOMContentLoaded', init);
