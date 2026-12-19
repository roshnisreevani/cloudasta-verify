// Runs the real data and decision engine from index.html (not the interface) in Node.
// Usage: node tests/run-tests.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const grab = id => html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1];
const sb = {}; sb.globalThis = sb; vm.createContext(sb);
vm.runInContext(grab('data'), sb);
vm.runInContext(grab('engine'), sb);
const D = sb.VERIFY_DATA, E = sb.CloudastaVerify;
const snapshot = JSON.stringify(D);

// run(question, client, inputs, optional edit to that client's records for "what if" cases)
const run = (q, c, params, edit) => {
  if (!edit) return E.evaluate(D, q, c, params || {});
  const recs = E.recordsFor(D, q, c); edit(recs);
  return E.evaluate(D, q, c, params || {}, recs);
};
const src = (r, id) => r.sources.find(s => s.id === id);
const rec = (recs, id) => recs.find(r => r.id === id);

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + '\n        ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); }
function has(text, re) { const s = Array.isArray(text) ? text.join(' | ') : String(text); if (!re.test(s)) throw new Error('expected ' + re + ' in: ' + s); }
function hasNot(text, re) { const s = Array.isArray(text) ? text.join(' | ') : String(text); if (re.test(s)) throw new Error('did not expect ' + re + ' in: ' + s); }

console.log('\n1. All five questions x all three clients');
const grid = [
  ['timeline', 'larkfield',   {},                 'verified',    'Verified',                /^Quote 7 business days\./],
  ['timeline', 'harbor',      {},                 'verified',    'Verified',                /^Quote 15 business days\./],
  ['timeline', 'brightwater', {},                 'unclear',     'Missing migration type',  /^We can’t confirm this yet/],
  ['discount', 'larkfield',   { discount: '20' }, 'conditional', 'Approval pending',        /^You can offer up to 15% without additional approval\. The 20% request is still awaiting written approval\.$/],
  ['discount', 'harbor',      { discount: '20' }, 'verified',    'Verified',                /^Yes\. Written approval for 20% is on file/],
  ['discount', 'brightwater', { discount: '20' }, 'conditional', 'Approval needed',         /no approval request is on file/],
  ['scope',    'larkfield',   {},                 'conflict',    'Conflicting records',     /^We can’t confirm this yet/],
  ['scope',    'harbor',      {},                 'verified',    'Verified',                /^Yes\./],
  ['scope',    'brightwater', {},                 'verified',    'Verified',                /^No\./],
  ['date',     'larkfield',   {},                 'conditional', 'Readiness pending',       /^Not yet\. Friday, January 15, 2027/],
  ['date',     'harbor',      {},                 'verified',    'Verified',                /^Yes\. Monday, February 1, 2027/],
  ['date',     'brightwater', {},                 'unclear',     'No approved date',        /No cutover date has been approved/],
  ['support',  'larkfield',   {},                 'unclear',     'Not stated in agreement', /doesn’t mention weekend support/],
  ['support',  'harbor',      {},                 'verified',    'Verified',                /^Yes\./],
  ['support',  'brightwater', {},                 'unclear',     'No current agreement',    /No support agreement is in effect/]
];
grid.forEach(([q, c, p, state, status, answer]) => t(q + ' / ' + c + ' -> ' + status, () => {
  const r = run(q, c, p);
  eq(r.state, state, 'state'); eq(r.status, status, 'status'); has(r.answer, answer);
  if (!r.sources.length) throw new Error('no supporting records');
  if (r.state !== 'verified' && !r.contacts.length) throw new Error('unresolved result has no contact');
  if (r.state !== 'verified' && !r.email) throw new Error('unresolved result has no email draft');
}));

console.log('\n2. Discount: 15% versus 15.01%');
t('Exactly 15% is within policy (policy says "up to and including")', () => {
  const r = run('discount', 'brightwater', { discount: '15' });
  eq(r.state, 'verified'); has(r.answer, /^Yes\. 15% is within the 15%/); eq(r.email, null);
  eq(src(r, 'd-policy').tag, 'Supports');
});
t('15.01% needs written approval', () => {
  const r = run('discount', 'brightwater', { discount: '15.01' });
  eq(r.state, 'conditional'); eq(r.status, 'Approval needed'); has(r.unverified, /15\.01%/);
});
t('The percentage genuinely changes the answer for the same client (Larkfield 10% vs 20%)', () => {
  eq(run('discount', 'larkfield', { discount: '10' }).state, 'verified');
  eq(run('discount', 'larkfield', { discount: '20' }).state, 'conditional');
  eq(src(run('discount', 'larkfield', { discount: '10' }), 'd-lark-row').tag, 'Not needed');
});

console.log('\n3. Approval is tied to the exact client and percentage');
t('Harbor: approved 20% changed to 30% does NOT transfer approval', () => {
  const r = run('discount', 'harbor', { discount: '30' });
  eq(r.state, 'conditional'); eq(r.status, 'New approval needed');
  has(r.answer, /or the 20% already approved\. 30% needs its own written approval/);
  has(r.unverified, /approval on file covers 20% only/);
  eq(src(r, 'd-harb-row').tag, 'Doesn’t cover this request');
  has(r.email.body, /20% is approved for Harbor & Pine Legal, but we’re now looking at 30%/);
});
t('Harbor: 18% is not covered by the 20% approval either (no hidden ranges)', () => {
  eq(run('discount', 'harbor', { discount: '18' }).status, 'New approval needed');
});
t('Larkfield: the pending 20% request does not make 25% pending; 25% has no request', () => {
  const r = run('discount', 'larkfield', { discount: '25' });
  eq(r.status, 'Approval needed'); eq(src(r, 'd-lark-row').tag, 'Doesn’t cover this request');
});
t('An approval row for another client is never accepted, even if injected', () => {
  const r = run('discount', 'brightwater', { discount: '20' }, rs => rs.push(Object.assign({}, D.records.find(x => x.id === 'd-harb-row'), { id: 'x', client: 'brightwater' })));
  eq(r.state, 'conditional');
});

console.log('\n4. Missing versus declined approvals');
const declinedRow = { id: 'x-decl', question: 'discount', client: 'brightwater', source: 'sheets', title: 'Discount Approval Tracker', owner: 'Dana Okafor, Pricing Director',
  contact: 'dana', date: '2026-12-17', dateLabel: 'Last updated', role: 'condition', condition: 'approval', status: 'declined',
  covers: { client: 'brightwater', param: 'discount', amount: 20 }, summary: 'Shows 20% declined for Brightwater on December 17.' };
t('Missing approval -> "Approval needed" (not a refusal)', () => {
  const r = run('discount', 'brightwater', { discount: '20' });
  eq(r.state, 'conditional'); hasNot(r.answer, /^No/);
});
t('Declined approval -> a clear "No", with what is still possible', () => {
  const r = run('discount', 'brightwater', { discount: '20' }, rs => rs.push(declinedRow));
  eq(r.state, 'verified'); eq(r.status, 'Approval declined'); has(r.answer, /^No, not at 20%.*up to 15%/);
  eq(src(r, 'x-decl').tag, 'Declined');
});
t('A declined 20% does not decide a 25% request', () => {
  eq(run('discount', 'brightwater', { discount: '25' }, rs => rs.push(declinedRow)).status, 'Approval needed');
});

console.log('\n5. Expired and future-dated documents');
t('Expired 2023 guide is replaced by the SOP: history only', () => {
  const r = run('timeline', 'larkfield'); eq(src(r, 't-guide').tag, 'Replaced'); eq(src(r, 't-guide').cite, false);
});
t('Brightwater support: expired agreement + signed future renewal -> no current agreement, both explained', () => {
  const r = run('support', 'brightwater');
  eq(r.state, 'unclear'); eq(src(r, 'w-bright-old').tag, 'Expired'); eq(src(r, 'w-bright-new').tag, 'Not yet in effect');
  has(r.clarify.map(c => c.text), /expired on November 30, 2026/); has(r.clarify.map(c => c.text), /takes effect on January 1, 2027/);
  has(r.email.body, /\(expired November 30, 2026\)/); has(r.email.body, /\(takes effect January 1, 2027\)/);
});
t('An expired record is never used as the answer (Larkfield 2024–25 said yes to weekends)', () => {
  const r = run('support', 'larkfield'); hasNot(r.answer, /^Yes/); eq(src(r, 'w-lark-old').tag, 'Expired');
});
t('If Harbor’s agreement were future-dated, it would not count today', () => {
  const r = run('support', 'harbor', {}, rs => { rec(rs, 'w-harb').from = '2027-01-01'; });
  eq(r.state, 'unclear');
});
t('A verified answer flags a signed record that will change it later', () => {
  const r = run('support', 'harbor', {}, rs => rs.push(Object.assign({}, rec(rs, 'w-harb'), { id: 'x-new', title: 'Support Agreement 2027 amendment', from: '2027-03-01', until: null, says: 'no', summary: 'Removes weekend support.' })));
  eq(r.state, 'verified'); has(r.clarify.map(c => c.text), /this answer will change then/);
});
t('The check date itself is still in effect (until = 2026-12-18)', () => {
  eq(run('support', 'harbor', {}, rs => { rec(rs, 'w-harb').until = '2026-12-18'; }).state, 'verified');
});

console.log('\n6. Conflicting approved documents');
t('Larkfield scope: signed SOW vs signed Order Form -> conflict, both named, newer does not win', () => {
  const r = run('scope', 'larkfield');
  eq(r.conflicts.length, 2); has(r.conflicts.map(c => c.title + '=' + c.says), /Statement of Work — Larkfield Logistics=Included/);
  has(r.conflicts.map(c => c.title + '=' + c.says), /Order Form — Larkfield Logistics\.pdf=Not included/);
  has(r.conflictNote, /newer doesn’t automatically override/); has(r.conflictNote, /neither says it replaces the other/);
  eq(r.contacts.map(p => p.name).join(), 'Marcus Lee,Nadia Haddad');
});
t('If the Order Form explicitly replaced the SOW, the answer resolves to "No"', () => {
  const r = run('scope', 'larkfield', {}, rs => { rec(rs, 's-lark-order').supersedes = 's-lark-sow'; rec(rs, 's-lark-order').from = '2026-11-25'; });
  eq(r.state, 'verified'); has(r.answer, /^No\./); eq(src(r, 's-lark-sow').tag, 'Replaced');
});
t('Two records that each claim to replace the other: neither replacement counts', () => {
  const r = run('scope', 'larkfield', {}, rs => { rec(rs, 's-lark-order').supersedes = 's-lark-sow'; rec(rs, 's-lark-sow').supersedes = 's-lark-order'; });
  eq(r.state, 'conflict'); has(src(r, 's-lark-sow').why, /each say they replace the other/);
});
t('Signed agreement governs over an approved internal plan (Brightwater: plan says included, SOW says no)', () => {
  const r = run('scope', 'brightwater');
  eq(r.state, 'verified'); has(r.answer, /^No\./); eq(src(r, 's-bright-plan').tag, 'Doesn’t match agreement');
  has(r.clarify.map(c => c.title), /Migration Plan — Brightwater Clinics/); eq(r.contacts[0].name, 'Priya Nair');
});
t('A newer client email never overrides the signed agreement', () => {
  eq(src(run('scope', 'brightwater'), 's-bright-email').tag, 'Context only');
});

console.log('\n7. Missing agreement details');
t('Brightwater timeline: SOW has no migration type -> named gap, account owner contacted', () => {
  const r = run('timeline', 'brightwater');
  has(r.unverified, /migration type for Brightwater Clinics/); eq(src(r, 't-bright-sow').tag, 'Doesn’t establish this');
  eq(r.contacts[0].name, 'Tom Becker'); has(r.email.body, /add it to the signed statement of work/);
});
t('Larkfield support: current agreement is silent -> not read as yes or no', () => {
  const r = run('support', 'larkfield');
  eq(src(r, 'w-lark-new').tag, 'Doesn’t establish this'); has(src(r, 'w-lark-new').why, /Silence isn’t a yes or a no/);
  eq(r.contacts[0].name, 'Lena Fischer');
});
t('Two signed records disagreeing on the migration type -> not answered', () => {
  const r = run('timeline', 'larkfield', {}, rs => rs.push(Object.assign({}, rec(rs, 't-lark-sow'), { id: 'x', title: 'Order Form', value: 'enterprise' })));
  eq(r.state, 'unclear'); eq(r.status, 'Migration type unclear');
});
t('An unsigned draft stating the migration type is not relied on', () => {
  eq(run('timeline', 'harbor', {}, rs => { rec(rs, 't-harb-sow').status = 'draft'; }).state, 'unclear');
});

console.log('\n8. Proposed migration dates');
t('Larkfield, proposed = approved date (Jan 15) -> readiness still pending', () => {
  const r = run('date', 'larkfield', { date: '2027-01-15' });
  eq(r.status, 'Readiness pending'); eq(r.question, 'Has engineering confirmed Friday, January 15, 2027 as the migration date?');
});
t('Larkfield, proposed Jan 22 -> "No", the approved date is Jan 15', () => {
  const r = run('date', 'larkfield', { date: '2027-01-22' });
  eq(r.state, 'verified'); eq(r.status, 'Different date approved');
  has(r.answer, /^No\. The approved cutover date is Friday, January 15, 2027, not Friday, January 22, 2027\./);
  has(r.conflicts.map(c => c.says), /Friday, January 22, 2027/); eq(r.contacts[0].name, 'Priya Nair');
  has(r.unverified, /readiness sign-off/);
});
t('Harbor, proposed Jan 25 (the replaced date) -> "No", and says it was replaced', () => {
  const r = run('date', 'harbor', { date: '2027-01-25' });
  eq(r.status, 'Different date approved'); has(r.answer, /which has been replaced/);
});
t('Harbor, proposed Feb 1 -> verified with engineering sign-off', () => {
  eq(run('date', 'harbor', { date: '2027-02-01' }).status, 'Verified');
});
t('Brightwater, proposed Mar 5 (only the client asked for it) -> no approved date', () => {
  const r = run('date', 'brightwater', { date: '2027-03-05' });
  eq(r.state, 'unclear'); eq(src(r, 'm-bright-email').tag, 'Context only');
});

console.log('\n9. Client isolation and switching clients');
t('Each client sees only company-wide records and its own records', () => {
  D.questions.forEach(q => D.clients.forEach(c => {
    E.recordsFor(D, q.id, c.id).forEach(r => { if (r.client !== null && r.client !== c.id) throw new Error(r.id + ' leaked into ' + c.id); });
  }));
});
t('No result mentions another client by name', () => {
  D.questions.forEach(q => D.clients.forEach(c => {
    const r = run(q.id, c.id, q.id === 'discount' ? { discount: '20' } : {});
    const text = JSON.stringify(r);
    D.clients.filter(o => o.id !== c.id).forEach(o => { if (text.includes(o.name) || text.includes(o.short)) throw new Error(q.id + '/' + c.id + ' mentions ' + o.name); });
  }));
});
t('Switching client with the same inputs changes the evidence and the answer', () => {
  const a = run('discount', 'larkfield', { discount: '20' }), b = run('discount', 'harbor', { discount: '20' });
  if (a.status === b.status) throw new Error('same status'); if (src(a, 'd-harb-row') || src(b, 'd-lark-row')) throw new Error('wrong client record');
});

console.log('\n10. Editing details after verification');
t('Re-running with edited inputs recalculates from the records (Harbor 20% -> 30% -> 10%)', () => {
  eq(run('discount', 'harbor', { discount: '20' }).status, 'Verified');
  eq(run('discount', 'harbor', { discount: '30' }).status, 'New approval needed');
  eq(run('discount', 'harbor', { discount: '10' }).status, 'Verified');
  eq(run('discount', 'harbor', { discount: '20' }).status, 'Verified');
});

console.log('\n11. Supporting record accuracy');
t('Every record has title, source, owner, date, summary and original evidence', () => {
  D.records.forEach(r => ['title', 'source', 'owner', 'date', 'dateLabel', 'summary'].forEach(k => { if (!r[k]) throw new Error(r.id + ' missing ' + k); }));
  D.records.forEach(r => { if (!r.excerpt && !r.table) throw new Error(r.id + ' has no excerpt'); if (!E.isDate(r.date)) throw new Error(r.id + ' bad date'); });
});
t('Structured fields match the evidence text (amounts, thresholds, dates, types)', () => {
  const text = r => (r.excerpt || '') + ' ' + (r.table ? JSON.stringify(r.table) : '');
  D.records.forEach(r => {
    if (r.covers && !text(r).includes(r.covers.amount + '%')) throw new Error(r.id + ' amount not in evidence');
    if (r.says && r.says.rule === 'threshold' && !text(r).includes(r.says.max + '%')) throw new Error(r.id + ' threshold not in evidence');
    if (typeof r.says === 'string' && E.isDate(r.says)) { const ld = E.longDate(r.says).split(', ')[1].replace(/, \d{4}$/, '').split(' '); if (!text(r).includes(ld[0]) || !text(r).includes(ld[1])) throw new Error(r.id + ' date not in evidence'); }
    if (r.role === 'fact' && r.value && !text(r).toLowerCase().includes('migration type: ' + r.value)) throw new Error(r.id + ' fact not in evidence');
    if (r.role === 'condition' && r.status === 'pending' && !/pending/i.test(text(r))) throw new Error(r.id + ' status not in evidence');
    if (r.role === 'condition' && r.status === 'confirmed' && !/approved|signed off/i.test(text(r))) throw new Error(r.id + ' status not in evidence');
  });
});
t('Every source in every result says why it matters', () => {
  D.questions.forEach(q => D.clients.forEach(c => run(q.id, c.id, q.id === 'discount' ? { discount: '20' } : {}).sources.forEach(s => { if (!s.why || !s.tag) throw new Error(s.id); })));
});
t('Document format never decides authority (PDF vs Docs gives the same answer)', () => {
  const a = run('scope', 'larkfield'), b = run('scope', 'larkfield', {}, rs => rs.forEach(r => { r.source = 'docs'; }));
  eq(a.state, b.state); eq(a.status, b.status);
});
t('Meeting transcripts and emails never set the answer (Larkfield timeline ignores the 3-day discussion)', () => {
  const r = run('timeline', 'larkfield'); eq(src(r, 't-sync').tag, 'Context only'); has(r.answer, /7 business days/);
});

console.log('\n12. Contact person and email content');
t('Larkfield 20%: Dana Okafor, specific subject, evidence and question', () => {
  const r = run('discount', 'larkfield', { discount: '20' });
  eq(r.contacts.length, 1); eq(r.contacts[0].name, 'Dana Okafor'); eq(r.contacts[0].title, 'Pricing Director');
  eq(r.email.to.join(), 'dana.okafor@example.com'); eq(r.email.subject, 'Discount approval — Larkfield Logistics');
  has(r.email.body, /^Hi Dana,/); has(r.email.body, /up to and including 15%/); has(r.email.body, /requested 20% on December 15/);
  has(r.email.body, /pending as of December 16/); has(r.email.body, /Could you confirm whether the 20% discount has been approved\?/);
});
t('Readiness question goes to engineering, not delivery', () => {
  const r = run('date', 'larkfield'); eq(r.contacts[0].name, 'Sam Ruiz'); has(r.email.body, /shared drive mapping still in progress/);
});
t('Conflict email goes to both document owners', () => {
  const r = run('scope', 'larkfield'); eq(r.email.to.join(), 'marcus.lee@example.com,nadia.haddad@example.com'); has(r.email.body, /^Hi Marcus and Nadia,/);
});
t('No two situations get the same email', () => {
  const bodies = [];
  D.questions.forEach(q => D.clients.forEach(c => { const r = run(q.id, c.id, q.id === 'discount' ? { discount: '20' } : {}); if (r.email) bodies.push(r.email.body); }));
  bodies.push(run('discount', 'harbor', { discount: '30' }).email.body, run('date', 'larkfield', { date: '2027-01-22' }).email.body);
  eq(new Set(bodies).size, bodies.length, 'distinct email bodies');
  if (bodies.length < 10) throw new Error('only ' + bodies.length + ' emails');
});
t('Verified answers without open issues show no contact and no email', () => {
  ['timeline/larkfield', 'scope/harbor', 'support/harbor'].forEach(k => { const [q, c] = k.split('/'); const r = run(q, c); eq(r.contacts.length, 0, k); eq(r.email, null, k); });
});
t('Every contact email is a fictional example.com address', () => {
  Object.values(D.people).forEach(p => { if (!/^[a-z.]+@example\.com$/.test(p.email)) throw new Error(p.email); });
});

console.log('\n13. Invalid and empty inputs');
[
  ['no client', 'discount', null, { discount: '20' }, 'client', /Choose a client/],
  ['empty discount', 'discount', 'larkfield', { discount: '' }, 'discount', /Enter the proposed discount/],
  ['spaces only', 'discount', 'larkfield', { discount: '   ' }, 'discount', /Enter the proposed discount/],
  ['letters', 'discount', 'larkfield', { discount: 'abc' }, 'discount', /number/],
  ['negative', 'discount', 'larkfield', { discount: '-5' }, 'discount', /number/],
  ['over 100', 'discount', 'larkfield', { discount: '101' }, 'discount', /between 0% and 100%/],
  ['three decimals', 'discount', 'larkfield', { discount: '15.555' }, 'discount', /number/],
  ['exponent', 'discount', 'larkfield', { discount: '1e2' }, 'discount', /number/],
  ['with % sign', 'discount', 'larkfield', { discount: '20%' }, 'discount', /number/],
  ['impossible date', 'date', 'larkfield', { date: '2027-02-30' }, 'date', /real date/],
  ['past date', 'date', 'larkfield', { date: '2026-12-01' }, 'date', /after December 18, 2026/],
  ['the check date itself', 'date', 'larkfield', { date: '2026-12-18' }, 'date', /after December 18, 2026/]
].forEach(([name, q, c, p, field, re]) => t('Rejects ' + name, () => {
  const r = E.evaluate(D, q, c, p); eq(r.state, 'invalid'); eq(r.field, field); has(r.message, re);
}));
t('Accepts 0%, 100%, 12.5% and a blank optional date', () => {
  ['0', '100', '12.5'].forEach(v => { if (run('discount', 'larkfield', { discount: v }).state === 'invalid') throw new Error(v); });
  if (run('date', 'harbor', { date: '' }).state === 'invalid') throw new Error('blank date');
});

console.log('\n14. Determinism and data safety');
t('Same inputs give identical results', () => {
  eq(JSON.stringify(run('scope', 'larkfield')), JSON.stringify(run('scope', 'larkfield')));
});
t('Running every case never changes the records', () => {
  D.questions.forEach(q => D.clients.forEach(c => run(q.id, c.id, { discount: '30', date: '2027-01-22' })));
  eq(JSON.stringify(D), snapshot);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
