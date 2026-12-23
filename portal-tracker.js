/* boring project. sales tracker: the lead tracker spreadsheet, inside the rep portal.
 * Loaded by rep-dashboard.html. Call window.initSalesTracker({role, email, name}). */
(function () {
  'use strict';

  // Who a lead or client can belong to. An email is needed for that person to
  // edit leads assigned to them: it must match their entry in functions/index.js.
  const TEAM = [
    { name: 'Joseph', email: 'boringprj210@gmail.com' },
    { name: 'Alex', email: '' },
    { name: 'Jose', email: '' },
    { name: 'Gabriel', email: 'gabeguti2020@gmail.com' },
    { name: 'Joseph Mata', email: 'josephmata14@gmail.com' }
  ];

  // [plan, monthly fee, setup fee] from the 2027 plan.
  const PRICES = [
    ['Visibility', 299, 0], ['Foundation', 599, 500], ['Dominate', 999, 500],
    ['Ads Starter', 500, 500], ['Ads Growth', 750, 500], ['All In', 1499, 750], ['One-time', 0, 0]
  ];
  const PLANS = PRICES.map(p => p[0]);
  const SITE_PLANS = ['Foundation', 'Dominate', 'All In'];

  // Stored value -> label. Old stored values are kept so admin.html, the
  // leaderboard and the automated lead intake keep working.
  const STAGES = [
    ['Not Contacted', 'New', 'Logged, not contacted yet'],
    ['Reached Out', 'Attempted', 'Called, texted or stopped by, no real conversation yet'],
    ['Interested', 'Talking', 'Had a conversation'],
    ['Meeting set', 'Meeting set', 'Date and time booked'],
    ['Proposal Sent', 'Quoted', 'Price sent, follow-up date required'],
    ['Won', 'Won', 'Signed and first payment received'],
    ['Dead', 'Lost', 'Asked us to stop, or the business closed'],
    ['Nurture', 'Nurture', 'Not now. Keep the relationship going and set the next follow-up']
  ];
  const INDUSTRIES = ['HVAC', 'Plumbing', 'Roofing', 'Landscaping', 'Pest Control', 'Cleaning',
    'Pressure Washing', 'Garage Door', 'Electrical', 'Painting', 'Pool Service', 'Water Treatment',
    'Window Cleaning', 'Auto Detailing', 'Fencing', 'Tree Service', 'Welding', 'Mobile Mechanic', 'Other'];
  const SOURCES = ['Google Maps', 'Referral', 'Walk-in', 'Web form', 'Social', 'Ad', 'Auto generator', 'Other'];

  const LEAD_COLS = [
    { k: 'businessName', t: 'Business name', type: 'name', w: 280 },
    { k: 'websiteUrl', t: 'Website link', type: 'url', w: 210 },
    { k: 'industry', t: 'Industry', type: 'list', list: INDUSTRIES, w: 200 },
    { k: 'timeInBusiness', t: 'Time in business', w: 170 },
    { k: 'area', t: 'Area', w: 150 },
    { k: 'address', t: 'Address', type: 'address', w: 240 },
    { k: 'ownerName', t: 'Owner name', w: 130 },
    { k: 'phone', t: 'Phone', w: 120 },
    { k: 'email', t: 'Email', type: 'email', w: 170 },
    { k: 'rating', t: 'Google rating', type: 'number', w: 80 },
    { k: 'reviews', t: 'Reviews', type: 'number', w: 80 },
    { k: 'website', t: 'Website quality', type: 'select', list: ['No', 'Weak', 'Yes'], w: 130 },
    { k: 'runningAds', t: 'Running ads?', type: 'select', list: ['No', 'Yes', 'Unknown'], w: 105 },
    { k: 'flag', t: 'The one flag', w: 240 },
    { k: 'leadSource', t: 'Source', type: 'select', list: SOURCES, w: 140 },
    { k: 'assignedName', t: 'Assigned to', type: 'assign', w: 130 },
    { k: 'stage', t: 'Stage', type: 'stage', w: 130 },
    { k: 'planInterest', t: 'Plan interest', type: 'select', list: PLANS, w: 130 },
    { k: '_value', t: 'Monthly value', type: 'calc', w: 90 },
    { k: 'lastContact', t: 'Last contact', type: 'date', w: 140 },
    { k: 'touches', t: 'Touches (of 9)', type: 'number', w: 90 },
    { k: 'nextStep', t: 'Next step', w: 190 },
    { k: 'nextFollowUp', t: 'Next follow-up', type: 'date', w: 140 },
    { k: '_status', t: 'Follow-up status', type: 'calc', w: 120 },
    { k: 'notes', t: 'Notes', w: 320 },
    { k: 'dateAdded', t: 'Date added', type: 'calc', w: 100 }
  ];

  let me = null;
  let leads = [];
  let clients = [];
  let weeks = {};
  const rows = new Map();
  let sort = { k: 'dateAdded', dir: -1 };

  const $ = id => document.getElementById(id);
  const fs = () => window.firestoreModules;
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
  const firstName = () => {
    const hit = TEAM.find(p => p.email && p.email === me.email);
    return hit ? hit.name : me.name.split(' ')[0];
  };
  // Claiming for yourself always uses your login email.
  const emailFor = name => name === firstName() ? me.email : (TEAM.find(p => p.name === name) || {}).email || '';
  const price = plan => PRICES.find(p => p[0] === plan);

  // All page content is built with textContent/value, never innerHTML, because
  // business names and notes can come from outside sources.
  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v);
    });
    (kids || []).forEach(c => n.appendChild(c));
    return n;
  }

  function options(select, list, value, blank) {
    const all = list.map(o => Array.isArray(o) ? o : [o, o]);
    if (blank !== false) all.unshift(['', blank || '']);
    if (value && !all.some(o => o[0] === value)) all.push([value, value]);
    select.replaceChildren(...all.map(o => el('option', { value: o[0], text: o[1] })));
    select.value = value || '';
  }

  function toast(msg) {
    const t = $('trToast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 4000);
  }

  function followStatus(l) {
    if (l.stage === 'Won' || l.stage === 'Dead') return 'Closed';
    if (!l.nextFollowUp) return 'Set a date';
    const t = today();
    return l.nextFollowUp < t ? 'OVERDUE' : l.nextFollowUp === t ? 'Today' : 'Upcoming';
  }

  function valueOf(l, col) {
    if (col.k === '_value') return price(l.planInterest) ? price(l.planInterest)[1] : '';
    if (col.k === '_status') return followStatus(l);
    if (col.k === 'stage') return l.stage || 'Not Contacted';
    if (col.k === 'leadSource') return l.leadSource || (l.source === 'cowork' ? 'Auto generator' : '');
    const v = l[col.k];
    return v === undefined || v === null ? '' : v;
  }

  // Only web addresses become links. A bare "example.com" gets https:// added.
  function webUrl(v) {
    const s = String(v).trim();
    if (!s || /\s/.test(s)) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(s) ? 'https://' + s : '';
  }

  function canEdit(l) {
    return me.role === 'admin' || l.addedByEmail === me.email || l.assignedEmail === me.email;
  }
  const unassigned = l => !l.assignedName && !l.assignedEmail;

  async function saveLead(id, patch) {
    try {
      await fs().updateDoc(fs().doc(window.db, 'leads', id), patch);
    } catch (err) {
      console.error('Lead save failed:', err);
      toast('Could not save. You can edit leads you added or that are assigned to you.');
      renderLeads();
    }
  }

  // A Won lead gets its client record here. The record shares the lead's id, so
  // the same lead can never be added twice.
  async function addClientFromLead(l) {
    const same = s => String(s || '').trim().toLowerCase();
    if (clients.some(c => c.id === l.id || same(c.businessName) === same(l.businessName))) return;
    const person = me.role === 'admin' ? l.assignedName || firstName() : firstName();
    try {
      await fs().setDoc(fs().doc(window.db, 'salesClients', l.id), {
        businessName: l.businessName, plan: l.planInterest, closedBy: person, closedByEmail: emailFor(person),
        startDate: today(), monthsPaid: 0, oneTimeAmount: 0, handoff: 'No', notes: ''
      });
      toast(l.businessName + ' added to Clients.');
    } catch (err) {
      console.error('Client add failed:', err);
      toast('Marked Won, but the client record could not be added. Tell Joseph.');
    }
  }

  // Undo for a Won set by mistake. Only an admin can, and only while the record
  // is untouched: nothing paid, no notes, no handoff.
  async function removeUnpaidClient(id) {
    const c = clients.find(x => x.id === id);
    if (me.role !== 'admin' || !c || c.monthsPaid || c.oneTimeAmount || c.notes || c.handoff === 'Yes') return;
    try {
      await fs().deleteDoc(fs().doc(window.db, 'salesClients', id));
      toast(c.businessName + ' removed from Clients.');
    } catch (err) {
      console.error('Client remove failed:', err);
    }
  }

  async function setStage(id, v, ctl) {
    const l = leads.find(x => x.id === id);
    if (!l) return;
    if (v === 'Won' && !l.planInterest) {
      toast('Pick a Plan interest first, then set Stage to Won.');
      ctl.blur();
      return renderLeads();
    }
    const wasWon = l.stage === 'Won';
    await saveLead(id, { stage: v, wonAt: v === 'Won' ? fs().serverTimestamp() : null });
    const now = leads.find(x => x.id === id);
    if (!now || now.stage !== v) return; // the lead save was refused
    if (v === 'Won') await addClientFromLead(now);
    else if (wasWon) await removeUnpaidClient(id);
  }

  function onLeadEdit(id, col, raw, ctl) {
    let v = raw;
    if (col.type === 'number') v = raw === '' ? null : Number(raw);
    if (col.k === 'stage') return setStage(id, v, ctl);
    if (col.type === 'assign') {
      return saveLead(id, { assignedName: v, assignedEmail: emailFor(v) });
    }
    if (col.k === 'businessName' && !v.trim()) return renderLeads();
    return saveLead(id, { [col.k]: typeof v === 'string' ? v.trim() : v });
  }

  function buildRow(id) {
    const tr = el('tr');
    const cells = LEAD_COLS.map(col => {
      const td = el('td', { 'data-k': col.k });
      let ctl = null;
      if (col.type === 'calc') {
        ctl = el('span');
      } else if (col.type === 'select' || col.type === 'stage' || col.type === 'assign') {
        ctl = el('select', { 'aria-label': col.t });
      } else {
        const type = col.type === 'date' ? 'date' : col.type === 'number' ? 'number' : 'text';
        ctl = el('input', { type: type, 'aria-label': col.t });
        if (col.k === 'rating') ctl.step = '0.1';
        if (col.type === 'list') ctl.setAttribute('list', 'trIndustries');
      }
      if (col.type !== 'calc') ctl.addEventListener('change', () => onLeadEdit(id, col, ctl.value, ctl));
      // The wrapper does the flex layout. A table cell itself must stay a table
      // cell, or neighbouring cells merge and every column after them shifts.
      const box = el('div', { class: 'tr-box' }, [ctl]);
      td.appendChild(box);
      if (col.type === 'url' || col.type === 'address') {
        box.appendChild(el('a', { class: 'tr-link', target: '_blank', rel: 'noopener',
          text: col.type === 'url' ? 'Open ↗' : 'Map ↗' }));
      }
      tr.appendChild(td);
      return { col, td, ctl };
    });
    return { tr, cells };
  }

  function paintRow(row, l) {
    const editable = canEdit(l);
    row.cells.forEach(({ col, td, ctl }) => {
      let v = valueOf(l, col);
      if (col.type === 'calc') {
        ctl.textContent = col.k === '_value' && v !== '' ? money(v) : v;
        if (col.k === '_status') td.dataset.status = v;
        return;
      }
      if (ctl === document.activeElement) return; // never overwrite what is being typed
      const claimable = col.type === 'assign' && unassigned(l);
      if (col.type === 'stage') options(ctl, STAGES.map(s => [s[0], s[1]]), v, false);
      else if (col.type === 'assign') {
        const names = me.role === 'admin' || !claimable ? TEAM.map(p => p.name) : [firstName()];
        options(ctl, names, v);
      } else if (col.type === 'select') options(ctl, col.list, v);
      else ctl.value = v;
      if (col.type === 'url' || col.type === 'address') {
        const a = td.querySelector('a');
        const href = col.type === 'url' ? webUrl(v)
          : v ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v) : '';
        a.hidden = !href;
        if (href) a.href = href;
      }
      ctl.classList.toggle('tr-blank', v === '');
      ctl.title = String(v);
      ctl.disabled = !(editable || claimable);
    });
    let link = row.cells[0].td.querySelector('.tr-link');
    if (l.sourceUrl && /^https?:\/\//i.test(l.sourceUrl)) {
      if (!link) {
        link = el('a', { class: 'tr-link', target: '_blank', rel: 'noopener', title: 'Open listing', text: '↗' });
        row.cells[0].td.firstChild.appendChild(link);
      }
      link.href = l.sourceUrl;
    }
    const draft = row.cells.find(c => c.col.k === 'notes').td;
    draft.title = l.outreachDraft ? 'Outreach draft:\n' + l.outreachDraft : (l.notes || '');
  }

  function visibleLeads() {
    const q = $('trSearch').value.trim().toLowerCase();
    const newOnly = $('trAge').value === 'new';
    const stage = $('trStage').value, who = $('trWho').value, status = $('trStatus').value;
    const col = LEAD_COLS.find(c => c.k === sort.k);
    return leads.filter(l => {
      if (newOnly && !/^new\b/i.test(l.timeInBusiness || '')) return false;
      if (stage && (l.stage || 'Not Contacted') !== stage) return false;
      if (who && (l.assignedName || 'Unassigned') !== who) return false;
      const s = followStatus(l);
      if (status === 'due' ? !(s === 'OVERDUE' || s === 'Today') : status && s !== status) return false;
      return !q || [l.businessName, l.industry, l.area, l.address, l.websiteUrl, l.timeInBusiness, l.ownerName, l.phone, l.email, l.notes, l.flag]
        .join(' ').toLowerCase().includes(q);
    }).sort((a, b) => {
      const x = valueOf(a, col), y = valueOf(b, col);
      if (x === y) return 0;
      if (x === '') return 1;
      if (y === '') return -1;
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }

  function renderLeads() {
    const body = $('trLeadsBody');
    const list = visibleLeads();
    const typing = body.contains(document.activeElement);
    list.forEach(l => {
      if (!rows.has(l.id)) rows.set(l.id, buildRow(l.id));
      paintRow(rows.get(l.id), l);
    });
    // Reordering would pull focus out of a cell, so wait until the edit is done.
    if (!typing) body.replaceChildren(...list.map(l => rows.get(l.id).tr));
    else list.forEach(l => { const tr = rows.get(l.id).tr; if (!tr.isConnected) body.appendChild(tr); });
    const due = leads.filter(l => ['OVERDUE', 'Today'].includes(followStatus(l))).length;
    $('trCount').textContent = list.length + ' of ' + leads.length + ' leads · ' + due + ' due';
    $('trEmpty').style.display = list.length ? 'none' : '';
  }

  async function addLead(e) {
    e.preventDefault();
    const form = e.target;
    const name = form.businessName.value.trim();
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    if (!id) return;
    try {
      const ref = fs().doc(window.db, 'leads', id);
      const existing = await fs().getDoc(ref);
      if (existing.exists()) {
        const d = existing.data();
        toast('Already added by ' + (d.addedByName || d.addedByEmail) + ' on ' + d.dateAdded + '.');
        return;
      }
      await fs().setDoc(ref, {
        businessName: name,
        industry: form.industry.value.trim(),
        phone: form.phone.value.trim(),
        email: '', notes: '',
        stage: 'Not Contacted',
        dateAdded: today(),
        addedByEmail: me.email,
        addedByName: me.name,
        activeRep: me.name,
        assignedName: firstName(),
        assignedEmail: me.email
      });
      form.reset();
      toast(name + ' added.');
    } catch (err) {
      console.error('Failed to add lead:', err);
      toast('Could not add the lead. Check your connection and try again.');
    }
  }

  function exportCsv() {
    const cell = v => {
      let s = String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const stageLabel = v => (STAGES.find(s => s[0] === v) || [v, v])[1];
    const lines = [LEAD_COLS.map(c => cell(c.t)).join(',')].concat(visibleLeads().map(l =>
      LEAD_COLS.map(c => cell(c.k === 'stage' ? stageLabel(valueOf(l, c)) : valueOf(l, c))).join(',')));
    const a = el('a', { download: 'boring-project-leads-' + today() + '.csv' });
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }));
    a.click();
  }

  /* ---------- Clients ---------- */

  function fees(c) {
    const p = price(c.plan);
    if (!p) return null;
    return { monthly: p[1], setup: c.plan === 'One-time' ? Number(c.oneTimeAmount) || 0 : p[2] };
  }

  // Same formula as the spreadsheet: 20% of first payment, 10% monthly up to
  // 12 months, 20% of setup, Alex 5% after month 12. Joseph's closes pay none.
  function commission(c) {
    const f = fees(c);
    if (!f || c.closedBy === 'Joseph') return 0;
    const months = Number(c.monthsPaid) || 0;
    if (c.plan === 'One-time') return months >= 1 ? f.setup * 0.20 : 0;
    if (months < 1) return 0;
    return f.monthly * 0.20 + f.monthly * 0.10 * Math.min(months, 12) + f.setup * 0.20 +
      (c.closedBy === 'Alex' ? f.monthly * 0.05 * Math.max(months - 12, 0) : 0);
  }

  function transferStatus(c) {
    if (!c.plan) return '';
    if (!SITE_PLANS.includes(c.plan)) return 'n/a';
    return (Number(c.monthsPaid) || 0) >= 6 ? 'Yes' : 'Not yet';
  }

  function renderClients() {
    const body = $('trClientsBody');
    if (body.contains(document.activeElement)) return;
    const admin = me.role === 'admin';
    const input = (c, k, type, allowed, list) => {
      const ctl = el(list ? 'select' : 'input', list ? {} : { type: type || 'text' });
      if (list) options(ctl, list, c[k]); else ctl.value = c[k] === undefined || c[k] === null ? '' : c[k];
      ctl.disabled = !allowed;
      ctl.addEventListener('change', async () => {
        const v = type === 'number' ? Number(ctl.value) || 0 : ctl.value;
        const patch = { [k]: v };
        if (k === 'closedBy') patch.closedByEmail = emailFor(v);
        try { await fs().updateDoc(fs().doc(window.db, 'salesClients', c.id), patch); }
        catch (err) { console.error(err); toast('Could not save. Only Joseph can change that field.'); }
        ctl.blur();
        renderClients();
      });
      return el('td', {}, [ctl]);
    };
    const text = (t, cls) => el('td', { class: cls || 'tr-calc', text: t });
    let total = 0, monthlyTotal = 0;
    const list = clients.slice().sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    body.replaceChildren(...list.map(c => {
      const f = fees(c), earned = commission(c);
      total += earned; monthlyTotal += f ? f.monthly : 0;
      const oneTime = c.plan === 'One-time'
        ? input(c, 'oneTimeAmount', 'number', admin)
        : text(f ? money(f.setup) : '');
      return el('tr', {}, [
        text(c.businessName || '', 'tr-name'),
        input(c, 'plan', null, admin, PLANS),
        input(c, 'closedBy', null, admin, TEAM.map(p => p.name)),
        input(c, 'startDate', 'date', admin),
        text(f ? money(f.monthly) : ''),
        oneTime,
        input(c, 'monthsPaid', 'number', admin),
        text(money(earned)),
        text(transferStatus(c)),
        input(c, 'handoff', null, true, ['Yes', 'No']),
        input(c, 'notes', 'text', true)
      ]);
    }));
    $('trClientsEmpty').style.display = list.length ? 'none' : '';
    $('trClientsTotal').textContent = list.length + ' clients · ' + money(monthlyTotal) +
      ' a month · ' + money(total) + ' commission to date';
  }

  async function addClient(e) {
    e.preventDefault();
    const form = e.target;
    const name = form.businessName.value.trim();
    if (!name || !form.plan.value) return;
    const person = me.role === 'admin' ? form.closedBy.value : firstName();
    const email = emailFor(person);
    try {
      await fs().addDoc(fs().collection(window.db, 'salesClients'), {
        businessName: name, plan: form.plan.value, closedBy: person, closedByEmail: email,
        startDate: form.startDate.value || today(), monthsPaid: 0, oneTimeAmount: 0,
        handoff: 'No', notes: ''
      });
      form.reset();
      toast(name + ' added to Clients.');
    } catch (err) {
      console.error(err);
      toast('Could not add the client.');
    }
  }

  /* ---------- Scorecard: Q1 2027 ---------- */

  const WEEKS = Array.from({ length: 13 }, (_, i) => {
    const start = new Date(Date.UTC(2027, 0, 4 + i * 7));
    const end = new Date(Date.UTC(2027, 0, 11 + i * 7));
    const iso = d => d.toISOString().slice(0, 10);
    return {
      id: iso(start),
      from: i === 0 ? '2027-01-01' : iso(start), // Jan 1-3 starts count in week one
      to: iso(end),
      label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      target: Math.round(6 * (i + 1) / 13)
    };
  });

  function renderScorecard() {
    const body = $('trScoreBody');
    if (body.contains(document.activeElement)) return;
    const sum = { calls: 0, meetings: 0, quotes: 0, closed: 0, fees: 0 };
    const input = (w, k, type) => {
      const ctl = el('input', { type: type, 'aria-label': k + ' week of ' + w.label });
      const v = (weeks[w.id] || {})[k];
      ctl.value = v === undefined ? '' : v;
      ctl.addEventListener('change', async () => {
        const val = type === 'number' ? (ctl.value === '' ? '' : Number(ctl.value)) : ctl.value;
        try { await fs().setDoc(fs().doc(window.db, 'scorecard', w.id), { [k]: val }, { merge: true }); }
        catch (err) { console.error(err); toast('Could not save the scorecard.'); }
      });
      return el('td', {}, [ctl]);
    };
    const text = t => el('td', { class: 'tr-calc', text: String(t) });
    const trs = WEEKS.map(w => {
      const won = clients.filter(c => c.startDate >= w.from && c.startDate < w.to);
      const newFees = won.reduce((n, c) => n + (fees(c) ? fees(c).monthly : 0), 0);
      const d = weeks[w.id] || {};
      sum.calls += Number(d.calls) || 0; sum.meetings += Number(d.meetings) || 0;
      sum.quotes += Number(d.quotes) || 0; sum.closed += won.length; sum.fees += newFees;
      return el('tr', {}, [
        text(w.label), input(w, 'calls', 'number'), input(w, 'meetings', 'number'), input(w, 'quotes', 'number'),
        text(won.length), text(money(newFees)), text(2), text(w.target), text(sum.closed), input(w, 'stuck', 'text')
      ]);
    });
    trs.push(el('tr', { class: 'tr-total' }, [
      text('Q1 total'), text(sum.calls), text(sum.meetings), text(sum.quotes), text(sum.closed),
      text(money(sum.fees)), text(''), text(''), text(''), text('')
    ]));
    body.replaceChildren(...trs);
  }

  /* ---------- Page ---------- */

  const th = names => el('thead', {}, [el('tr', {}, names.map(n => el('th', { text: n })))]);

  function build() {
    const head = el('tr');
    LEAD_COLS.forEach(c => {
      const h = el('th', { text: c.t, style: 'min-width:' + c.w + 'px', tabindex: '0', title: 'Sort' });
      const go = () => {
        sort = { k: c.k, dir: sort.k === c.k ? -sort.dir : 1 };
        renderLeads();
      };
      h.addEventListener('click', go);
      h.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      head.appendChild(h);
    });
    $('trLeadsHead').replaceChildren(head);
    $('trIndustries').replaceChildren(...INDUSTRIES.map(i => el('option', { value: i })));
    options($('trStage'), STAGES.map(s => [s[0], s[1]]), '', 'All stages');
    options($('trWho'), TEAM.map(p => p.name).concat('Unassigned'), '', 'Everyone');
    ['trSearch', 'trStage', 'trWho', 'trStatus', 'trAge'].forEach(id => $(id).addEventListener('input', renderLeads));
    $('trExport').addEventListener('click', exportCsv);
    $('trAddLead').addEventListener('submit', addLead);
    $('trLeadsBody').addEventListener('focusout', () => setTimeout(renderLeads, 0));

    $('trClientsTable').prepend(th(['Business name', 'Plan', 'Closed by', 'Start date', 'Monthly fee',
      'Setup / one-time', 'Months paid', 'Commission to date', 'Site can transfer?', 'Handoff complete?', 'Notes']));
    const add = $('trAddClient');
    options(add.plan, PLANS, '', 'Plan');
    options(add.closedBy, TEAM.map(p => p.name), firstName(), false);
    add.closedBy.hidden = me.role !== 'admin';
    add.addEventListener('submit', addClient);

    $('trScoreTable').prepend(th(['Week of', 'Calls and follow-ups', 'Meetings held', 'Quotes sent', 'Clients closed',
      'New monthly fees', 'Meeting target', 'Close target (running)', 'Closed running total', 'What got stuck']));

    $('trPriceTable').replaceChildren(th(['Plan', 'Monthly fee', 'Setup fee']), el('tbody', {},
      PRICES.map(p => el('tr', {}, [el('td', { text: p[0] }), el('td', { text: money(p[1]) }), el('td', { text: money(p[2]) })]))));
    $('trStageList').replaceChildren(...STAGES.map(s =>
      el('li', {}, [el('b', { text: s[1] }), document.createTextNode(' ' + s[2])])));

    const tabs = Array.from(document.querySelectorAll('.tr-tab'));
    tabs.forEach(tab => tab.addEventListener('click', () => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      document.querySelectorAll('.tr-pane').forEach(p => { p.hidden = p.id !== 'tr-' + tab.dataset.tab; });
    }));
    $('trThreadToggle').addEventListener('click', () => {
      const hidden = document.querySelector('.leads-layout').classList.toggle('tr-no-thread');
      $('trThreadToggle').textContent = hidden ? 'Show team thread' : 'Hide team thread';
    });
  }

  function listen(ref, apply, label) {
    fs().onSnapshot(ref, snap => {
      const list = [];
      snap.forEach(d => list.push(Object.assign({ id: d.id }, d.data())));
      apply(list);
    }, err => {
      console.error(label + ' failed to load:', err);
      toast(label + ' could not load. Refresh, or ask Joseph to check access rules.');
    });
  }

  window.initSalesTracker = function (user) {
    me = user;
    build();
    const col = name => fs().collection(window.db, name);
    listen(col('leads'), list => { leads = list; renderLeads(); }, 'Leads');
    // Reps may only read clients they closed, so the query has to say so.
    const clientRef = me.role === 'admin' ? col('salesClients')
      : fs().query(col('salesClients'), fs().where('closedByEmail', '==', me.email));
    listen(clientRef, list => { clients = list; renderClients(); renderScorecard(); }, 'Clients');
    listen(col('scorecard'), list => {
      weeks = Object.fromEntries(list.map(d => [d.id, d]));
      renderScorecard();
    }, 'Scorecard');
    renderScorecard();
  };
})();
