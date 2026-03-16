/* ============================================================
   Canada Temporary Worker Tax Guide 2025
   script.js — Tax logic, residency determination, treaty lookups
   ============================================================ */

'use strict';

/* ---- DATA ---- */

const FEDERAL_BRACKETS_2025 = [
  { max: 57375,    rate: 0.15   },
  { max: 114750,   rate: 0.205  },
  { max: 177882,   rate: 0.26   },
  { max: 253414,   rate: 0.29   },
  { max: Infinity, rate: 0.33   }
];

const FEDERAL_BASIC_PERSONAL = 15705;
const CPP_MAX_PENSIONABLE    = 73200;
const CPP_BASIC_EXEMPTION    = 3500;
const CPP_RATE               = 0.0595;
const EI_MAX_INSURABLE       = 65700;
const EI_RATE                = 0.0166;

const PROVINCIAL_BRACKETS = {
  'AB': { name: 'Alberta',                  brackets: [{max:148269,rate:0.10},{max:177922,rate:0.12},{max:237230,rate:0.13},{max:355845,rate:0.14},{max:Infinity,rate:0.15}], basic: 21003 },
  'BC': { name: 'British Columbia',         brackets: [{max:45654,rate:0.0506},{max:91310,rate:0.077},{max:104835,rate:0.105},{max:127299,rate:0.1229},{max:172602,rate:0.147},{max:240716,rate:0.168},{max:Infinity,rate:0.205}], basic: 11981 },
  'MB': { name: 'Manitoba',                 brackets: [{max:36842,rate:0.108},{max:79625,rate:0.1275},{max:Infinity,rate:0.174}], basic: 15780 },
  'NB': { name: 'New Brunswick',            brackets: [{max:47715,rate:0.094},{max:95431,rate:0.14},{max:176756,rate:0.16},{max:Infinity,rate:0.195}], basic: 12458 },
  'NL': { name: 'Newfoundland & Labrador',  brackets: [{max:43198,rate:0.087},{max:86395,rate:0.145},{max:154244,rate:0.158},{max:215943,rate:0.178},{max:275870,rate:0.198},{max:551739,rate:0.208},{max:Infinity,rate:0.218}], basic: 10818 },
  'NS': { name: 'Nova Scotia',              brackets: [{max:29590,rate:0.0879},{max:59180,rate:0.1495},{max:93000,rate:0.1667},{max:150000,rate:0.175},{max:Infinity,rate:0.21}], basic: 8481 },
  'NT': { name: 'Northwest Territories',    brackets: [{max:50597,rate:0.059},{max:101198,rate:0.086},{max:164525,rate:0.122},{max:Infinity,rate:0.1405}], basic: 16593 },
  'NU': { name: 'Nunavut',                  brackets: [{max:53268,rate:0.04},{max:106537,rate:0.07},{max:173205,rate:0.09},{max:Infinity,rate:0.115}], basic: 17925 },
  'ON': { name: 'Ontario',                  brackets: [{max:51446,rate:0.0505},{max:102894,rate:0.0915},{max:150000,rate:0.1116},{max:220000,rate:0.1216},{max:Infinity,rate:0.1316}], basic: 11865 },
  'PE': { name: 'Prince Edward Island',     brackets: [{max:32656,rate:0.096},{max:64313,rate:0.1337},{max:105000,rate:0.167},{max:140000,rate:0.18},{max:Infinity,rate:0.187}], basic: 12000 },
  'QC': { name: 'Quebec',                   brackets: [{max:53255,rate:0.14},{max:106495,rate:0.19},{max:129590,rate:0.24},{max:Infinity,rate:0.2575}], basic: 17183 },
  'SK': { name: 'Saskatchewan',             brackets: [{max:49720,rate:0.105},{max:142058,rate:0.125},{max:Infinity,rate:0.145}], basic: 17661 },
  'YT': { name: 'Yukon',                    brackets: [{max:57375,rate:0.064},{max:114750,rate:0.09},{max:177882,rate:0.109},{max:500000,rate:0.128},{max:Infinity,rate:0.15}], basic: 15705 }
};

// Part XIII treaty withholding rates (employment income general rate)
const TREATY_RATES = {
  'United States':   { rate: 0.15, note: 'Canada-US Tax Convention' },
  'United Kingdom':  { rate: 0.25, note: 'Standard treaty rate' },
  'Australia':       { rate: 0.15, note: 'Canada-Australia Tax Convention' },
  'Germany':         { rate: 0.15, note: 'Canada-Germany Tax Convention' },
  'France':          { rate: 0.15, note: 'Canada-France Tax Convention' },
  'Mexico':          { rate: 0.15, note: 'Canada-Mexico Tax Convention' },
  'Netherlands':     { rate: 0.15, note: 'Canada-Netherlands Tax Convention' },
  'Sweden':          { rate: 0.15, note: 'Canada-Sweden Tax Convention' },
  'Switzerland':     { rate: 0.15, note: 'Canada-Switzerland Tax Convention' },
  'Japan':           { rate: 0.15, note: 'Canada-Japan Tax Convention' },
  'South Korea':     { rate: 0.15, note: 'Canada-Korea Tax Convention' },
  'India':           { rate: 0.25, note: 'Standard treaty rate' },
  'China':           { rate: 0.15, note: 'Canada-China Tax Convention' },
  'Philippines':     { rate: 0.25, note: 'Canada-Philippines Tax Convention' },
  'Jamaica':         { rate: 0.15, note: 'Canada-Jamaica Tax Convention' },
  'Ireland':         { rate: 0.15, note: 'Canada-Ireland Tax Convention' },
  'Italy':           { rate: 0.15, note: 'Canada-Italy Tax Convention' },
  'Spain':           { rate: 0.15, note: 'Canada-Spain Tax Convention' },
  'Brazil':          { rate: 0.25, note: 'No comprehensive treaty — 25% applies' },
  'Nigeria':         { rate: 0.25, note: 'No comprehensive treaty — 25% applies' },
  'Ghana':           { rate: 0.25, note: 'No comprehensive treaty — 25% applies' },
  'Jamaica':         { rate: 0.15, note: 'Canada-Jamaica Tax Convention' },
  'Poland':          { rate: 0.15, note: 'Canada-Poland Tax Convention' },
  'Czech Republic':  { rate: 0.15, note: 'Canada-Czech Republic Tax Convention' },
  'New Zealand':     { rate: 0.15, note: 'Canada-New Zealand Tax Convention' },
  'Other':           { rate: 0.25, note: 'Standard Part XIII rate — verify your treaty' }
};

/* ---- TAX CALCULATION FUNCTIONS ---- */

function calcBracketTax(income, brackets, basicPersonal) {
  const taxableIncome = Math.max(0, income - basicPersonal);
  let tax = 0;
  let prev = 0;
  for (const bracket of brackets) {
    const slice = Math.min(taxableIncome, bracket.max) - prev;
    if (slice <= 0) break;
    tax += slice * bracket.rate;
    prev = bracket.max;
    if (bracket.max >= taxableIncome) break;
  }
  return Math.max(0, tax);
}

function calcCPP(income) {
  const pensionableEarnings = Math.min(income, CPP_MAX_PENSIONABLE) - CPP_BASIC_EXEMPTION;
  return Math.max(0, pensionableEarnings * CPP_RATE);
}

function calcEI(income) {
  return Math.min(income, EI_MAX_INSURABLE) * EI_RATE;
}

function calcResidentTax(grossIncome, province, withheld) {
  const fedTax   = calcBracketTax(grossIncome, FEDERAL_BRACKETS_2025, FEDERAL_BASIC_PERSONAL);
  const provData = PROVINCIAL_BRACKETS[province] || PROVINCIAL_BRACKETS['ON'];
  const provTax  = calcBracketTax(grossIncome, provData.brackets, provData.basic);
  const cpp      = calcCPP(grossIncome);
  const ei       = calcEI(grossIncome);
  const totalTax = fedTax + provTax;
  const net      = grossIncome - totalTax - cpp - ei;
  const balance  = withheld - totalTax;

  return {
    grossIncome,
    fedTax,
    provTax,
    totalTax,
    cpp,
    ei,
    net,
    withheld,
    balance,
    province: provData.name,
    effectiveRate: grossIncome > 0 ? ((totalTax / grossIncome) * 100).toFixed(1) : '0.0'
  };
}

function calcNonResidentTax(grossIncome, country, withheld) {
  const treatyData = TREATY_RATES[country] || TREATY_RATES['Other'];
  const withholdingRate = treatyData.rate;
  const taxOwing = grossIncome * withholdingRate;
  const balance  = withheld - taxOwing;

  return {
    grossIncome,
    withholdingRate,
    taxOwing,
    withheld,
    balance,
    country,
    treatyNote: treatyData.note,
    effectiveRate: (withholdingRate * 100).toFixed(0)
  };
}

/* ---- RESIDENCY DETERMINATION ---- */

function determineResidency(visaType, daysInCanada, hasSignificantTies) {
  // IEC Working Holiday / under 183 days with no significant residential ties → non-resident
  // General rule: 183+ days in a calendar year → presumed resident (sojourner rule)
  if (daysInCanada >= 183) {
    return {
      status: 'resident',
      confidence: 'likely',
      reason: `You were present in Canada for ${daysInCanada} days this year. Under the sojourner rule (ITA s.250(1)(a)), individuals present 183 or more days in a calendar year are deemed resident for tax purposes. File a T1 General return.`
    };
  }

  if (visaType === 'tfwp' && daysInCanada < 183) {
    if (hasSignificantTies) {
      return {
        status: 'resident',
        confidence: 'likely',
        reason: `Temporary Foreign Worker Program (TFWP) visa with significant residential ties to Canada (e.g., spouse/common-law partner in Canada, Canadian home, social ties). You are likely a tax resident. File T1 General.`
      };
    }
    return {
      status: 'non-resident',
      confidence: 'likely',
      reason: `TFWP visa, fewer than 183 days, and no significant residential ties. You are likely a non-resident for tax purposes. Your employer should withhold Part XIII tax. You may still need to file an NR4 or elect to file a return under s.217.`
    };
  }

  if (visaType === 'iec') {
    if (daysInCanada < 183) {
      return {
        status: 'non-resident',
        confidence: 'likely',
        reason: `IEC Working Holiday / Young Professional / Co-op with fewer than 183 days in Canada and no significant residential ties. You are likely a non-resident. Part XIII withholding applies to employment income at 25% (or reduced treaty rate).`
      };
    }
    return {
      status: 'resident',
      confidence: 'likely',
      reason: `IEC holder with 183+ days in Canada. You are deemed resident under the sojourner rule. File a T1 General return using the same federal and provincial brackets as any Canadian resident.`
    };
  }

  if (visaType === 'student') {
    return {
      status: daysInCanada >= 183 ? 'resident' : 'non-resident',
      confidence: 'check',
      reason: `Student work permit holders are assessed case-by-case. ${daysInCanada >= 183 ? 'With 183+ days, sojourner rule likely applies — resident status.' : 'With fewer than 183 days and no significant ties, likely non-resident.'} International students with strong ties to Canada (enrolled full-time, living here) may be resident regardless of day count.`
    };
  }

  if (visaType === 'open') {
    return {
      status: daysInCanada >= 183 ? 'resident' : 'non-resident',
      confidence: 'likely',
      reason: `Open work permit holder. ${daysInCanada >= 183 ? 'With 183+ days in Canada you are deemed resident under the sojourner rule.' : 'Fewer than 183 days — likely non-resident, but review residential ties carefully.'}`
    };
  }

  return {
    status: 'unknown',
    confidence: 'check',
    reason: 'Unable to determine residency status. Please consult the CRA or a tax professional.'
  };
}

/* ---- FORMAT HELPERS ---- */

function fmt(num) {
  return '$' + Math.abs(num).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pct(rate) {
  return (rate * 100).toFixed(2) + '%';
}

/* ---- UI LOGIC ---- */

// Tab navigation
function initTabs() {
  const tabs   = document.querySelectorAll('.nav-tab');
  const panels = document.querySelectorAll('.tab-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      tabs.forEach(t => t.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('panel-' + target).classList.add('active');
    });
  });
}

// Accordion guide items
function initAccordions() {
  document.querySelectorAll('.guide-header').forEach(header => {
    header.addEventListener('click', () => {
      const item = header.closest('.guide-item');
      item.classList.toggle('open');
    });
  });
}

// ---- WIZARD ----

let wizardStep = 1;
const WIZARD_TOTAL = 3;

function goWizardStep(n) {
  document.querySelectorAll('.wizard-step').forEach(s => s.classList.remove('active'));
  const stepEl = document.getElementById('wstep-' + n);
  if (stepEl) {
    stepEl.classList.add('active');
    wizardStep = n;
  }
  updateStepIndicator();
}

function updateStepIndicator() {
  document.querySelectorAll('.step').forEach((el, i) => {
    const num = i + 1;
    el.classList.remove('active', 'done');
    if (num < wizardStep) el.classList.add('done');
    if (num === wizardStep) el.classList.add('active');
  });
  document.querySelectorAll('.step-line').forEach((el, i) => {
    el.classList.toggle('done', i + 1 < wizardStep);
  });
}

function runWizard() {
  const visaType       = document.getElementById('w-visa').value;
  const province       = document.getElementById('w-province').value;
  const days           = parseInt(document.getElementById('w-days').value) || 0;
  const ties           = document.querySelector('input[name="w-ties"]:checked')?.value === 'yes';

  const result = determineResidency(visaType, days, ties);

  const box = document.getElementById('wizard-result');
  box.className = 'result-box visible ' + (result.status === 'resident' ? 'resident' : 'non-resident');

  const statusEl  = document.getElementById('wizard-status');
  const detailEl  = document.getElementById('wizard-detail');
  const nextHint  = document.getElementById('wizard-next');

  if (result.status === 'resident') {
    statusEl.textContent  = '✅ Likely TAX RESIDENT of Canada';
    statusEl.className    = 'result-status green';
    nextHint.innerHTML    = '→ Use the <strong>Resident Tax Calculator</strong> tab to estimate your taxes.';
  } else if (result.status === 'non-resident') {
    statusEl.textContent  = '⚠️ Likely TAX NON-RESIDENT of Canada';
    statusEl.className    = 'result-status yellow';
    nextHint.innerHTML    = '→ Use the <strong>Non-Resident Tax Calculator</strong> tab to estimate your withholding.';
  } else {
    statusEl.textContent  = '❓ Residency status requires professional review';
    statusEl.className    = 'result-status blue';
    nextHint.innerHTML    = '→ Consult a Canadian tax professional or CRA.';
  }

  detailEl.textContent = result.reason;
  goWizardStep(3);
}

// ---- RESIDENT CALCULATOR ----

function runResidentCalc() {
  const income   = parseFloat(document.getElementById('res-income').value) || 0;
  const province = document.getElementById('res-province').value;
  const withheld = parseFloat(document.getElementById('res-withheld').value) || 0;

  if (income <= 0) {
    alert('Please enter your Canadian employment income.');
    return;
  }

  const r   = calcResidentTax(income, province, withheld);
  const box = document.getElementById('res-result');
  box.className = 'result-box visible ' + (r.balance >= 0 ? 'refund' : 'owing');

  document.getElementById('res-result-status').textContent =
    r.balance >= 0
      ? `✅ Estimated Refund: ${fmt(r.balance)}`
      : `⚠️ Estimated Amount Owing: ${fmt(Math.abs(r.balance))}`;

  document.getElementById('res-result-status').className =
    'result-status ' + (r.balance >= 0 ? 'green' : 'red');

  document.getElementById('res-breakdown').innerHTML = `
    <table class="tax-table">
      <thead>
        <tr><th>Item</th><th>Amount</th></tr>
      </thead>
      <tbody>
        <tr><td>Gross Employment Income</td><td>${fmt(r.grossIncome)}</td></tr>
        <tr><td>Federal Tax (after basic personal amount ${fmt(FEDERAL_BASIC_PERSONAL)})</td><td>${fmt(r.fedTax)}</td></tr>
        <tr><td>Provincial Tax — ${r.province}</td><td>${fmt(r.provTax)}</td></tr>
        <tr><td>Total Income Tax</td><td>${fmt(r.totalTax)}</td></tr>
        <tr><td>CPP Contributions (${pct(CPP_RATE)})</td><td>${fmt(r.cpp)}</td></tr>
        <tr><td>EI Premiums (${pct(EI_RATE)})</td><td>${fmt(r.ei)}</td></tr>
        <tr><td>Tax Withheld by Employer (from T4 Box 22)</td><td>${fmt(r.withheld)}</td></tr>
        <tr class="total"><td>Estimated Tax Balance</td><td>${r.balance >= 0 ? '' : '-'}${fmt(r.balance)}</td></tr>
      </tbody>
    </table>
    <p class="text-sm mt-4">Effective federal + provincial tax rate: <strong>${r.effectiveRate}%</strong>. CPP and EI are deducted separately from your paycheque — they do not reduce income tax owing. Estimate only — consult CRA for your actual balance.</p>
  `;
}

// ---- NON-RESIDENT CALCULATOR ----

function runNonResCalc() {
  const income   = parseFloat(document.getElementById('nr-income').value) || 0;
  const country  = document.getElementById('nr-country').value;
  const withheld = parseFloat(document.getElementById('nr-withheld').value) || 0;

  if (income <= 0) {
    alert('Please enter your Canadian income.');
    return;
  }

  const r   = calcNonResidentTax(income, country, withheld);
  const box = document.getElementById('nr-result');
  box.className = 'result-box visible ' + (r.balance >= 0 ? 'refund' : 'owing');

  document.getElementById('nr-result-status').textContent =
    r.balance >= 0
      ? `✅ Estimated Refund: ${fmt(r.balance)}`
      : `⚠️ Estimated Additional Tax Owing: ${fmt(Math.abs(r.balance))}`;

  document.getElementById('nr-result-status').className =
    'result-status ' + (r.balance >= 0 ? 'green' : 'red');

  document.getElementById('nr-breakdown').innerHTML = `
    <table class="tax-table">
      <thead>
        <tr><th>Item</th><th>Amount</th></tr>
      </thead>
      <tbody>
        <tr><td>Canadian-Source Income (Employment)</td><td>${fmt(r.grossIncome)}</td></tr>
        <tr><td>Treaty Country</td><td>${r.country}</td></tr>
        <tr><td>Part XIII Withholding Rate</td><td>${r.effectiveRate}%</td></tr>
        <tr><td>Withholding Tax Owing</td><td>${fmt(r.taxOwing)}</td></tr>
        <tr><td>Tax Already Withheld by Employer</td><td>${fmt(r.withheld)}</td></tr>
        <tr class="total"><td>Estimated Balance</td><td>${r.balance >= 0 ? '' : '-'}${fmt(r.balance)}</td></tr>
      </tbody>
    </table>
    <p class="text-sm mt-4"><strong>Treaty basis:</strong> ${r.treatyNote}. Non-residents generally do not file a T1 General. Withholding is a final tax unless you elect under s.216 or s.217. Confirm your treaty status at canada.ca.</p>
  `;
}

// ---- INIT ----

document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initAccordions();
  goWizardStep(1);

  // Wizard buttons
  const btnNext1 = document.getElementById('btn-wizard-next1');
  if (btnNext1) btnNext1.addEventListener('click', () => {
    const visa = document.getElementById('w-visa').value;
    const prov = document.getElementById('w-province').value;
    if (!visa || !prov) { alert('Please select your visa type and province.'); return; }
    goWizardStep(2);
  });

  const btnNext2 = document.getElementById('btn-wizard-next2');
  if (btnNext2) btnNext2.addEventListener('click', () => {
    const days = document.getElementById('w-days').value;
    if (!days || parseInt(days) < 0) { alert('Please enter number of days.'); return; }
    runWizard();
  });

  const btnBack2 = document.getElementById('btn-wizard-back2');
  if (btnBack2) btnBack2.addEventListener('click', () => goWizardStep(1));

  const btnBack3 = document.getElementById('btn-wizard-back3');
  if (btnBack3) btnBack3.addEventListener('click', () => goWizardStep(2));

  const btnRestart = document.getElementById('btn-wizard-restart');
  if (btnRestart) btnRestart.addEventListener('click', () => goWizardStep(1));

  // Resident calculator
  const btnResCalc = document.getElementById('btn-res-calc');
  if (btnResCalc) btnResCalc.addEventListener('click', runResidentCalc);

  // Non-resident calculator
  const btnNrCalc = document.getElementById('btn-nr-calc');
  if (btnNrCalc) btnNrCalc.addEventListener('click', runNonResCalc);
});
