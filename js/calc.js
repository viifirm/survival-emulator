/* Survival Emulator — pure calculation engine (no DOM, no deps).
   Loads in browser (window.SurvivalCalc) and in Node (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SurvivalCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAX_BRACKETS = [
    { limit: 3000, rate: 0.03, deduction: 0 },
    { limit: 12000, rate: 0.10, deduction: 210 },
    { limit: 25000, rate: 0.20, deduction: 1410 },
    { limit: 35000, rate: 0.25, deduction: 2660 },
    { limit: 55000, rate: 0.30, deduction: 5290 },
    { limit: 80000, rate: 0.35, deduction: 9190 },
    { limit: Infinity, rate: 0.45, deduction: 12990 }
  ];

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  // Monthly 个税 on an already-deducted taxable amount.
  function calcIncomeTax(taxableMonthly) {
    const t = num(taxableMonthly, 0);
    if (t <= 0) return 0;
    for (const b of TAX_BRACKETS) {
      if (t <= b.limit) return Math.max(0, t * b.rate - b.deduction);
    }
    return 0;
  }

  // Employee-side 社保 + 公积金 only (what leaves the take-home pay).
  // Employer shares are not modelled — they never reach the worker's account.
  function calcSocialInsurance(grossMonthly, social) {
    const s = social || {};
    const gross = Math.max(0, num(grossMonthly, 0));
    const floor = num(s.baseFloor, 0);
    const ceiling = num(s.baseCeiling, 0);
    let base = gross;
    if (floor > 0) base = Math.max(base, floor);
    if (ceiling > 0) base = Math.min(base, ceiling);
    const pension = base * num(s.pensionRate, 0.08);
    const medical = base * num(s.medicalRate, 0.02) + num(s.medicalFixed, 3);
    const unemployment = base * num(s.unemploymentRate, 0.005);
    const injury = base * num(s.injuryRate, 0.002);
    const maternity = base * num(s.maternityRate, 0.005);
    const housing = s.housingEnabled === false ? 0 : base * num(s.housingRate, 0.12);
    return { base, pension, medical, unemployment, injury, maternity, housing,
             total: pension + medical + unemployment + injury + maternity + housing };
  }

  function dayCost(p, kind) {
    if (kind === 'work') {
      return num(p.breakfastWork) + num(p.lunchWork) + num(p.dinnerWork) + num(p.transport);
    }
    return num(p.breakfastWeekend) + num(p.lunchWeekend) + num(p.dinnerWeekend) + num(p.amusement);
  }

  // Annual food + transport + amusement for one person.
  // Retired: every day uses the weekend pattern (no transport).
  function annualDailyCost(person, workdaysPerWeek, retired, retiredUseWeekendPattern) {
    const wd = Math.max(0, Math.min(7, num(workdaysPerWeek, 5)));
    if (retired && retiredUseWeekendPattern !== false) return dayCost(person, 'week') * 7 * 52;
    return dayCost(person, 'work') * wd * 52 + dayCost(person, 'week') * (7 - wd) * 52;
  }

  function otherYearlyAmount(item, working) {
    if (item.afterRetirement === false && !working) return 0;
    const amt = num(item.amount, 0);
    return item.freq === 'yearly' ? amt : amt * 12;
  }

  function simulate(cfg) {
    const startAge = Math.round(num(cfg.currentAge, 30));
    const endAge = Math.round(num(cfg.endAge, 100));
    const startYear = Math.round(num(cfg.startYear, new Date().getFullYear()));
    const workUntilAge = Math.round(num(cfg.workUntilAge, 60));
    // Pension is statutory: male 60, female 55 (explicit statutoryAge overrides).
    // If work ends before the statutory age there is an income gap; if work
    // continues past it, pension starts at actual retirement (work-until age).
    const statutoryAge = cfg.statutoryAge != null && cfg.statutoryAge !== ''
      ? Math.round(num(cfg.statutoryAge, 60))
      : (cfg.gender === 'female' ? 55 : 60);
    const pensionStartAge = Math.max(workUntilAge, statutoryAge);
    const rate = num(cfg.interestRate, 0) / 100;
    const growth = num(cfg.incomeGrowth, 0) / 100;
    const pensionGrowth = num(cfg.pensionGrowth, 0) / 100;
    const stdDed = num(cfg.standardDeduction, 5000);
    const specialDed = num(cfg.specialDeduction, 0);
    const retireeMedicalRate = num(cfg.retireeMedicalRate, 0) / 100;
    const people = [cfg.self || {}].concat(Array.isArray(cfg.family) ? cfg.family : []);
    const others = Array.isArray(cfg.others) ? cfg.others : [];

    let balance = num(cfg.startSavings, 0);
    const rows = [];
    let totalInterest = 0, totalSpending = 0, totalNetIncome = 0, peak = balance;
    let firstNegativeAge = null, balanceAtRetirement = null;

    for (let age = startAge; age <= endAge; age++) {
      const year = startYear + (age - startAge);
      const working = age < workUntilAge;
      const pensioner = age >= pensionStartAge;
      const yearsElapsed = age - startAge;
      const opening = balance;
      const interest = opening * rate;
      let gross = 0, social = 0, tax = 0, net = 0, phase = 'work';

      if (working) {
        gross = num(cfg.monthlyIncome, 0) * Math.pow(1 + growth, yearsElapsed);
        social = calcSocialInsurance(gross, cfg.social).total;
        tax = calcIncomeTax(gross - social - stdDed - specialDed);
        net = gross - social - tax;
      } else if (pensioner) {
        phase = 'pension';
        gross = num(cfg.pensionMonthly, 0) * Math.pow(1 + pensionGrowth, yearsElapsed - (pensionStartAge - startAge));
        social = gross * retireeMedicalRate; // retiree medical deduction only, pension is 个税-exempt
        net = gross - social;
        if (balanceAtRetirement === null) balanceAtRetirement = opening;
      } else {
        phase = 'gap'; // work has ended but statutory pension age not reached: no income
      }

      let food = 0;
      for (const p of people) food += annualDailyCost(p, cfg.workdaysPerWeek, !working, cfg.retiredUseWeekendPattern);
      let other = 0;
      for (const o of others) other += otherYearlyAmount(o, working);

      const spending = food + other;
      const incomeYearly = net * 12;
      const netFlow = incomeYearly - spending;
      balance = opening + interest + netFlow;

      totalInterest += interest;
      totalSpending += spending;
      totalNetIncome += incomeYearly;
      if (balance > peak) peak = balance;
      if (firstNegativeAge === null && balance < 0) firstNegativeAge = age;

      rows.push({
        age, year, working, pensioner, phase,
        grossMonthly: gross, socialMonthly: social, taxMonthly: tax, netMonthly: net,
        incomeYearly, deductionsYearly: (social + tax) * 12,
        interest, foodYearly: food, otherYearly: other, spendingYearly: spending,
        netFlow, opening, closing: balance
      });
    }

    return {
      rows,
      summary: {
        finalBalance: balance,
        balanceAtRetirement,
        pensionStartAge, statutoryAge,
        firstNegativeAge,
        totalInterest, totalSpending, totalNetIncome,
        peakBalance: peak,
        depleted: firstNegativeAge !== null
      }
    };
  }

  return { TAX_BRACKETS, num, calcIncomeTax, calcSocialInsurance, dayCost, annualDailyCost, otherYearlyAmount, simulate };
});
