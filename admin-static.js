/* Global Vertical — static (GitHub Pages) rate console */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const PASS_HASH = '265e38ec4f09676c661cd6a1c9d6399ac9d29adf95f64008e8964e2772f732ca';
  const rates = window.GV_RATES;
  const base = window.GV_SETTINGS;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('gv-settings') || '{}'); } catch (e) { saved = {}; }
  let settings = Object.assign({}, base, saved);
  settings.margin = Object.assign({}, base.margin, saved.margin || {});
  let quotes = [];
  try { quotes = JSON.parse(localStorage.getItem('gv-quotes') || '[]'); } catch (e) { quotes = []; }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 3000);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: '2-digit' });
  }
  function fmtTime(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleString('en-CA', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /* ------------------------------ render ------------------------------ */
  function marginLabels() {
    const tiers = (settings.margin && settings.margin.kgTiers) || [];
    let prev = 0;
    return tiers.map((t) => {
      const label = t.upTo == null ? prev + '+ kg' : (prev === 0 ? '< ' + t.upTo + ' kg' : prev + '–' + t.upTo + ' kg');
      prev = t.upTo == null ? prev : t.upTo;
      return label;
    });
  }

  function render() {
    $('#topVersion').textContent = 'rates ' + rates.meta.version;
    $('#statVersion').textContent = rates.meta.version;
    $('#statUpdated').textContent = rates.meta.parsedAt ? 'parsed ' + fmtDate(rates.meta.parsedAt) : '—';
    $('#statFx').textContent = Number(settings.fx).toFixed(2);
    $('#statQuotes').textContent = quotes.length;
    $('#statLanes').textContent = Object.keys(rates.channels).length;

    const labels = marginLabels();
    $('#marginTable tbody').innerHTML = (settings.margin.kgTiers || []).map((t, i) =>
      `<tr><td>${labels[i]}</td><td>${t.pct}%</td><td>${(Number(settings.fx) * (1 + t.pct / 100)).toFixed(3)}</td></tr>`).join('');

    $('#marginEditor').innerHTML = (settings.margin.kgTiers || []).map((t, i) =>
      `<label class="m-item"><span>${labels[i]}</span><input type="number" min="8" max="20" step="1" value="${t.pct}" data-margin="${i}"></label>`).join('') +
      '<span class="m-hint">Local preview only — publish rates-data.js to change the live card.</span>';

    const samples = window.GVPricing.sampleRates(rates, settings);
    const labelsMap = {
      vancouver: 'Vancouver / BC', calgary: 'Calgary · Edmonton / AB', winnipeg: 'Winnipeg / MB',
      toronto: 'Toronto & GTA / ON', ottawa: 'Ottawa / ON', montreal: 'Montreal / QC', quebec: 'Quebec City / QC'
    };
    const tiers = ['seaStd', 'seaFast', 'airExpr', 'airPriority'];
    $('#rateMatrix tbody').innerHTML = Object.keys(labelsMap).map((region) => {
      const opts = samples[region] || [];
      const cells = tiers.map((k) => {
        const o = opts.find((x) => x.key === k);
        if (!o) return '<td class="muted">—</td>';
        return `<td><div class="cell-usd">$${Number(o.unitUsd).toFixed(2)}<small>RMB ${Number(o.rateRmb).toFixed(2)} / kg · ${o.marginPct}%</small></div></td>`;
      }).join('');
      return `<tr><td><b>${labelsMap[region]}</b></td>${cells}</tr>`;
    }).join('');

    renderLatest();
    renderRecords(quotes);

    $('#fxInput').value = Number(settings.fx).toFixed(2);
    $('#validityInput').value = settings.validityDays;
  }

  function renderLatest() {
    if (!quotes.length) {
      $('#latestQuotes').innerHTML = '<p class="card-note" style="margin:0">No quotes yet on this device.</p>';
      return;
    }
    $('#latestQuotes').innerHTML = quotes.slice(0, 5).map((q) => {
      const best = (q.plans || []).filter((o) => o.available).sort((a, b) => a.priceUsd - b.priceUsd)[0];
      return `<div class="latest-row">
        <div><div class="latest-p">${esc(q.input.product || '')}</div>
        <div class="latest-m">${esc(q.ref)} · ${esc(q.input.city || q.input.postal || '')} · ${Number(q.input.weightKg)} kg</div></div>
        <div class="latest-v">${best ? '$' + best.priceUsd : '—'}<small>${best ? esc(best.nameEn) : ''}</small></div>
      </div>`;
    }).join('');
  }

  function renderRecords(list) {
    $('#recordsTable tbody').innerHTML = list.map((q) => {
      const p = (k) => {
        const o = (q.plans || []).find((x) => x.key === k);
        return o ? o.priceUsd : null;
      };
      return `<tr data-ref="${esc(q.ref)}">
        <td class="muted">${fmtTime(q.createdAt)}</td>
        <td class="ref">${esc(q.ref)}</td>
        <td>${esc(q.input.product || '')}<div class="muted">${esc(q.input.customer || '')}</div></td>
        <td>${esc(q.input.city || '')}<div class="muted">${esc(q.input.postal || '')} · ${esc(q.regionLabelEn || '')}</div></td>
        <td class="num">${Number(q.input.weightKg)} kg<div class="muted">${Number(q.input.cbm)} CBM</div></td>
        <td>${p('pickup') ? '$' + p('pickup') : '—'}</td>
        <td>${p('seaStd') ? '$' + p('seaStd') : '—'}</td>
        <td>${p('airExpr') ? '$' + p('airExpr') : '—'}</td>
        <td class="muted">›</td>
      </tr>`;
    }).join('');
    $('#recordsNote').textContent = `${list.length} record(s) on this device · stored in this browser, export the CSV to keep a copy`;
  }

  /* ------------------------------- auth ------------------------------- */
  async function login(e) {
    e.preventDefault();
    const hash = await sha256($('#password').value);
    if (hash !== PASS_HASH) {
      $('#loginError').textContent = 'Wrong password.';
      return;
    }
    sessionStorage.setItem('gv-admin-static', '1');
    showAdmin();
  }

  function showAdmin() {
    $('#loginView').hidden = true;
    $('#adminView').hidden = false;
    render();
  }

  function logout() {
    sessionStorage.removeItem('gv-admin-static');
    $('#adminView').hidden = true;
    $('#loginView').hidden = false;
    $('#password').value = '';
  }

  /* ----------------------------- settings ----------------------------- */
  function saveSettings() {
    const fx = Number($('#fxInput').value);
    const validityDays = Number($('#validityInput').value);
    if (!(fx >= 4 && fx <= 12)) return toast('FX must be between 4 and 12.');
    const kgTiers = $$('[data-margin]').map((el, i) => ({
      upTo: settings.margin.kgTiers[i].upTo,
      pct: Math.max(8, Math.min(20, Number(el.value) || 8))
    }));
    saved = { fx, validityDays, margin: { kgTiers } };
    localStorage.setItem('gv-settings', JSON.stringify(saved));
    settings = Object.assign({}, base, saved);
    settings.margin = Object.assign({}, base.margin, saved.margin);
    render();
    toast('Saved locally — new quotes in this browser use it.');
  }

  function exportCsv() {
    const head = ['ref', 'created_at', 'valid_until', 'customer', 'product', 'weight_kg', 'cbm', 'postal', 'city', 'region', 'address_type', 'cargo_type', 'chargeable_kg', 'pickup_usd', 'sea_usd', 'air_usd'];
    const escv = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [head.join(',')];
    quotes.forEach((q) => {
      const p = (k) => {
        const o = (q.plans || []).find((x) => x.key === k);
        return o ? o.priceUsd : '';
      };
      lines.push([q.ref, q.createdAt, q.validUntil, q.input.customer, q.input.product, q.input.weightKg, q.input.cbm,
        q.input.postal, q.input.city, q.region, q.input.addressType, q.input.cargoType, q.chargeableKg,
        p('pickup'), p('seaStd'), p('airExpr')].map(escv).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'global-vertical-quotes.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  /* -------------------------------- boot ------------------------------- */
  function initTabs() {
    $$('.tab').forEach((tab) => tab.addEventListener('click', () => {
      $$('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      $$('.panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab.dataset.tab));
    }));
    $$('[data-goto]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const t = $(`.tab[data-tab="${a.dataset.goto}"]`);
      if (t) t.click();
    }));
  }

  function init() {
    initTabs();
    $('#loginForm').addEventListener('submit', login);
    $('#logoutBtn').addEventListener('click', logout);
    $('#saveSettings').addEventListener('click', saveSettings);
    $('#exportCsv').addEventListener('click', exportCsv);
    $('#searchInput').addEventListener('input', (e) => {
      const needle = e.target.value.trim().toLowerCase();
      const filtered = needle ? quotes.filter((q) => [q.ref, q.input.product, q.input.city, q.input.postal]
        .join(' ').toLowerCase().includes(needle)) : quotes;
      renderRecords(filtered);
    });
    $('#recordsTable').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-ref]');
      if (tr) window.open('print.html?ref=' + encodeURIComponent(tr.dataset.ref), '_blank');
    });
    if (sessionStorage.getItem('gv-admin-static') === '1') showAdmin();
    else setTimeout(() => $('#password') && $('#password').focus(), 200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
