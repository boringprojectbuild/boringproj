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

  // The exact Google listing if we have it, otherwise a Maps search.
  function mapUrl(l) {
    if (/^https?:\/\//i.test(l.sourceUrl || '')) return l.sourceUrl;
    const q = l.address || l.businessName + ' ' + (l.area || 'San Antonio TX');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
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
      renderPanel();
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
      if (col.type === 'name') {
        ctl = el('button', { type: 'button', class: 'tr-open' });
        ctl.addEventListener('click', () => openPanel(id));
      } else if (col.type === 'calc') {
        ctl = el('span');
      } else if (col.type === 'select' || col.type === 'stage' || col.type === 'assign') {
        ctl = el('select', { 'aria-label': col.t });
      } else {
        const type = col.type === 'date' ? 'date' : col.type === 'number' ? 'number' : 'text';
        ctl = el('input', { type: type, 'aria-label': col.t });
        if (col.k === 'rating') ctl.step = '0.1';
        if (col.type === 'list') ctl.setAttribute('list', 'trIndustries');
      }
      if (col.type !== 'calc' && col.type !== 'name') ctl.addEventListener('change', () => onLeadEdit(id, col, ctl.value, ctl));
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

  // Fills table cells and the window's fields from a lead.
  function paintCells(cells, l) {
    const editable = canEdit(l);
    cells.forEach(({ col, td, ctl }) => {
      let v = valueOf(l, col);
      if (col.type === 'name' && ctl.tagName === 'BUTTON') {
        ctl.textContent = ctl.title = v;
        return;
      }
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
        const href = col.type === 'url' ? webUrl(v) : mapUrl(l);
        a.hidden = !href;
        if (href) a.href = href;
      }
      ctl.classList.toggle('tr-blank', v === '');
      ctl.title = String(v);
      ctl.disabled = !(editable || claimable);
    });
  }

  function paintRow(row, l) {
    paintCells(row.cells, l);
    let link = row.cells[0].td.querySelector('.tr-link');
    if (!link) {
      link = el('a', { class: 'tr-link', target: '_blank', rel: 'noopener', title: 'Open in Google Maps', text: 'Map ↗' });
      row.cells[0].td.firstChild.appendChild(link);
    }
    link.href = mapUrl(l);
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
      const open = el('button', { type: 'button', class: 'tr-open', text: c.businessName || '(no name)' });
      open.addEventListener('click', () => {
        const l = leadFor(c);
        openPanel(l ? l.id : c.id);
      });
      return el('tr', {}, [
        el('td', { class: 'tr-name' }, [open]),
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

  /* ---------- Lead and client window ---------- */

  const TYPES = ['Call', 'Text', 'Email', 'Visit', 'Meeting', 'Voice note'];
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const drafts = new Map(); // lead or client id -> unsaved log entry
  let openId = null;
  let panel = null;       // the window's live parts
  let rec = null;         // { id, engine, on, started, timer }
  let tray = [];

  const matches = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const clientFor = l => clients.find(c => c.id === l.id || matches(c.businessName, l.businessName));
  const leadFor = c => leads.find(l => l.id === c.id || matches(l.businessName, c.businessName));
  const nameOf = id => (leads.find(l => l.id === id) || clients.find(c => c.id === id) || {}).businessName || '';

  function draftFor(id) {
    if (!drafts.has(id)) drafts.set(id, { type: 'Call', recap: '', transcript: '', nextStep: '', nextFollowUp: '', touch: true });
    return drafts.get(id);
  }

  function niceDate(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00Z');
    if (isNaN(d)) return iso;
    const days = Math.round((new Date(today() + 'T12:00:00Z') - d) / 86400000);
    const ago = days === 0 ? 'today' : days === 1 ? 'yesterday' : days > 1 ? days + ' days ago' : '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) +
      (ago ? ' (' + ago + ')' : '');
  }

  const clip = (t, n) => t.length > n ? t.slice(0, n).trim() + '…' : t;

  function openPanel(id) {
    if (rec && rec.id !== id) stopRecording();
    openId = id;
    tray = [id].concat(tray.filter(x => x !== id)).slice(0, 5);
    buildPanel();
    renderTray();
  }

  function closePanel() {
    if (rec) stopRecording();
    if (panel) panel.root.remove();
    panel = null;
    openId = null;
    renderTray();
  }

  // Recently opened names, so a window can be reopened in one click.
  function renderTray() {
    const bar = $('trTray');
    const shown = openId ? [] : tray.filter(id => nameOf(id));
    bar.hidden = !shown.length;
    bar.replaceChildren(...shown.map(id => {
      const d = drafts.get(id);
      const unsaved = d && (d.recap || d.transcript);
      const b = el('button', { type: 'button', class: 'tr-chip', text: nameOf(id) + (unsaved ? ' • not saved' : '') });
      b.addEventListener('click', () => openPanel(id));
      return b;
    }));
  }

  function fieldFor(id, col) {
    let ctl;
    if (col.type === 'calc') ctl = el('span');
    else if (col.type === 'select' || col.type === 'stage' || col.type === 'assign') ctl = el('select', { 'aria-label': col.t });
    else if (col.k === 'notes' || col.k === 'flag') ctl = el('textarea', { rows: '3', 'aria-label': col.t });
    else {
      ctl = el('input', { type: col.type === 'date' ? 'date' : col.type === 'number' ? 'number' : 'text', 'aria-label': col.t });
      if (col.k === 'rating') ctl.step = '0.1';
      if (col.type === 'list') ctl.setAttribute('list', 'trIndustries');
    }
    if (col.type !== 'calc') ctl.addEventListener('change', () => onLeadEdit(id, col, ctl.value, ctl));
    const holder = el('label', { class: 'tr-field' + (col.k === 'notes' || col.k === 'flag' || col.k === 'address' ? ' tr-wide' : '') },
      [el('span', { class: 'tr-label', text: col.t }), ctl]);
    if (col.type === 'url' || col.type === 'address') {
      holder.appendChild(el('a', { class: 'tr-link', target: '_blank', rel: 'noopener',
        text: col.type === 'url' ? 'Open ↗' : 'Map ↗' }));
    }
    return { col, td: holder, ctl };
  }

  const section = (title, kids) => el('section', { class: 'tr-sec' }, [el('h4', { text: title })].concat(kids));

  // Drag by the top bar, resize from any edge or corner, like a Mac window.
  // box stays null (the default spot) until the window is first moved.
  let box = null;
  try { box = JSON.parse(localStorage.getItem('trWindow')); } catch (e) { /* storage blocked */ }
  const MIN_W = 340, MIN_H = 300;
  const keep = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

  function placeWindow(root) {
    if (!box) { root.style.cssText = ''; return; }
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const w = keep(box.w, Math.min(MIN_W, vw), vw), h = keep(box.h, Math.min(MIN_H, vh), vh);
    Object.assign(root.style, { left: keep(box.x, 0, vw - w) + 'px', top: keep(box.y, 0, vh - h) + 'px',
      width: w + 'px', height: h + 'px', right: 'auto', bottom: 'auto' });
  }

  const saveWindow = () => {
    try { localStorage.setItem('trWindow', JSON.stringify(box)); } catch (e) { /* storage blocked */ }
  };

  // edges is '' to move, or any of n, s, e, w to resize.
  function grab(root, handle, edges) {
    handle.addEventListener('pointerdown', down => {
      if (down.button !== 0 || down.target.closest('button')) return;
      down.preventDefault();
      const r = root.getBoundingClientRect();
      handle.setPointerCapture(down.pointerId);
      const move = e => {
        const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
        const dx = e.clientX - down.clientX, dy = e.clientY - down.clientY;
        let x = r.left, y = r.top, w = r.width, h = r.height;
        if (!edges) { x = keep(r.left + dx, 0, vw - w); y = keep(r.top + dy, 0, vh - h); }
        if (edges.includes('e')) w = keep(r.width + dx, MIN_W, vw - r.left);
        if (edges.includes('s')) h = keep(r.height + dy, MIN_H, vh - r.top);
        if (edges.includes('w')) { x = keep(r.left + dx, 0, r.right - MIN_W); w = r.right - x; }
        if (edges.includes('n')) { y = keep(r.top + dy, 0, r.bottom - MIN_H); h = r.bottom - y; }
        box = { x, y, w, h };
        placeWindow(root);
      };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('lostpointercapture', up);
        saveWindow();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('lostpointercapture', up);
    });
  }

  function makeWindow(root, bar) {
    grab(root, bar, '');
    bar.title = 'Drag to move. Double-click to put it back.';
    bar.addEventListener('dblclick', e => {
      if (e.target.closest('button')) return;
      box = null;
      placeWindow(root);
      saveWindow();
    });
    ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].forEach(edges => {
      const handle = el('div', { class: 'tr-grip tr-grip-' + edges, 'aria-hidden': 'true' });
      grab(root, handle, edges);
      root.appendChild(handle);
    });
    placeWindow(root);
  }

  function buildPanel() {
    if (panel) panel.root.remove();
    const id = openId;
    const lead = leads.find(l => l.id === id);
    const title = el('h3');
    const sub = el('div', { class: 'tr-sub' });
    const close = el('button', { type: 'button', class: 'tr-btn', text: 'Close' });
    close.addEventListener('click', closePanel);
    const scroll = el('div', { class: 'tr-panel-body' });
    const root = el('aside', { class: 'tr-panel', role: 'dialog', 'aria-label': 'Lead details' },
      [el('header', {}, [el('div', {}, [title, sub]), close]), scroll]);
    makeWindow(root, root.firstChild);
    panel = { root, title, sub, hasLead: !!lead, fields: [] };

    if (lead) {
      panel.reminder = el('div', { class: 'tr-remind' });
      panel.actions = el('div', { class: 'tr-actions' });
      panel.history = el('div');
      panel.fields = LEAD_COLS.map(c => fieldFor(id, c));
      scroll.append(panel.reminder, panel.actions, logSection(id),
        section('Details', [el('div', { class: 'tr-grid' }, panel.fields.map(f => f.td))]));
    }
    panel.client = el('div');
    scroll.appendChild(panel.client);
    if (lead) scroll.appendChild(section('History', [panel.history]));
    else scroll.appendChild(contactButton(id));
    document.body.appendChild(root);
    renderPanel();
    close.focus();
  }

  // A client typed in by hand has no lead record to hold contact details.
  function contactButton(id) {
    const b = el('button', { type: 'button', class: 'tr-primary', text: 'Add contact details for this client' });
    b.addEventListener('click', async () => {
      const c = clients.find(x => x.id === id);
      if (!c) return;
      const slug = c.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      try {
        const ref = fs().doc(window.db, 'leads', slug);
        if (!(await fs().getDoc(ref)).exists()) {
          await fs().setDoc(ref, {
            businessName: c.businessName, stage: 'Won', planInterest: c.plan, email: '', phone: '', notes: '',
            dateAdded: today(), addedByEmail: me.email, addedByName: me.name, activeRep: me.name,
            assignedName: c.closedBy || firstName(), assignedEmail: c.closedByEmail || me.email
          });
        }
        openPanel(slug);
      } catch (err) {
        console.error(err);
        toast('Could not add the contact record.');
      }
    });
    return b;
  }

  function contactLinks(l) {
    const d = draftFor(l.id);
    const make = (text, type, href, missing) => {
      const a = el('a', { class: 'tr-act', text: text });
      if (!href) {
        a.classList.add('tr-off');
        a.title = missing;
      } else {
        a.href = href;
        if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
        a.addEventListener('click', () => {
          d.type = type;
          if (panel && openId === l.id) panel.type.value = type;
          toast('When you are done, save what happened under Log it.');
        });
      }
      return a;
    };
    const account = /@gmail\.com$/i.test(me.email) ? '&authuser=' + encodeURIComponent(me.email) : '';
    const phone = String(l.phone || '').replace(/[^\d+]/g, '');
    // Start the first email from the saved outreach draft.
    let subject = '', body = '';
    if (l.outreachDraft && !(l.activity || []).length) {
      const m = String(l.outreachDraft).match(/^\s*subject:\s*(.*)\r?\n([\s\S]*)$/i);
      subject = m ? m[1].trim() : '';
      body = (m ? m[2] : l.outreachDraft).trim();
    }
    const mail = l.email && 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(l.email) +
      '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body) + account;
    const meet = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
      encodeURIComponent('boring project. x ' + l.businessName) +
      (l.email ? '&add=' + encodeURIComponent(l.email) : '') + account;
    const go = (text, href, missing) => {
      const a = make(text, d.type, '', missing);
      if (href) { a.className = 'tr-act'; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.title = ''; }
      return a;
    };
    return [
      go('Map', mapUrl(l)),
      go('Website', webUrl(l.websiteUrl || ''), 'No website on file'),
      make('Email', 'Email', mail, 'Add an email first'),
      make('Call', 'Call', phone && 'tel:' + phone, 'Add a phone number first'),
      make('Text', 'Text', phone && 'sms:' + phone, 'Add a phone number first'),
      make('Schedule meet', 'Meeting', meet)
    ];
  }

  function logSection(id) {
    const d = draftFor(id);
    const bind = (ctl, key) => {
      ctl.value = d[key];
      ctl.addEventListener('input', () => { d[key] = ctl.value; });
      return ctl;
    };
    const type = el('select', { 'aria-label': 'Type of contact' });
    options(type, TYPES, d.type, false);
    type.addEventListener('change', () => {
      d.type = type.value;
      d.touch = panel.touch.checked = d.type !== 'Voice note';
    });
    const recap = bind(el('textarea', { rows: '3', placeholder: 'What did you talk about?', 'aria-label': 'What you discussed' }), 'recap');
    const transcript = bind(el('textarea', { rows: '5', placeholder: 'Recorded words show up here. You can fix mistakes before saving.', 'aria-label': 'Transcript' }), 'transcript');
    const nextStep = bind(el('input', { type: 'text', placeholder: 'Set a new next step', 'aria-label': 'New next step' }), 'nextStep');
    const nextDate = bind(el('input', { type: 'date', 'aria-label': 'New follow-up date', title: 'Next follow-up date' }), 'nextFollowUp');
    const touch = el('input', { type: 'checkbox' });
    touch.checked = d.touch;
    touch.addEventListener('change', () => { d.touch = touch.checked; });
    const record = el('button', { type: 'button', class: 'tr-record' });
    const status = el('span', { class: 'tr-recstatus' });
    record.addEventListener('click', () => rec ? stopRecording() : startRecording(id));
    const save = el('button', { type: 'button', class: 'tr-primary', text: 'Save to history' });
    save.addEventListener('click', () => saveEntry(id, save));
    transcript.readOnly = !!rec && rec.id === id;
    Object.assign(panel, { type, recap, transcript, nextStep, nextDate, touch, record, status });
    paintRecorder();
    return section('Log it', [
      el('div', { class: 'tr-recrow' }, [record, status]),
      el('p', { class: 'tr-hint', text: 'Phone on speaker next to the laptop. Tell them you are recording first.' }),
      transcript, type, recap,
      el('div', { class: 'tr-two' }, [nextStep, nextDate]),
      el('label', { class: 'tr-check' }, [touch, el('span', { text: 'Count as a touch and set Last contact to today' })]),
      save
    ]);
  }

  function paintRecorder() {
    if (!panel || !panel.record) return;
    const on = !!rec && rec.id === openId;
    panel.record.textContent = on ? '■ Stop recording' : '● Record';
    panel.record.classList.toggle('tr-live', on);
    panel.record.disabled = !Speech;
    if (!Speech) panel.status.textContent = 'Recording works in Chrome. You can still type a recap.';
    else if (!on) panel.status.textContent = '';
  }

  // Live speech to text using the browser's own recognition. No audio is saved.
  function startRecording(id) {
    if (!Speech) return;
    const engine = new Speech();
    engine.continuous = true;
    engine.interimResults = true;
    engine.lang = 'en-US';
    const session = { id, engine, on: true, started: Date.now(), heard: '' };
    const d = draftFor(id);
    engine.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const words = e.results[i][0].transcript;
        if (e.results[i].isFinal) d.transcript = (d.transcript ? d.transcript.trimEnd() + ' ' : '') + words.trim();
        else interim += words;
      }
      session.heard = interim;
      if (panel && openId === id) {
        panel.transcript.value = (d.transcript + ' ' + interim).trim();
        panel.transcript.scrollTop = panel.transcript.scrollHeight;
      }
    };
    engine.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      toast(e.error === 'not-allowed' ? 'Allow the microphone for this site, then press Record again.'
        : 'Recording stopped (' + e.error + '). What was captured is still here.');
      stopRecording();
    };
    // The browser ends a session after a pause, so start it again until Stop.
    engine.onend = () => {
      if (session.heard) { d.transcript = (d.transcript + ' ' + session.heard).trim(); session.heard = ''; }
      if (session.on) {
        try { engine.start(); } catch (err) { console.error(err); stopRecording(); }
      } else if (panel && openId === id) panel.transcript.value = d.transcript;
    };
    try { engine.start(); } catch (err) { console.error(err); toast('Could not start recording.'); return; }
    rec = session;
    session.timer = setInterval(() => {
      if (!panel || openId !== id) return;
      const s = Math.floor((Date.now() - session.started) / 1000);
      panel.status.textContent = 'Recording ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }, 500);
    if (panel) { panel.status.textContent = 'Recording 0:00'; panel.transcript.readOnly = true; }
    paintRecorder();
  }

  function stopRecording() {
    if (!rec) return;
    const session = rec;
    rec = null;
    session.on = false;
    clearInterval(session.timer);
    session.engine.stop();
    if (panel && panel.transcript) panel.transcript.readOnly = false;
    paintRecorder();
  }

  async function saveEntry(id, button) {
    const l = leads.find(x => x.id === id);
    if (!l) return;
    if (rec) return toast('Press Stop recording first.');
    if (!canEdit(l)) return toast('Claim this lead first: pick your name under Assigned to.');
    const d = draftFor(id);
    if (!d.recap.trim() && !d.transcript.trim() && !d.touch) return toast('Nothing to save yet.');
    const entry = { at: Date.now(), date: today(), by: firstName(), type: d.type,
      recap: d.recap.trim(), transcript: d.transcript.trim().slice(0, 40000) };
    const patch = { activity: fs().arrayUnion(entry) };
    if (d.touch) {
      patch.lastContact = today();
      patch.touches = (Number(l.touches) || 0) + 1;
      if ((l.stage || 'Not Contacted') === 'Not Contacted') patch.stage = 'Reached Out';
    }
    if (d.nextStep.trim()) patch.nextStep = d.nextStep.trim();
    if (d.nextFollowUp) patch.nextFollowUp = d.nextFollowUp;
    button.disabled = true;
    try {
      await fs().updateDoc(fs().doc(window.db, 'leads', id), patch);
      drafts.delete(id);
      if (openId === id) buildPanel();
      toast('Saved.' + (d.nextFollowUp || l.nextFollowUp ? '' : ' Set a next follow-up date.'));
    } catch (err) {
      console.error('Log save failed:', err);
      toast('Could not save. Your notes are still here.');
    }
    button.disabled = false;
  }

  function paintReminder(box, l) {
    const list = (l.activity || []).slice().sort((a, b) => b.at - a.at);
    const last = list[0];
    const talked = list.find(e => e.recap || e.transcript);
    const line = (label, text) => el('p', {}, [el('b', { text: label + ' ' }), document.createTextNode(text)]);
    const lines = [];
    const date = last && (!l.lastContact || last.date >= l.lastContact) ? last.date : l.lastContact;
    lines.push(line('Last contact:', date
      ? niceDate(date) + (last && last.date === date ? ', ' + last.type.toLowerCase() + ' by ' + last.by : '')
      : 'none yet'));
    if (talked) lines.push(line('Talked about:', clip(talked.recap || talked.transcript, 240)));
    else if (l.notes) lines.push(line('From notes:', clip(l.notes, 240)));
    else if (l.flag) lines.push(line('Lead with:', l.flag));
    lines.push(line('Next:', [l.nextStep, l.nextFollowUp && niceDate(l.nextFollowUp)].filter(Boolean).join(' · ') || 'nothing set'));
    const status = followStatus(l);
    box.classList.toggle('tr-late', status === 'OVERDUE');
    if (status === 'OVERDUE' || status === 'Today') {
      lines.unshift(el('p', { class: 'tr-flag', text: status === 'Today' ? 'Follow up today' : 'Follow-up is overdue' }));
    }
    box.replaceChildren(...lines);
  }

  function paintHistory(box, l) {
    const list = (l.activity || []).slice().sort((a, b) => b.at - a.at);
    const key = list.map(e => e.at).join();
    if (box.dataset.key === key && box.childNodes.length) return; // keep transcripts open
    box.dataset.key = key;
    box.replaceChildren(...(list.length ? list.map(e => {
      const kids = [el('b', { text: e.type + ' · ' + niceDate(e.date) + ' · ' + e.by })];
      if (e.recap) kids.push(el('p', { text: e.recap }));
      if (e.transcript) kids.push(el('details', {}, [el('summary', { text: 'Transcript' }), el('p', { text: e.transcript })]));
      return el('div', { class: 'tr-entry' }, kids);
    }) : [el('p', { class: 'tr-hint', text: 'Nothing logged yet.' })]));
  }

  function paintClient(box, c) {
    if (box.contains(document.activeElement)) return;
    if (!c) return box.replaceChildren();
    const f = fees(c);
    const edit = (label, ctl, k) => {
      ctl.value = c[k] || '';
      ctl.addEventListener('change', async () => {
        try { await fs().updateDoc(fs().doc(window.db, 'salesClients', c.id), { [k]: ctl.value }); }
        catch (err) { console.error(err); toast('Could not save the client record.'); }
      });
      return el('label', { class: 'tr-field' }, [el('span', { class: 'tr-label', text: label }), ctl]);
    };
    const show = (label, v) => el('label', { class: 'tr-field' },
      [el('span', { class: 'tr-label', text: label }), el('span', { text: v })]);
    const handoff = el('select', {});
    options(handoff, ['Yes', 'No'], c.handoff);
    box.replaceChildren(section('Client account', [el('div', { class: 'tr-grid' }, [
      show('Plan', c.plan || ''), show('Monthly fee', f ? money(f.monthly) : ''),
      show('Start date', c.startDate || ''), show('Months paid', String(c.monthsPaid || 0)),
      edit('Handoff complete?', handoff, 'handoff'), edit('Client notes', el('input', { type: 'text' }), 'notes')
    ])]));
  }

  // Refreshes the open window without rebuilding it, so typing is never lost.
  function renderPanel() {
    if (!panel) return;
    const l = leads.find(x => x.id === openId);
    if (!!l !== panel.hasLead) return buildPanel();
    const c = l ? clientFor(l) : clients.find(x => x.id === openId);
    if (!l && !c) return closePanel();
    panel.title.textContent = (l || c).businessName;
    if (l) {
      const stage = STAGES.find(s => s[0] === (l.stage || 'Not Contacted'));
      panel.sub.textContent = [stage ? stage[1] : l.stage, l.ownerName, l.phone].filter(Boolean).join(' · ');
      paintCells(panel.fields, l);
      paintReminder(panel.reminder, l);
      if (!panel.actions.contains(document.activeElement)) panel.actions.replaceChildren(...contactLinks(l));
      paintHistory(panel.history, l);
    } else {
      panel.sub.textContent = 'Client';
    }
    paintClient(panel.client, c);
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
    window.addEventListener('resize', () => { if (panel) placeWindow(panel.root); });
    document.body.appendChild($('trToast'));
    document.querySelector('.leads-table-card').appendChild(el('div', { id: 'trTray', class: 'tr-tray', hidden: '' }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel) closePanel(); });
    window.addEventListener('beforeunload', e => {
      if (rec || [...drafts.values()].some(d => d.recap || d.transcript)) e.preventDefault();
    });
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
    if ($('trAddLead')) $('trAddLead').addEventListener('submit', addLead);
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
    listen(col('leads'), list => { leads = list; renderLeads(); renderPanel(); renderTray(); }, 'Leads');
    // Reps may only read clients they closed, so the query has to say so.
    const clientRef = me.role === 'admin' ? col('salesClients')
      : fs().query(col('salesClients'), fs().where('closedByEmail', '==', me.email));
    listen(clientRef, list => { clients = list; renderClients(); renderScorecard(); renderPanel(); }, 'Clients');
    listen(col('scorecard'), list => {
      weeks = Object.fromEntries(list.map(d => [d.id, d]));
      renderScorecard();
    }, 'Scorecard');
    renderScorecard();
  };
})();
