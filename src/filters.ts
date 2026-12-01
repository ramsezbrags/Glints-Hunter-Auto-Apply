import type { Config } from './config.js';
import type { RecommendedJob } from './types.js';

export interface FilterDecision {
  ok: boolean;
  reason?: string;
}

const CURRENCY_TO_IDR: Record<string, number> = {
  IDR: 1,
  USD: 15500,
  SGD: 11500,
  MYR: 3500,
  AUD: 10000,
  EUR: 16500,
};

export interface ExtractedSalary {
  min: number;
  max: number;
  minIdr: number;
  currency: string;
}

export function extractJobSalary(job: RecommendedJob): ExtractedSalary | null {
  if (job.shouldShowSalary === false) return null;
  const list = job.JobSalaries;
  if (!Array.isArray(list) || list.length === 0) return null;
  const sal = list.find((s) => s && (s.minAmount > 0 || s.maxAmount > 0));
  if (!sal) return null;
  const min = sal.minAmount > 0 ? sal.minAmount : sal.maxAmount;
  const max = sal.maxAmount > 0 ? sal.maxAmount : sal.minAmount;
  const currency = (sal.CurrencyCode || 'IDR').toUpperCase();
  const rate = CURRENCY_TO_IDR[currency] ?? 1;
  return { min, max, minIdr: min * rate, currency };
}

export function formatSalaryJt(amount: number): string {
  const jt = amount / 1_000_000;
  const formatted = Number.isInteger(jt) ? String(jt) : jt.toFixed(1).replace(/.0$/, '').replace('.', ',');
  return `${formatted}jt`;
}

export function formatJobSalaryRange(sal: ExtractedSalary): string {
  if (sal.currency !== 'IDR') return `${sal.currency} ${sal.min}-${sal.max}`;
  if (sal.min === sal.max) return `Rp ${formatSalaryJt(sal.min)}`;
  return `Rp ${formatSalaryJt(sal.min).replace('jt', '')}-${formatSalaryJt(sal.max)}`;
}

export function formatExpRange(job: RecommendedJob): string {
  const min = typeof job.minYearsOfExperience === 'number' ? job.minYearsOfExperience : 0;
  const max = typeof job.maxYearsOfExperience === 'number' ? job.maxYearsOfExperience : 0;
  if (min === 0 && max === 0) return '0y';
  if (max > 0 && max < 99) return `${min}-${max}y`;
  return `${min}y+`;
}

export function decideJob(job: RecommendedJob, cfg: Config['filters']): FilterDecision {
  if (cfg.skipFraudFlagged && job.fraudReportFlag) {
    return { ok: false, reason: 'fraud-flagged' };
  }
  if (cfg.skipApplied && job.isApplied) {
    return { ok: false, reason: 'already-applied' };
  }
  if (job.status && job.status !== 'OPEN') {
    return { ok: false, reason: `status=${job.status}` };
  }
  if (cfg.applyAll) return { ok: true };
  if (cfg.remoteOnly && !job.isRemote) {
    return { ok: false, reason: 'not-remote' };
  }
  if (cfg.jobTypes.length && !cfg.jobTypes.includes(job.type)) {
    return { ok: false, reason: `type=${job.type}` };
  }
  if (cfg.workArrangements.length && !cfg.workArrangements.includes(job.workArrangementOption)) {
    return { ok: false, reason: `arrangement=${job.workArrangementOption}` };
  }

  const haystack = `${job.title ?? ''} ${job.Company?.displayName ?? ''}`.toLowerCase();
  if (cfg.excludeKeywords.length) {
    const hit = cfg.excludeKeywords.find((k) => k && haystack.includes(k.toLowerCase()));
    if (hit) return { ok: false, reason: `excluded:${hit}` };
  }
  if (cfg.includeKeywords.length) {
    const ok = cfg.includeKeywords.some((k) => k && haystack.includes(k.toLowerCase()));
    if (!ok) return { ok: false, reason: 'no-include-keyword' };
  }

  const expMin = typeof job.minYearsOfExperience === 'number' ? job.minYearsOfExperience : 0;
  if (expMin > cfg.minYearsOfExperienceMax) {
    return { ok: false, reason: `min-exp=${expMin}` };
  }

  const sal = extractJobSalary(job);
  if (sal !== null) {
    if (cfg.minSalary > 0 && sal.minIdr < cfg.minSalary) {
      return { ok: false, reason: `low-salary:${formatSalaryJt(sal.min)}<${formatSalaryJt(cfg.minSalary)}` };
    }
  } else {
    if (cfg.minYearsOfExperienceMin > 0 && expMin < cfg.minYearsOfExperienceMin) {
      return { ok: false, reason: `min-exp-low:${formatExpRange(job)}<${cfg.minYearsOfExperienceMin}y` };
    }
  }

  return { ok: true };
}