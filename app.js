/* Global Vertical — quote desk client */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const state = {
    lang: localStorage.getItem('gv-lang') === 'zh' ? 'zh' : 'en',
    meta: null,
    quote: null
  };

  const STR = {
    en: {
      perShipment: '/ shipment',
      included: ['Export clearance & documentation', 'Ocean or air freight', 'Duties & taxes paid (DDP)', 'Last-mile door delivery', 'Fuel & standard handling'],
      bd: { freight: 'Freight', clearance: 'Clearance & docs', door: 'Door delivery', handling: 'Warehouse handling' },
      reserve: 'Reserve on WhatsApp',
      request: 'Request price',
      unavailable: 'Air lane unavailable for liquids',
      best: 'BEST VALUE',
      fastest: 'FASTEST',
      transit: 'Transit',
      unit: 'per kg',
      chargeable: 'chargeable',
      whK: 'Nearest warehouse to your address',
      whDist: 'km away',
      sameCity: 'same city',
      whSub: (q) => `${q.location.distanceKm < 5 ? 'Your address is in ' + q.location.warehouse.city : '≈ ' + q.location.distanceKm + ' km from your address'} · ${q.location.warehouse.storageDays} days free storage · pickup in ${q.location.warehouse.city}`,
      pickupAt: (o) => `Collect at GV ${o.warehouse.city} · ${o.warehouse.storageDays} days free storage · ${o.distanceKm < 5 ? 'same city' : '≈ ' + o.distanceKm + ' km'}`,
      doorFrom: (o) => `Door delivery · ${o.doorKm < 5 ? 'metro cartage' : '≈ ' + o.doorKm + ' km cartage'} · GV ${o.warehouse.city} network`,
      resultsSub: (q) => `${fmt(q.input.weightKg)} kg · ${fmt(q.input.cbm, 3)} CBM · ${q.regionLabelEn} · ${addressLabel(q.input.addressType)}`,
      fine: (q) => `All-in USD, DDP, door to door. Chargeable weight ${fmt(q.chargeableKg)} kg (volumetric ${fmt(q.volumetricKg)} kg at 1:6000). Quote ${q.ref} valid until ${q.validUntil}.`,
      volumeNote: 'Shipping regularly? The card is only the starting point — ask your account manager about unpublished volume rates reserved for committed shippers.',
      errors: {
        product_required: 'Please enter the product name.',
        weight_invalid: 'Please enter the shipment weight.',
        volume_invalid: 'Please enter the volume in CBM.',
        destination_required: 'Please enter the postal code or city.',
        generic: 'Something went wrong. Please try again or contact us on WhatsApp.'
      },
      warn: {
        min21: '21 kg minimum chargeable weight applied',
        postal: 'Postal code not recognised — lane estimated from city',
        remote: 'Remote area — estimate, confirmed before dispatch',
        volumetric: 'Volumetric weight applies (volume ÷ 6000)',
        battery: 'Battery cargo — MSDS + UN38.3 required',
        liquid: 'Liquid cargo — sea lanes only',
        branded: 'Branded goods — authorisation letter required',
        residential: 'Residential delivery included in the price',
        doorFar: 'Long-haul door delivery — the last-mile line covers the extra distance'
      },
      bestNote: 'Cheapest lane',
      booked: 'Quote {ref} copied — opening WhatsApp…',
      copyFail: 'Opening WhatsApp with your quote details.',
      pricing: 'Pricing…',
      quoteReady: 'Your quote is ready — {n} plans priced.',
      pdfNote: 'PDF opens in a new tab',
      toastError: 'Could not generate the quote. Please try again.'
    },
    zh: {
      perShipment: '/ 票',
      included: ['出口报关与单证', '海运或空运运费', '关税与税费（DDP）', '尾程到门派送', '燃油及标准操作费'],
      bd: { freight: '头程运费', clearance: '清关及单证', door: '尾程派送', handling: '海外仓操作' },
      reserve: 'WhatsApp 预订',
      request: '单独询价',
      unavailable: '液体货不走空运',
      best: '性价比最高',
      fastest: '最快',
      transit: '时效',
      unit: '/ 公斤',
      chargeable: '计费重',
      whK: '距您最近的海外仓',
      whDist: '公里',
      sameCity: '同城',
      whSub: (q) => `${q.location.distanceKm < 5 ? '与仓库同城' : '距您的地址约 ' + q.location.distanceKm + ' 公里'} · 免仓 ${q.location.warehouse.storageDays} 天 · ${q.location.warehouse.cityZh}自提`,
      pickupAt: (o) => `在 GV ${o.warehouse.cityZh}仓自提 · 免仓 ${o.warehouse.storageDays} 天 · ${o.distanceKm < 5 ? '同城' : '约 ' + o.distanceKm + ' 公里'}`,
      doorFrom: (o) => `到门派送 · ${o.doorKm < 5 ? '同城派送' : '本地约 ' + o.doorKm + ' 公里'} · GV ${o.warehouse.cityZh}网络`,
      resultsSub: (q) => `${fmt(q.input.weightKg)} 公斤 · ${fmt(q.input.cbm, 3)} 立方 · ${q.regionLabelZh} · ${addressLabelZh(q.input.addressType)}`,
      fine: (q) => `美金到门全包价，含关税。计费重 ${fmt(q.chargeableKg)} 公斤（体积重 ${fmt(q.volumetricKg)} 公斤，1:6000）。报价单 ${q.ref} 有效期至 ${q.validUntil}。`,
      volumeNote: '有稳定货量？价格表只是起点——向客户经理了解仅对签约货量开放的未公开价格。',
      errors: {
        product_required: '请填写品名。',
        weight_invalid: '请填写货物重量。',
        volume_invalid: '请填写货物体积（立方）。',
        destination_required: '请填写邮编或城市。',
        generic: '提交失败，请重试或直接通过 WhatsApp 联系我们。'
      },
      warn: {
        min21: '已按最低 21 公斤计费重计算',
        postal: '邮编未识别，已按城市估算渠道区域',
        remote: '偏远地区，价格为预估，出运前确认',
        volumetric: '按体积重计费（体积 ÷ 6000）',
        battery: '带电货物需 MSDS + UN38.3',
        liquid: '液体货物仅走海运',
        branded: '品牌货需提供授权书',
        residential: '价格已含私人地址派送',
        doorFar: '长距离到门，尾程费用已含跨区里程'
      },
      bestNote: '最低价渠道',
      booked: '报价 {ref} 已生成，正在打开 WhatsApp…',
      copyFail: '正在打开 WhatsApp，并带上您的报价信息。',
      pricing: '正在计算…',
      quoteReady: '报价已生成，共 {n} 个方案。',
      pdfNote: 'PDF 将在新窗口打开',
      toastError: '报价生成失败，请重试。'
    }
  };

  const PLACEHOLDERS = {
    qCustomer: ['e.g. Northline Trading', '例如：Northline Trading'],
    qProduct: ['e.g. LED desk lamps', '例如：LED 台灯'],
    qWeight: ['120', '120'],
    qCbm: ['0.85', '0.85'],
    qPostal: ['M5V 2T6', 'M5V 2T6'],
    qCity: ['Toronto', '多伦多']
  };

  function t() { return STR[state.lang]; }

  function fmt(n, d) {
    const v = Number(n) || 0;
    return v.toLocaleString(state.lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: d == null ? 1 : d });
  }

  function money(n) {
    return '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function money2(n) {
    return '$' + (Number(n) || 0).toFixed(2);
  }

  function addressLabel(a) {
    return { fba: 'Amazon FBA', business: 'commercial address', residential: 'residential address' }[a] || 'door delivery';
  }
  function addressLabelZh(a) {
    return { fba: '亚马逊仓', business: '商业地址', residential: '私人地址' }[a] || '门到门派送';
  }

  /* ----------------------------- language ----------------------------- */
  function applyLang(lang) {
    state.lang = lang;
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'en');
    localStorage.setItem('gv-lang', lang);
    $$('[data-lang-opt]').forEach((el) => el.classList.toggle('active', el.dataset.langOpt === lang));
    Object.keys(PLACEHOLDERS).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.placeholder = PLACEHOLDERS[id][lang === 'zh' ? 1 : 0];
    });
    if (state.quote) renderResults(state.quote);
    const prefix = state.lang === 'zh' ? '例如：' : 'e.g. ';
    const prod = document.getElementById('qProduct');
    if (prod) prod.placeholder = prefix + (state.lang === 'zh' ? 'LED 台灯' : 'LED desk lamps');
  }

  /* ------------------------------- meta ------------------------------- */
  function localSettings() {
    try {
      const raw = localStorage.getItem('gv-settings');
      if (raw) return Object.assign({}, window.GV_SETTINGS, JSON.parse(raw));
    } catch (e) { /* ignore */ }
    return window.GV_SETTINGS;
  }

  function buildMeta() {
    const rates = window.GV_RATES;
    const s = localSettings();
    const regions = Object.keys(GVPricing.REGION_META).map((k) => ({
      key: k,
      label: GVPricing.REGION_META[k].en,
      labelZh: GVPricing.REGION_META[k].zh,
      zone: GVPricing.REGION_META[k].zone
    }));
    return {
      ratesVersion: rates.meta.version,
      updatedAt: rates.meta.parsedAt,
      fx: s.fx,
      validityDays: s.validityDays,
      minChargeableKg: 21,
      company: s.company,
      contacts: s.contacts,
      samples: GVPricing.sampleRates(rates, s),
      regions,
      warehouses: GVPricing.WAREHOUSES.map((w) => ({
        id: w.id, code: w.code, name: w.name, nameZh: w.nameZh,
        city: w.city, cityZh: w.cityZh, storageDays: w.storageDays
      })),
      pickup: s.pickup
    };
  }

  function loadMeta() {
    const data = buildMeta();
    state.meta = data;

    const v = data.ratesVersion || '2026.12';
    ['heroVersion', 'heroVersionZh', 'footVersion', 'footVersionZh'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    });

    const wa = document.getElementById('waLink');
    wa.href = 'https://wa.me/' + data.contacts.whatsapp + '?text=' + encodeURIComponent('Hi Global Vertical, I would like a Canada quote.');
    $('#waNumber').textContent = data.contacts.whatsappDisplay;
    const mail = document.getElementById('mailLink');
    mail.href = 'mailto:' + data.contacts.email;
    $('#mailAddress').textContent = data.contacts.email;

    renderRateTable(data);
  }

  function renderRateTable(meta) {
    const body = $('#rateBody');
    if (!body || !meta.samples) return;
    const order = ['vancouver', 'calgary', 'toronto', 'ottawa', 'montreal', 'winnipeg'];
    const regionMap = {};
    (meta.regions || []).forEach((r) => { regionMap[r.key] = r; });
    const rows = [];
    order.forEach((key) => {
      const opts = meta.samples[key];
      if (!opts || !opts.length) return;
      const metaR = regionMap[key] || { label: key, labelZh: key };
      const cells = ['seaStd', 'seaFast', 'airExpr', 'airPriority'].map((k) => {
        const o = opts.find((x) => x.key === k);
        if (!o) return '<td class="rt-cell">—</td>';
        return `<td class="rt-cell"><b>${money2(o.unitUsd)}</b><small>/kg</small></td>`;
      }).join('');
      rows.push(`<tr><td><div class="rt-city">${metaR.label}<small>${(metaR.zone || '').toUpperCase()}</small></div></td>${cells}</tr>`);
    });
    body.innerHTML = rows.join('');
  }

  /* ------------------------------- form ------------------------------- */
  function initForm() {
    const form = $('#quoteForm');
    const errorEl = $('#formError');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorEl.textContent = '';
      $$('.invalid', form).forEach((el) => el.classList.remove('invalid'));

      const data = {
        customer: $('#qCustomer').value.trim(),
        product: $('#qProduct').value.trim(),
        weightKg: Number($('#qWeight').value),
        cbm: Number($('#qCbm').value),
        postal: $('#qPostal').value.trim(),
        city: $('#qCity').value.trim(),
        addressType: (form.querySelector('input[name="addressType"]:checked') || {}).value || 'residential',
        cargoType: $('#qCargo').value,
        lang: state.lang
      };

      const missing = [];
      if (!data.product) missing.push(['qProduct', 'product_required']);
      if (!(data.weightKg > 0)) missing.push(['qWeight', 'weight_invalid']);
      if (!(data.cbm > 0)) missing.push(['qCbm', 'volume_invalid']);
      if (!data.postal && !data.city) missing.push(['qPostal', 'destination_required']);
      if (missing.length) {
        missing.forEach(([id]) => $('#' + id).classList.add('invalid'));
        const first = t().errors[missing[0][1]];
        errorEl.textContent = first;
        $('#' + missing[0][0]).focus();
        return;
      }

      const btn = $('#quoteSubmit');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span>${t().pricing}</span>`;

      try {
        const quote = computeLocalQuote(data);
        state.quote = quote;
        renderResults(quote);
        toast(t().quoteReady.replace('{n}', quote.plans.length));
        const target = $('#results');
        target.hidden = false;
        requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      } catch (err) {
        errorEl.textContent = t().errors.generic;
      } finally {
        btn.disabled = false;
        btn.innerHTML = original;
      }
    });
  }

  function newRef() {
    const d = new Date();
    const ym = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0');
    let rand = '';
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let i = 0; i < 5; i++) rand += alphabet[Math.floor(Math.random() * alphabet.length)];
    return 'GV-' + ym + '-' + rand;
  }

  function saveQuote(rec) {
    try {
      const key = 'gv-quotes';
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      list.unshift(rec);
      localStorage.setItem(key, JSON.stringify(list.slice(0, 300)));
    } catch (e) { /* storage full / private mode */ }
  }

  function computeLocalQuote(input) {
    const s = localSettings();
    const rates = window.GV_RATES;
    const result = GVPricing.computeQuote(input, rates, s);
    const now = new Date();
    const validDays = Number(s.validityDays) || 15;
    const validUntil = new Date(now.getTime() + validDays * 86400000).toISOString().slice(0, 10);
    const rec = Object.assign({
      ref: newRef(),
      createdAt: now.toISOString(),
      validUntil,
      fx: s.fx,
      ratesVersion: rates.meta.version
    }, result);
    saveQuote(rec);
    return rec;
  }

  /* ------------------------------ results ----------------------------- */
  function renderResults(q) {
    const S = t();
    const plans = q.plans || q.options || [];
    $('#results').hidden = false;
    $('#refValue').textContent = q.ref;
    $('#validValue').textContent = q.validUntil;
    $('#pdfBtn').href = 'print.html?ref=' + encodeURIComponent(q.ref);
    $('#resultsSub').textContent = S.resultsSub(q);

    const loc = q.location;
    const whStrip = $('#whStrip');
    if (loc && loc.warehouse) {
      const w = loc.warehouse;
      whStrip.hidden = false;
      whStrip.innerHTML = `
        <div class="wh-pin">◎</div>
        <div class="wh-main">
          <div class="wh-k">${S.whK}</div>
          <div class="wh-name">${state.lang === 'zh' ? w.nameZh : w.name}<em>${w.code}</em></div>
          <div class="wh-sub">${S.whSub(q)}</div>
        </div>
        <div class="wh-right"><div class="wh-dist">${loc.distanceKm > 0 ? loc.distanceKm : '—'}<small>${loc.distanceKm < 5 ? S.sameCity : S.whDist}</small></div></div>`;
    } else {
      whStrip.hidden = true;
    }

    const available = plans.filter((o) => o.available);
    const cheapest = available.length ? Math.min.apply(null, available.map((o) => o.priceUsd)) : null;

    $('#tierGrid').innerHTML = plans.map((o, i) => {
      const featured = o.available && o.priceUsd === cheapest;
      const badge = featured ? `<span class="badge-line">${S.best}</span>` : '';
      const bd = o.breakdown || {};
      const rows = [
        [S.bd.freight, bd.freightUsd || 0],
        [S.bd.clearance, bd.clearanceUsd || 0],
        [o.key === 'pickup' ? S.bd.handling : S.bd.door, o.key === 'pickup' ? (bd.handlingUsd || 0) : (bd.doorUsd || 0)]
      ];
      const note = o.available
        ? (o.key === 'pickup' ? S.pickupAt(o) : S.doorFrom(o))
        : o.blockedReason;
      const cta = o.available
        ? `<a class="tier-cta" href="${waHref(q, o)}" target="_blank" rel="noopener"><span>${S.reserve}</span><span class="a">↗</span></a>`
        : `<div class="tier-cta disabled"><span>${S.unavailable}</span><span class="a">—</span></div>`;
      return `
      <article class="tier ${featured ? 'featured' : ''} ${o.available ? '' : 'unavailable'}" style="--i:${i}">
        ${badge}
        <div class="tier-top">
          <span class="tier-kicker">0${i + 1} · ${o.code}</span>
        </div>
        <h3>${state.lang === 'zh' ? o.nameZh : o.nameEn}</h3>
        <div class="tier-meta">${state.lang === 'zh' ? o.transitZh : o.transitEn} · DDP</div>
        <div class="tier-price" data-price="${o.priceUsd}">
          <sup>$</sup><span class="num">${fmt(o.priceUsd, 0)}</span><small>${S.perShipment}</small>
        </div>
        <div class="tier-unit">${o.available ? money2(o.unitUsd) + ' ' + S.unit + ' · ' + fmt(o.chargeableKg) + ' kg' : ''}</div>
        <div class="tier-bd">
          ${rows.map(([label, val]) => `<div class="bd-row"><span>${label}</span><span>${money(val)}</span></div>`).join('')}
        </div>
        <div class="tier-note">${note}</div>
        ${cta}
      </article>`;
    }).join('');

    const notes = (q.warnings || []).map((w) => `<span class="note-chip">${S.warn[w] || w}</span>`);
    $('#resultNotes').innerHTML = notes.join('') +
      `<div class="results-fine">${S.fine(q)}</div>` +
      `<div class="results-fine results-volume"><span>↗</span>${S.volumeNote}</div>`;

    // count-up on price
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $$('.tier-price').forEach((el, i) => {
        const target = Number(el.dataset.price) || 0;
        const numEl = el.querySelector('.num');
        const start = performance.now() + i * 60;
        const dur = 800;
        function tick(now) {
          const p = Math.min(1, Math.max(0, (now - start) / dur));
          const eased = 1 - Math.pow(1 - p, 3);
          numEl.textContent = Math.round(target * eased).toLocaleString('en-US');
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }
  }

  function waHref(q, o) {
    const pickup = o.key === 'pickup';
    const msg = state.lang === 'zh'
      ? `您好 Global Vertical，我要预订报价单 ${q.ref}：${q.input.product}，${q.input.weightKg} 公斤 / ${q.input.cbm} 立方，发往 ${q.input.city || ''} ${q.input.postal}。方案：${o.nameZh}${pickup ? `（${o.warehouse.cityZh}仓自提）` : ''}，总价 $${o.priceUsd}。请确认舱位与提货时间。`
      : `Hi Global Vertical, I'd like to book quote ${q.ref}: ${q.input.product}, ${q.input.weightKg} kg / ${q.input.cbm} CBM to ${q.input.city || ''} ${q.input.postal}. Plan: ${o.nameEn}${pickup ? ` (pickup at GV ${o.warehouse.city})` : ''}, all-in $${o.priceUsd}. Please confirm space and pickup.`;
    const meta = state.meta || { contacts: { whatsapp: '85263494145' } };
    return 'https://wa.me/' + meta.contacts.whatsapp + '?text=' + encodeURIComponent(msg);
  }

  /* ------------------------------- toast ------------------------------ */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  /* ------------------------------ reveal ------------------------------ */
  function initReveal() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach((el) => io.observe(el));
  }

  /* ---------------------------- mobile cta ---------------------------- */
  function initMobileCta() {
    const cta = $('#mobileCta');
    const onScroll = () => {
      const show = window.scrollY > 620;
      cta.classList.toggle('show', show);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    cta.addEventListener('click', () => {
      const el = $('#quote');
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => $('#qProduct').focus({ preventScroll: true }), 500);
    });
  }

  /* ------------------------------- boot ------------------------------- */
  function boot() {
    applyLang(state.lang);
    document.getElementById('year').textContent = new Date().getFullYear();
    initForm();
    initReveal();
    initMobileCta();
    loadMeta();

    $('#langToggle').addEventListener('click', () => {
      applyLang(state.lang === 'zh' ? 'en' : 'zh');
    });

    // hero reveal on load (above the fold never enters the observer)
    setTimeout(() => $$('.hero .reveal').forEach((el) => el.classList.add('in')), 60);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();