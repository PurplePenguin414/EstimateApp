'use strict';

const express = require('express');

// Leads = potential CUSTOMERS (not jobs, estimates or quotes). Deliberately
// has no link to the projects tables.
const STATUSES = ['prospect', 'contacted', 'meeting_scheduled', 'customer', 'not_interested'];

const LIMITS = { name: 200, company: 200, phone: 50, email: 200, source: 100, notes: 5000 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Returns { error } or { value } with trimmed / normalised fields.
function validateLead(body) {
  const b = body || {};
  const out = {};

  for (const key of ['name', 'company', 'phone', 'email', 'source', 'notes']) {
    const raw = b[key] == null ? '' : b[key];
    if (typeof raw !== 'string') return { error: `${key} must be text.` };
    const v = raw.trim();
    if (v.length > LIMITS[key]) return { error: `${key[0].toUpperCase() + key.slice(1)} is too long (max ${LIMITS[key]} characters).` };
    out[key] = v || null;
  }
  if (!out.name) return { error: 'Name is required.' };
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) return { error: 'That email address doesn\'t look right.' };

  out.status = b.status == null || b.status === '' ? 'prospect' : b.status;
  if (!STATUSES.includes(out.status)) return { error: 'Unknown status.' };

  for (const key of ['next_follow_up', 'meeting_date', 'last_contacted']) {
    const v = b[key] == null || b[key] === '' ? null : b[key];
    if (v !== null && !isValidDate(v)) return { error: `${key.replace(/_/g, ' ')} must be a valid date.` };
    out[key] = v;
  }

  const t = b.meeting_time == null || b.meeting_time === '' ? null : b.meeting_time;
  if (t !== null && !TIME_RE.test(t)) return { error: 'Meeting time must look like 14:30.' };
  out.meeting_time = out.meeting_date ? t : null; // a time means nothing without a date

  return { value: out };
}

module.exports = function leadsRoutes(db) {
  const router = express.Router();
  // Own guard: the app-wide requireAuth checks req.path for '/api/', which is
  // relative inside a router, so it would redirect to the login page instead
  // of answering 401.
  router.use((req, res, next) => {
    if (req.session && req.session.loggedIn) return next();
    res.status(401).json({ error: 'Not authenticated' });
  });

  const COLS = 'id, name, company, phone, email, source, status, last_contacted, next_follow_up, meeting_date, meeting_time, notes, created_at, updated_at';

  router.get('/', (req, res) => {
    res.json({
      statuses: STATUSES,
      leads: db.prepare(`SELECT ${COLS} FROM leads ORDER BY updated_at DESC, id DESC`).all(),
    });
  });

  router.post('/', (req, res) => {
    const { error, value: v } = validateLead(req.body);
    if (error) return res.status(400).json({ error });
    const info = db.prepare(`
      INSERT INTO leads (name, company, phone, email, source, status, last_contacted, next_follow_up, meeting_date, meeting_time, notes)
      VALUES (@name, @company, @phone, @email, @source, @status, @last_contacted, @next_follow_up, @meeting_date, @meeting_time, @notes)
    `).run(v);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM leads WHERE id = ?').get(id)) return res.status(404).json({ error: 'Lead not found.' });
    const { error, value: v } = validateLead(req.body);
    if (error) return res.status(400).json({ error });
    db.prepare(`
      UPDATE leads SET name=@name, company=@company, phone=@phone, email=@email, source=@source, status=@status,
        last_contacted=@last_contacted, next_follow_up=@next_follow_up, meeting_date=@meeting_date,
        meeting_time=@meeting_time, notes=@notes, updated_at=datetime('now')
      WHERE id=@id
    `).run({ ...v, id });
    res.json({ ok: true });
  });

  router.delete('/:id', (req, res) => {
    const info = db.prepare('DELETE FROM leads WHERE id = ?').run(Number(req.params.id));
    if (info.changes === 0) return res.status(404).json({ error: 'Lead not found.' });
    res.json({ ok: true });
  });

  return router;
};

module.exports.STATUSES = STATUSES;
module.exports.validateLead = validateLead;
