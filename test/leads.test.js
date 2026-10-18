'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateLead, STATUSES } = require('../routes/leads');

test('validateLead: minimal lead defaults to prospect and trims', () => {
  const { value, error } = validateLead({ name: '  Jane Smith  ' });
  assert.equal(error, undefined);
  assert.equal(value.name, 'Jane Smith');
  assert.equal(value.status, 'prospect');
  assert.equal(value.company, null);
  assert.equal(value.next_follow_up, null);
});

test('validateLead: name is required', () => {
  assert.match(validateLead({}).error, /Name is required/);
  assert.match(validateLead({ name: '   ' }).error, /Name is required/);
});

test('validateLead: status must be known', () => {
  for (const s of STATUSES) assert.equal(validateLead({ name: 'a', status: s }).value.status, s);
  assert.match(validateLead({ name: 'a', status: 'quoted' }).error, /status/i);
});

test('validateLead: dates must be real dates', () => {
  assert.equal(validateLead({ name: 'a', next_follow_up: '2026-10-25' }).value.next_follow_up, '2026-10-25');
  assert.match(validateLead({ name: 'a', next_follow_up: '2026-02-30' }).error, /valid date/);
  assert.match(validateLead({ name: 'a', meeting_date: '10/25/2026' }).error, /valid date/);
  assert.match(validateLead({ name: 'a', last_contacted: 'soon' }).error, /valid date/);
});

test('validateLead: meeting time needs a meeting date', () => {
  assert.equal(validateLead({ name: 'a', meeting_date: '2026-10-25', meeting_time: '14:30' }).value.meeting_time, '14:30');
  assert.equal(validateLead({ name: 'a', meeting_time: '14:30' }).value.meeting_time, null);
  assert.match(validateLead({ name: 'a', meeting_date: '2026-10-25', meeting_time: '25:00' }).error, /time/i);
});

test('validateLead: email and length checks', () => {
  assert.match(validateLead({ name: 'a', email: 'nope' }).error, /email/i);
  assert.equal(validateLead({ name: 'a', email: 'j@x.com' }).value.email, 'j@x.com');
  assert.match(validateLead({ name: 'x'.repeat(201) }).error, /too long/);
  assert.match(validateLead({ name: 'a', notes: 'x'.repeat(5001) }).error, /too long/);
  assert.match(validateLead({ name: 123 }).error, /text/);
});
