'use strict';
/**
 * A4 freight quotation — server rendered, printed to PDF by headless Edge.
 * Two full-bleed sheets: 210 × 297 mm, @page margin 0, no white borders.
 *
 * Page 1 quotes four plans against the nearest Canadian warehouse:
 *   warehouse pickup / standard sea door / fast sea door / express air door,
 * each with an itemised breakdown that adds up to the all-in price.
 */

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function usd(n) {
  const v = Number(n) || 0;
  return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function num(n, d = 1) {
  return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: d });
}

const CARGO_LABEL = {
  general: 'General cargo',
  battery: 'Battery / power bank (MSDS required)',
  liquid: 'Liquid / paste (restricted)',
  branded: 'Branded goods (authorisation required)'
};
const ADDRESS_LABEL = {
  fba: 'Amazon FBA warehouse',
  business: 'Commercial address',
  residential: 'Residential address'
};

function planRow(p, cheapest) {
  const badges = [];
  if (cheapest) badges.push('<span class="badge badge-gold">BEST VALUE</span>');
  if (p.key === 'airExpr') badges.push('<span class="badge">FASTEST</span>');
  const bd = p.breakdown || {};
  const parts = [];
  if (bd.freightUsd) parts.push('Freight ' + usd(bd.freightUsd));
  if (bd.clearanceUsd) parts.push('Clearance ' + usd(bd.clearanceUsd));
  if (p.key === 'pickup') {
    if (bd.handlingUsd) parts.push('Pickup handling ' + usd(bd.handlingUsd));
  } else if (bd.doorUsd) {
    parts.push('Door ' + usd(bd.doorUsd));
  }
  return `
    <tr class="${p.available ? '' : 'row-disabled'}">
      <td class="lane">
        <div class="lane-name">${esc(p.nameEn)} ${badges.join('')}</div>
        <div class="lane-code">${esc(p.code)} · DDP · ${parts.join(' · ')}</div>
      </td>
      <td class="transit">${esc(p.transitEn)}</td>
      <td class="weight">${num(p.chargeableKg)} kg</td>
      <td class="price">${p.available ? usd(p.priceUsd) : '<span class="na">On request</span>'}</td>
    </tr>`;
}

function pageFooter(s) {
  return `
  <div class="foot">
    <div class="foot-left">
      <div class="foot-brand">GLOBAL VERTICAL</div>
      <div class="foot-tag">Shenzhen → Canada · door to door</div>
    </div>
    <div class="foot-mid">
      <div><span class="foot-k">WHATSAPP</span> ${esc(s.contacts.whatsappDisplay)}</div>
      <div><span class="foot-k">EMAIL</span> ${esc(s.contacts.email)}</div>
    </div>
    <div class="foot-right">
      <img src="qr.png" alt="WeChat QR" />
      <div class="foot-qr">WeChat</div>
    </div>
  </div>`;
}

function renderPrint(q, s) {
  const plans = q.plans || q.options || [];
  const loc = q.location || {};
  const wh = loc.warehouse || { name: 'GV Canada warehouse', city: 'Canada', code: 'CA-ONH', storageDays: 3 };
  const valid = q.validUntil || '';
  const created = (q.createdAt || '').slice(0, 10);
  const cheapest = Math.min.apply(null, plans.filter((o) => o.available).map((o) => o.priceUsd));
  const input = q.input || {};
  const dest = [input.city, input.postal].filter(Boolean).join(' ') || 'Canada';
  const laneRows = plans.map((o) => planRow(o, o.available && o.priceUsd === cheapest)).join('');
  const best = plans.find((o) => o.available && o.priceUsd === cheapest) || plans[0];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quotation ${esc(q.ref)} — Global Vertical</title>
<link rel="stylesheet" href="fonts.css">
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #FBF8F2; }
  body {
    font-family: "Inter", "Segoe UI", Arial, sans-serif;
    color: #0A1521; -webkit-print-color-adjust: exact; print-color-adjust: exact;
    font-size: 9pt; line-height: 1.45;
  }
  .sheet {
    width: 210mm; height: 297mm; position: relative; overflow: hidden;
    background: #FBF8F2; page-break-after: always;
  }
  .sheet:last-of-type { page-break-after: auto; }

  /* ---------- header ---------- */
  .hdr {
    height: 43mm; padding: 0 15mm; display: flex; align-items: center; justify-content: space-between;
    background: linear-gradient(112deg, #08111C 0%, #0E1E30 55%, #17324E 100%);
    color: #F4EEE3; position: relative;
  }
  .hdr:after {
    content: ""; position: absolute; right: -30mm; top: -40mm; width: 120mm; height: 120mm;
    border-radius: 50%; border: 0.4mm solid rgba(199,154,102,.35);
  }
  .hdr img { width: 44mm; display: block; }
  .hdr-right { text-align: right; position: relative; z-index: 1; }
  .kicker { font-size: 6.6pt; letter-spacing: .3em; color: #C79A66; text-transform: uppercase; }
  .doc-title { font-family: "Cormorant Garamond", Georgia, serif; font-size: 25pt; line-height: 1; margin: 2mm 0 1.5mm; letter-spacing: .01em; }
  .doc-meta { font-size: 7.6pt; color: #C9D2DC; }
  .doc-meta b { color: #F4EEE3; font-weight: 600; }

  /* ---------- body ---------- */
  .body { padding: 9mm 15mm 0; }
  .intro { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 0.35mm solid #D9CFBE; padding-bottom: 4mm; }
  .intro h2 { font-family: "Cormorant Garamond", Georgia, serif; font-weight: 600; font-size: 20pt; margin: 0; line-height: 1; }
  .intro .sub { font-size: 8pt; color: #5D6670; margin-top: 1.6mm; }
  .valid { text-align: right; font-size: 7.4pt; color: #5D6670; }
  .valid b { display: block; font-size: 10.5pt; color: #0A1521; letter-spacing: .02em; }
  .valid .goldline { display: inline-block; margin-top: 1mm; padding: 1mm 3mm; border: 0.3mm solid #C79A66; color: #9A6A34; letter-spacing: .16em; font-size: 6.4pt; }

  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3.4mm 6mm; margin: 5mm 0 4mm; }
  .cell .k { font-size: 6.2pt; letter-spacing: .18em; color: #8A7B66; text-transform: uppercase; }
  .cell .v { font-size: 9pt; margin-top: 1mm; font-weight: 500; }
  .cell .v small { color: #5D6670; font-weight: 400; }

  .route { display: flex; align-items: center; gap: 3mm; margin: 0 0 5mm; }
  .stop { flex: 0 0 auto; }
  .stop b { display: block; font-size: 7.4pt; font-weight: 600; letter-spacing: .04em; }
  .stop small { display: block; font-size: 6.2pt; color: #7C7669; letter-spacing: .05em; }
  .stop .dot { display: block; width: 1.7mm; height: 1.7mm; border-radius: 50%; background: #B07A45; margin-bottom: 1.4mm; }
  .route .rail { flex: 1 1 auto; height: 0.25mm; background: repeating-linear-gradient(90deg, #C9BDA8 0 .8mm, transparent .8mm 1.8mm); }

  table.options { width: 100%; border-collapse: collapse; margin-top: 1mm; }
  table.options th {
    font-size: 6.2pt; letter-spacing: .2em; text-transform: uppercase; color: #8A7B66;
    text-align: left; padding: 0 0 2.4mm; border-bottom: 0.35mm solid #0A1521; font-weight: 600;
  }
  table.options th.r, table.options td.r { text-align: right; }
  table.options td { padding: 3.1mm 0; border-bottom: 0.25mm solid #E2D9CA; vertical-align: middle; }
  .lane-name { font-family: "Cormorant Garamond", Georgia, serif; font-size: 13.5pt; font-weight: 600; line-height: 1.1; }
  .lane-code { font-size: 6.5pt; color: #6E7783; letter-spacing: .04em; margin-top: .9mm; }
  .badge {
    display: inline-block; font-family: "Inter", sans-serif; font-size: 5.6pt; letter-spacing: .14em;
    border: 0.25mm solid #17324E; color: #17324E; padding: .5mm 1.6mm; vertical-align: 2pt; margin-left: 1.6mm;
  }
  .badge-gold { border-color: #B07A45; color: #8C5A26; }
  .transit { font-size: 8.4pt; color: #26303C; }
  .weight { font-size: 8.4pt; color: #26303C; }
  .price { font-size: 15pt; font-weight: 600; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
  .na { font-size: 9pt; color: #8A7B66; font-weight: 400; }
  .row-disabled td { opacity: .5; }

  .split { display: grid; grid-template-columns: 1.15fr 1fr; gap: 8mm; margin-top: 5mm; }
  .box { border: 0.3mm solid #DCD2C2; padding: 3.6mm 4.6mm; background: #FFFDF8; }
  .box h4 { font-size: 6.4pt; letter-spacing: .2em; text-transform: uppercase; color: #8C5A26; margin: 0 0 2.4mm; }
  .box ul { margin: 0; padding: 0; list-style: none; }
  .box li { position: relative; padding-left: 3.6mm; margin-bottom: 1.5mm; font-size: 7.9pt; }
  .box li:before { content: ""; position: absolute; left: 0; top: 1.35mm; width: 1.3mm; height: 1.3mm; background: #B07A45; }
  .box p { margin: 0 0 1.6mm; font-size: 7.9pt; }
  .box p:last-child { margin-bottom: 0; }
  .muted { color: #5D6670; }
  .mini { font-size: 7.2pt; color: #6E7783; margin-top: 2.2mm; }

  .notice {
    margin-top: 4.5mm; border-left: 0.9mm solid #B07A45; background: #F4EDE1;
    padding: 3mm 4.2mm; font-size: 7.4pt; color: #3A3F46;
  }
  .notice b { color: #0A1521; }

  /* ---------- footer ---------- */
  .foot {
    position: absolute; left: 0; right: 0; bottom: 0; height: 23mm;
    background: #0A1521; color: #D8D2C6; padding: 0 15mm;
    display: flex; align-items: center; justify-content: space-between;
  }
  .foot-brand { font-family: "Cormorant Garamond", Georgia, serif; font-size: 12.5pt; letter-spacing: .22em; color: #F4EEE3; }
  .foot-tag { font-size: 6.4pt; letter-spacing: .12em; color: #9AA5B1; margin-top: .8mm; }
  .foot-mid { font-size: 7.4pt; line-height: 1.65; }
  .foot-k { color: #C79A66; font-size: 5.8pt; letter-spacing: .18em; margin-right: 1.6mm; }
  .foot-right { display: flex; align-items: center; gap: 2.6mm; }
  .foot-right img { width: 13mm; height: 13mm; background: #fff; padding: .8mm; display: block; }
  .foot-qr { font-size: 5.8pt; letter-spacing: .14em; color: #9AA5B1; }

  /* ---------- page 2 ---------- */
  .h2-band {
    height: 22mm; padding: 0 15mm; display: flex; align-items: center; justify-content: space-between;
    background: #0A1521; color: #F4EEE3;
  }
  .h2-band img { width: 30mm; opacity: .95; }
  .h2-band .t { font-size: 6.4pt; letter-spacing: .28em; color: #C79A66; text-transform: uppercase; }
  .terms { padding: 9mm 15mm 0; }
  .terms h3 { font-family: "Cormorant Garamond", Georgia, serif; font-size: 19pt; font-weight: 600; margin: 0 0 1mm; }
  .terms .lede { font-size: 7.8pt; color: #5D6670; margin: 0 0 6mm; }
  .cols { column-count: 2; column-gap: 9mm; }
  .tblock { break-inside: avoid; margin-bottom: 6.2mm; }
  .tblock h5 { font-size: 6.4pt; letter-spacing: .18em; text-transform: uppercase; color: #8C5A26; margin: 0 0 1.4mm; }
  .tblock h5 span { color: #C0B39E; margin-right: 2mm; }
  .tblock p, .tblock li { font-size: 7.5pt; color: #2C333B; margin: 0 0 1mm; }
  .tblock ul { margin: 0; padding-left: 3.4mm; }
  .tblock li::marker { color: #B07A45; }

  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 20mm; margin-top: 10mm; }
  .sign-line { border-bottom: 0.3mm solid #9E9280; height: 10mm; }
  .sign-k { font-size: 6.4pt; letter-spacing: .16em; color: #7C7669; text-transform: uppercase; margin-top: 2mm; }

  @media screen {
    body { background: #E7E1D5; padding: 18px 0; }
    .sheet { margin: 0 auto 18px; box-shadow: 0 18px 50px rgba(10,21,33,.22); }
  }
</style>
</head>
<body>

<!-- ============ PAGE 1 ============ -->
<section class="sheet">
  <div class="hdr">
    <img src="logo-light.png" alt="Global Vertical">
    <div class="hdr-right">
      <div class="kicker">Canada lane · DDP</div>
      <div class="doc-title">Freight Quotation</div>
      <div class="doc-meta">Ref <b>${esc(q.ref)}</b> · Issued <b>${esc(created)}</b> · Valid <b>15 days</b></div>
    </div>
  </div>

  <div class="body">
    <div class="intro">
      <div>
        <h2>Pickup or door — four priced plans</h2>
        <div class="sub">Prepared for ${esc(input.customer || 'your shipment')} · All prices in USD, duties and taxes included.</div>
      </div>
      <div class="valid">
        <b>Valid until ${esc(valid)}</b>
        <span class="goldline">15-DAY RATE VALIDITY</span>
      </div>
    </div>

    <div class="grid">
      <div class="cell"><div class="k">Product</div><div class="v">${esc(input.product || 'General cargo')}</div></div>
      <div class="cell"><div class="k">Cargo type</div><div class="v">${esc(CARGO_LABEL[input.cargoType] || 'General cargo')}</div></div>
      <div class="cell"><div class="k">Weight / volume</div><div class="v">${num(input.weightKg)} kg <small>· ${num(input.cbm, 3)} CBM</small></div></div>
      <div class="cell"><div class="k">Chargeable weight</div><div class="v">${num(q.chargeableKg)} kg <small>· 1:6000</small></div></div>
      <div class="cell"><div class="k">Destination</div><div class="v">${esc(dest)}</div></div>
      <div class="cell"><div class="k">Delivery</div><div class="v">${esc(ADDRESS_LABEL[input.addressType] || 'Door delivery')}</div></div>
      <div class="cell"><div class="k">Nearest warehouse</div><div class="v">${esc(wh.name)} <small>· ${(loc.distanceKm || 0) < 5 ? 'same city' : '≈ ' + num(loc.distanceKm, 0) + ' km'}</small></div></div>
      <div class="cell"><div class="k">Rate card</div><div class="v">${esc(q.ratesVersion || '')} <small>· FX ${Number(q.fx || 6.5).toFixed(2)}</small></div></div>
    </div>

    <div class="route">
      <div class="stop"><span class="dot"></span><b>Shenzhen</b><small>Pickup · export clearance</small></div>
      <div class="rail"></div>
      <div class="stop"><span class="dot"></span><b>Gateway</b><small>Ocean / air freight</small></div>
      <div class="rail"></div>
      <div class="stop"><span class="dot"></span><b>Canada customs</b><small>DDP clearance</small></div>
      <div class="rail"></div>
      <div class="stop"><span class="dot"></span><b>${esc(wh.city)} warehouse</b><small>Pickup or door delivery</small></div>
    </div>

    <table class="options">
      <thead>
        <tr><th>Plan</th><th>Transit</th><th class="r">Chargeable</th><th class="r">All-in USD</th></tr>
      </thead>
      <tbody>${laneRows}</tbody>
    </table>

    <div class="split">
      <div class="box">
        <h4>How each price is built</h4>
        <ul>
          <li><b>Freight</b> — carrier lane rate × chargeable kg</li>
          <li><b>Clearance</b> — export docs and DDP import clearance</li>
          <li><b>Door</b> — last-mile truck / UPS from ${esc(wh.city)}, priced by distance</li>
          <li><b>Pickup handling</b> — warehouse release, 3 days free storage; storage after day 3 is USD 15/CBM/week</li>
          <li>The lines add up to the all-in price on each plan</li>
        </ul>
      </div>
      <div class="box">
        <h4>Nearest warehouse &amp; last mile</h4>
        <p>Your address is closest to <b>${esc(wh.name)}</b> (${esc(wh.code)})${(loc.distanceKm || 0) < 5 ? ', in the same city' : ', about <b>' + num(loc.distanceKm, 0) + ' km</b> away'}.</p>
        <ul>
          <li>Pickup plan: collect at ${esc(wh.city)}, ${wh.storageDays || 3} days free storage — later storage USD 15/CBM/week</li>
          <li>Door plans: truck / UPS from the same warehouse</li>
          <li>Residential, appointment and liftgate included in the zone price</li>
          <li>Remote or island addresses confirmed before dispatch</li>
        </ul>
      </div>
    </div>

    <div class="notice">
      <b>Quotation basis.</b> All-in USD per shipment for the cargo described above, converted at 1 USD = ${Number(q.fx || 6.5).toFixed(2)} RMB
      and valid for 15 days. Chargeable weight is the greater of gross weight and volume ÷ 6000; a 21 kg minimum applies per lane.
      Pickup plans exclude any onward transport. Final billing follows the measured weight and accessorials confirmed at pickup.
    </div>
  </div>
  ${pageFooter(s)}
</section>

<!-- ============ PAGE 2 ============ -->
<section class="sheet">
  <div class="h2-band">
    <img src="logo-light.png" alt="Global Vertical">
    <div class="t">Terms · Packaging · Restrictions</div>
  </div>

  <div class="terms">
    <h3>Shipping terms &amp; cargo restrictions</h3>
    <p class="lede">Please read before booking. Handing cargo to Global Vertical means you accept the terms below.</p>

    <div class="cols">
      <div class="tblock">
        <h5><span>01</span>Validity &amp; payment</h5>
        <p>Quotation valid 15 days from the issue date. Rates are subject to space, fuel and carrier adjustments after that date. Payment is due before dispatch unless credit terms are agreed in writing. Invoices exclude the 6% VAT point if a Chinese tax invoice is required.</p>
      </div>
      <div class="tblock">
        <h5><span>02</span>Packaging &amp; labelling</h5>
        <ul>
          <li>Cartons only on express lanes; outer boxes must carry “Made in China”.</li>
          <li>Max 23 kg per piece, longest side ≤ 120 cm, second side ≤ 75 cm, girth ≤ 270 cm.</li>
          <li>Overweight pieces (23–30 kg) attract a RMB 180 handling fee per piece.</li>
          <li>Wooden crates must be fumigated (ISPM 15) and openable for inspection.</li>
          <li>Every carton needs a shipping mark and a packing list.</li>
        </ul>
      </div>
      <div class="tblock">
        <h5><span>03</span>Prohibited &amp; restricted</h5>
        <ul>
          <li>No narcotics, weapons, ammunition, counterfeit goods or currency.</li>
          <li>No fresh food, meat, seeds, plants or animal products without veterinary certification.</li>
          <li>No fireworks, flammable liquids, compressed gas or toxic chemicals.</li>
          <li>Cosmetics, health products, infant formula and medical devices need prior approval.</li>
          <li>Branded goods require written brand authorisation; undeclared brands are refused.</li>
        </ul>
      </div>
      <div class="tblock">
        <h5><span>04</span>Batteries, liquids &amp; magnets</h5>
        <p>Batteries and power banks need MSDS, UN38.3 and a valid sea/air transport report. Liquids, pastes and powders are limited to sea lanes and must be declared. Strong magnets, lasers and aerosol products require screening before booking. Air lanes do not accept liquids.</p>
      </div>
      <div class="tblock">
        <h5><span>05</span>Amazon FBA requirements</h5>
        <ul>
          <li>One destination postcode = one shipment; FBA labels on every carton.</li>
          <li>Provide a commercial invoice and packing list matching the actual goods.</li>
          <li>Shipment ID and warehouse code must be stated on the booking.</li>
          <li>FBA rejection, re-delivery or re-labelling is billed at cost.</li>
        </ul>
      </div>
      <div class="tblock">
        <h5><span>06</span>Claims &amp; liability</h5>
        <p>Loss in transit is compensated at RMB 40/kg without refund of freight. Damage must be reported within 3 days of signature; concealed loss inside an intact carton is not covered. Customs seizure caused by misdeclaration is the shipper’s responsibility. Insurance is available on request and is priced separately.</p>
      </div>
      <div class="tblock">
        <h5><span>07</span>Warehouse pickup &amp; door delivery</h5>
        <p>Pickup plans are released free for 3 days at the named warehouse; storage beyond day 3 is billed at USD 15/CBM/week for the first month, USD 25 for the second and USD 35 for the third, in 1.5 CBM pallet units. Loading is the consignee’s responsibility and onward transport is not included. Door prices assume truck access and a safe unloading point. Residential, appointment, liftgate and inside delivery must be declared; remote, island or limited-access postcodes are estimated and confirmed before dispatch.</p>
      </div>
      <div class="tblock">
        <h5><span>08</span>Documents &amp; compliance</h5>
        <p>Shippers must provide an accurate commercial invoice stating product, material, use, HS code, quantity, unit value and origin. Global Vertical does not supply brand, patent, FDA or MSDS certificates. Any cost arising from missing or late documents is borne by the shipper.</p>
      </div>
    </div>

    <div class="notice">
      <b>Need it faster?</b> Reply on WhatsApp with your quote reference and we will confirm space, pickup and the final
      door-delivery slot. Rates are updated monthly from the carrier tariff — ask for the current card if your shipment
      falls outside this 15-day window.<br><br>
      <b>Firm, recurring volume?</b> This card is only the starting point — ask your account manager about the unpublished
      volume rates reserved for committed shippers.
    </div>

    <div class="sign">
      <div class="sign-col"><div class="sign-line"></div><div class="sign-k">Accepted for and on behalf of the shipper</div></div>
      <div class="sign-col"><div class="sign-line"></div><div class="sign-k">Global Vertical · date</div></div>
    </div>
  </div>
  ${pageFooter(s)}
</section>
</body>
</html>`;
}

window.GVPrint = { renderPrint, usd, esc };
