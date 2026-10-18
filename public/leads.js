// Leads: potential customers. Self-contained; relies on escapeHtml() and
// loadDashboard() from app.js. Dates are plain YYYY-MM-DD strings and "today"
// is the browser's LOCAL date (never toISOString, which is UTC).
(function () {
  const $ = (id) => document.getElementById(id);

  const STATUS_LABELS = {
    prospect: 'Prospect',
    contacted: 'Contacted',
    meeting_scheduled: 'Meeting scheduled',
    customer: 'Customer',
    not_interested: 'Not interested',
  };
  const ACTIVE = ['prospect', 'contacted', 'meeting_scheduled'];

  const state = { leads: [], filter: 'active', query: '', editingId: null, deleteArmed: false, loaded: false };

  // ---------- dates ----------
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function nice(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  function niceTime(t) {
    const [h, m] = t.split(':').map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  // ---------- api ----------
  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { window.location.href = '/login.html'; throw new Error('Please log in again.'); }
    let json = {};
    try { json = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) throw new Error(json.error || `Something went wrong (${res.status}).`);
    return json;
  }

  async function load() {
    const box = $('leadsLoadError');
    try {
      const data = await api('GET', '/api/leads');
      state.leads = data.leads;
      state.loaded = true;
      box.classList.add('hidden');
    } catch (e) {
      box.textContent = e.message;
      box.classList.remove('hidden');
    }
    render();
  }

  // ---------- sections ----------
  function showSection(name) {
    $('dashboardView').classList.toggle('hidden', name !== 'projects');
    $('leadsView').classList.toggle('hidden', name !== 'leads');
    $('projectDetailView').classList.add('hidden');
    if (name === 'leads') load();
    else if (typeof loadDashboard === 'function') loadDashboard();
  }

  // ---------- derived ----------
  function isOverdue(l) {
    return ACTIVE.includes(l.status) && l.next_follow_up && l.next_follow_up < today();
  }

  function visible() {
    const q = state.query.trim().toLowerCase();
    let list = state.leads.filter((l) => {
      if (state.filter === 'active' && !ACTIVE.includes(l.status)) return false;
      if (state.filter !== 'active' && state.filter !== 'all' && l.status !== state.filter) return false;
      if (!q) return true;
      return [l.name, l.company, l.phone, l.email, l.source, l.notes].some((v) => v && v.toLowerCase().includes(q));
    });
    // Follow-ups first, earliest (i.e. most overdue) at the top; the rest by last edit.
    list = list.slice().sort((a, b) => {
      if (a.next_follow_up && b.next_follow_up) return a.next_follow_up < b.next_follow_up ? -1 : a.next_follow_up > b.next_follow_up ? 1 : 0;
      if (a.next_follow_up) return -1;
      if (b.next_follow_up) return 1;
      return a.updated_at < b.updated_at ? 1 : -1;
    });
    return list;
  }

  // ---------- render ----------
  function render() {
    renderBadge();
    renderFilters();
    renderList();
  }

  function renderBadge() {
    const n = state.leads.filter(isOverdue).length;
    for (const id of ['leadsBadgeProjects', 'leadsBadgeLeads']) {
      const el = $(id);
      if (!el) continue;
      el.textContent = n;
      el.classList.toggle('hidden', n === 0);
      el.title = `${n} overdue follow-up${n === 1 ? '' : 's'}`;
    }
  }

  function renderFilters() {
    const count = (f) => state.leads.filter((l) => (f === 'active' ? ACTIVE.includes(l.status) : f === 'all' ? true : l.status === f)).length;
    const defs = [['active', 'Active'], ['prospect', 'Prospect'], ['contacted', 'Contacted'], ['meeting_scheduled', 'Meeting'], ['customer', 'Customer'], ['not_interested', 'Not interested'], ['all', 'All']];
    $('leadFilters').innerHTML = defs.map(([k, label]) =>
      `<button type="button" class="lead-chip${state.filter === k ? ' on' : ''}" data-filter="${k}">${label} (${count(k)})</button>`).join('');
  }

  function dueHtml(l) {
    if (!l.next_follow_up) return '';
    const t = today();
    let cls = '', text = `Follow up ${nice(l.next_follow_up)}`;
    if (ACTIVE.includes(l.status)) {
      if (l.next_follow_up < t) { cls = 'due-overdue'; text = `Overdue: follow up ${nice(l.next_follow_up)}`; }
      else if (l.next_follow_up === t) { cls = 'due-today'; text = 'Follow up today'; }
    }
    return `<span class="${cls}">${escapeHtml(text)}</span>`;
  }

  function renderList() {
    const list = visible();
    const el = $('leadList');
    const empty = $('leadsEmpty');

    if (list.length === 0) {
      el.innerHTML = '';
      empty.textContent = state.leads.length === 0
        ? 'No leads yet. Tap + New Lead to add your first one.'
        : 'No leads match this filter or search.';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    el.innerHTML = list.map((l) => {
      const bits = [];
      if (l.phone) bits.push(`<a href="tel:${escapeHtml(l.phone.replace(/[^\d+]/g, ''))}" data-link>${escapeHtml(l.phone)}</a>`);
      if (l.email) bits.push(`<a href="mailto:${escapeHtml(l.email)}" data-link>${escapeHtml(l.email)}</a>`);
      if (l.source) bits.push(`<span>Source: ${escapeHtml(l.source)}</span>`);
      if (l.last_contacted) bits.push(`<span>Last contacted ${escapeHtml(nice(l.last_contacted))}</span>`);
      else if (l.status === 'prospect') bits.push('<span>Not contacted yet</span>');
      const due = dueHtml(l);
      if (due) bits.push(due);
      if (l.meeting_date) {
        const when = nice(l.meeting_date) + (l.meeting_time ? `, ${niceTime(l.meeting_time)}` : '');
        bits.push(`<span class="${l.meeting_date === today() ? 'due-today' : ''}">Meeting ${escapeHtml(when)}</span>`);
      }
      return `<div class="project-card lead-card" data-id="${l.id}">
        <div class="lead-top">
          <div>
            <div class="lead-name">${escapeHtml(l.name)}</div>
            ${l.company ? `<div class="lead-company">${escapeHtml(l.company)}</div>` : ''}
          </div>
          <span class="lead-status s-${escapeHtml(l.status)}">${escapeHtml(STATUS_LABELS[l.status] || l.status)}</span>
        </div>
        ${bits.length ? `<div class="lead-meta">${bits.join('')}</div>` : ''}
        ${l.notes ? `<div class="lead-notes-preview">${escapeHtml(l.notes)}</div>` : ''}
      </div>`;
    }).join('');
  }

  // ---------- modal ----------
  function setErr(msg) {
    const el = $('leadFormError');
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  }

  function openModal(lead) {
    state.editingId = lead ? lead.id : null;
    resetDeleteBtn();
    $('leadModalTitle').textContent = lead ? 'Edit Lead' : 'New Lead';
    $('lfStatus').innerHTML = Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    const set = (id, v) => { $(id).value = v == null ? '' : v; };
    set('lfName', lead && lead.name); set('lfCompany', lead && lead.company);
    set('lfPhone', lead && lead.phone); set('lfEmail', lead && lead.email);
    set('lfSource', lead && lead.source); set('lfStatus', lead ? lead.status : 'prospect');
    set('lfLastContacted', lead && lead.last_contacted); set('lfFollowUp', lead && lead.next_follow_up);
    set('lfMeetingDate', lead && lead.meeting_date); set('lfMeetingTime', lead && lead.meeting_time);
    set('lfNotes', lead && lead.notes);
    $('leadDeleteBtn').classList.toggle('hidden', !lead);
    setErr('');
    $('leadModal').classList.remove('hidden');
    $('lfName').focus();
  }
  function closeModal() { $('leadModal').classList.add('hidden'); }

  function resetDeleteBtn() {
    state.deleteArmed = false;
    const b = $('leadDeleteBtn');
    b.textContent = 'Delete';
  }

  async function save(ev) {
    ev.preventDefault();
    setErr('');
    const body = {
      name: $('lfName').value, company: $('lfCompany').value, phone: $('lfPhone').value, email: $('lfEmail').value,
      source: $('lfSource').value, status: $('lfStatus').value,
      last_contacted: $('lfLastContacted').value || null, next_follow_up: $('lfFollowUp').value || null,
      meeting_date: $('lfMeetingDate').value || null, meeting_time: $('lfMeetingTime').value || null,
      notes: $('lfNotes').value,
    };
    try {
      if (state.editingId) await api('PUT', `/api/leads/${state.editingId}`, body);
      else await api('POST', '/api/leads', body);
      closeModal();
      await load();
    } catch (e) { setErr(e.message); }
  }

  async function del() {
    // Two taps instead of a browser confirm() popup.
    if (!state.deleteArmed) {
      state.deleteArmed = true;
      $('leadDeleteBtn').textContent = 'Tap again to delete';
      setTimeout(() => { if (state.deleteArmed) resetDeleteBtn(); }, 4000);
      return;
    }
    try {
      await api('DELETE', `/api/leads/${state.editingId}`);
      closeModal();
      await load();
    } catch (e) { setErr(e.message); resetDeleteBtn(); }
  }

  function contactedToday() {
    $('lfLastContacted').value = today();
    if ($('lfStatus').value === 'prospect') $('lfStatus').value = 'contacted';
  }

  // ---------- wiring ----------
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.section-tab').forEach((b) => b.addEventListener('click', () => showSection(b.dataset.section)));
    $('newLeadBtn').addEventListener('click', () => openModal(null));
    $('leadSearch').addEventListener('input', (e) => { state.query = e.target.value; renderList(); });
    $('leadFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      state.filter = b.dataset.filter;
      renderFilters(); renderList();
    });
    $('leadList').addEventListener('click', (e) => {
      if (e.target.closest('[data-link]')) return; // phone / email links work normally
      const card = e.target.closest('[data-id]');
      if (!card) return;
      const lead = state.leads.find((l) => l.id === Number(card.dataset.id));
      if (lead) openModal(lead);
    });
    $('leadForm').addEventListener('submit', save);
    $('closeLeadBtn').addEventListener('click', closeModal);
    $('leadModal').addEventListener('mousedown', (e) => { if (e.target.id === 'leadModal') closeModal(); });
    $('leadDeleteBtn').addEventListener('click', del);
    $('leadContactedBtn').classList.remove('hidden');
    $('leadContactedBtn').addEventListener('click', contactedToday);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
    load(); // quiet load so the overdue badge shows on first page view
  });
})();
