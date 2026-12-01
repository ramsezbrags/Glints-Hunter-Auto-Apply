import chalk from 'chalk';
import Table from 'cli-table3';
import figlet from 'figlet';
import gradient from 'gradient-string';
import { loadConfig } from './config.js';
import type { Engine, EngineEvent, RunSummary } from './engine.js';
import { extractJobSalary, formatJobSalaryRange, formatSalaryJt } from './filters.js';
import type { MeFragment, RecommendedJob } from './types.js';

// Warm Vanilla / Earth-Tone Palette (optimal di background terminal gelap)
const brand = gradient(['#FAF5E8', '#DBA44E', '#B87D4B']);
const fire = gradient(['#DBA44E', '#D16658', '#B85042']);
const cool = gradient(['#EAE0C8', '#739676']);

const cCream = chalk.hex('#FAF5E8');
const cVanilla = chalk.hex('#EDE6D6');
const cMuted = chalk.hex('#9C8F82');
const cCaramel = chalk.hex('#B87D4B');
const cHoney = chalk.hex('#DBA44E');
const cSage = chalk.hex('#739676');
const cTerra = chalk.hex('#D16658');
const cDusty = chalk.hex('#6A94B3');
const cTeal = chalk.hex('#639E9E');
const cMauve = chalk.hex('#A87C93');

interface Row {
  job: RecommendedJob;
  state: 'scanning' | 'skipped' | 'applying' | 'applied' | 'failed';
  reason?: string;
  applicationId?: string;
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const ANSI_REGEX = /\x1b\[[0-9;]*[a-zA-Z]/g;
const visualLength = (s: string): number => s.replace(ANSI_REGEX, '').length;

export class Dashboard {
  private rows: Row[] = [];
  private logs: string[] = [];
  private me: MeFragment | null = null;
  private currentPage = 0;
  private spinnerFrame = 0;
  private timer: NodeJS.Timeout | null = null;
  private finalSummary: RunSummary | null = null;
  private startedAt = Date.now();
  private status: 'idle' | 'running' | 'finished' = 'idle';
  private limitNotice: string | null = null;
  private dryRun: boolean;
  private minSalary: number;
  private minExp: number;
  private jobTypesLabel: string;
  private maxRows = 12;
  private maxLogs = 6;
  private introsSent = 0;
  private prevFrame: string[] = [];
  private dirty = true;
  private inAltScreen = false;
  private resizeHandler: (() => void) | null = null;
  private bannerLines: string[] = [];

  constructor(opts: { dryRun?: boolean; minSalary?: number; minExp?: number } = {}) {
    this.dryRun = opts.dryRun ?? false;
    const cfg = loadConfig();
    this.minSalary = opts.minSalary ?? cfg.filters.minSalary ?? 0;
    this.minExp = opts.minExp ?? cfg.filters.minYearsOfExperienceMin ?? 0;
    this.jobTypesLabel = cfg.filters.jobTypes.length ? cfg.filters.jobTypes.join('/') : 'ALL';
    this.buildBanner();
  }

  private buildBanner(): void {
    let art: string;
    try { art = figlet.textSync('GLINTS', { font: 'ANSI Shadow' }); } catch { art = figlet.textSync('GLINTS'); }
    this.bannerLines = art.replace(/\n+$/, '').split('\n').map((l) => brand(l));
  }

  attach(engine: Engine): void { engine.on('event', (e: EngineEvent) => this.handle(e)); this.start(); }

  start(): void {
    this.status = 'running';
    this.startedAt = Date.now();
    process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[H');
    this.inAltScreen = true;
    this.prevFrame = [];
    this.resizeHandler = () => { this.prevFrame = []; this.dirty = true; process.stdout.write('\x1b[2J\x1b[H'); };
    process.stdout.on('resize', this.resizeHandler);
    this.timer = setInterval(() => { this.spinnerFrame = (this.spinnerFrame + 1) % SPINNER.length; this.render(); }, 200);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.resizeHandler) process.stdout.off('resize', this.resizeHandler);
    this.resizeHandler = null;
    this.dirty = true;
    this.render();
    if (!process.env.FAST_TUI) {
      const elapsed = Date.now() - this.startedAt;
      if (elapsed < 1500) { const until = Date.now() + (1500 - elapsed); while (Date.now() < until) {} }
    }
    if (this.inAltScreen) { process.stdout.write('\x1b[?25h\x1b[?1049l'); this.inAltScreen = false; }
    if (this.finalSummary) process.stdout.write(this.renderSummary(this.finalSummary) + '\n');
  }

  private handle(e: EngineEvent): void {
    switch (e.type) {
      case 'started': this.pushLog('info', `Run started — ${e.runId}${this.dryRun ? ' [dry-run]' : ''}`); break;
      case 'me': this.me = e.me; this.pushLog('info', `Logged in as ${e.me.firstName} ${e.me.lastName} (${e.me.applicationsCount} previous applications)`); break;
      case 'page': this.currentPage = e.page; this.pushLog('info', `[${e.sourceLabel}] page ${e.page} → ${e.got} jobs`); break;
      case 'candidate': this.upsertRow(e.job, { state: 'scanning' }); break;
      case 'skipped': this.upsertRow(e.job, { state: 'skipped', reason: e.reason }); break;
      case 'applying': this.upsertRow(e.job, { state: 'applying' }); break;
      case 'applied': this.upsertRow(e.job, { state: 'applied', applicationId: e.applicationId }); this.pushLog('info', `✓ Applied to ${e.job.title} @ ${e.job.Company?.displayName ?? '?'}`); break;
      case 'apply-failed': this.upsertRow(e.job, { state: 'failed', reason: e.error }); this.pushLog('error', `✗ ${e.job.title}: ${e.error}`); break;
      case 'intro-sent': this.introsSent++; this.pushLog('info', `✉ intro sent → ${e.job.title} (channel ${e.channelId.slice(0, 8)})`); break;
      case 'intro-failed': this.pushLog('warn', `intro failed for ${e.job.title}: ${e.error}`); break;
      case 'limit-reached': this.limitNotice = `${e.scope}-cap reached at ${e.count}`; this.pushLog('warn', `Limit reached (${e.scope}=${e.count})`); break;
      case 'log': this.pushLog(e.level, e.message); break;
      case 'finished': this.finalSummary = e.summary; this.status = 'finished'; this.pushLog('info', `Run finished — applied ${e.summary.applied}/${e.summary.scanned}`); break;
    }
    this.dirty = true;
  }

  private upsertRow(job: RecommendedJob, patch: Partial<Row>): void {
    const idx = this.rows.findIndex((r) => r.job.id === job.id);
    if (idx >= 0) this.rows[idx] = { ...this.rows[idx]!, ...patch, job };
    else this.rows.unshift({ job, state: patch.state ?? 'scanning', reason: patch.reason, applicationId: patch.applicationId });
    if (this.rows.length > this.maxRows) this.rows.length = this.maxRows;
  }

  private pushLog(level: 'info' | 'warn' | 'error', message: string): void {
    const ts = new Date().toLocaleTimeString();
    const tagColor = level === 'error' ? cTerra : level === 'warn' ? cHoney : cMuted;
    this.logs.unshift(`${cMuted(ts)} ${tagColor(level.toUpperCase().padEnd(5))} ${cVanilla(message)}`);
    if (this.logs.length > this.maxLogs) this.logs.length = this.maxLogs;
  }

  private buildFrame(): string[] {
    const lines: string[] = [...this.bannerLines, ...this.renderHeader(), ''];
    for (const l of this.renderTable().split('\n')) lines.push(l);
    lines.push('', cool('■ Logs'));
    if (!this.logs.length) lines.push(cMuted('  (no events yet)'));
    else for (const l of this.logs) lines.push(l);
    return lines;
  }

  private progressBar(done: number, total: number, width = 24): string {
    const ratio = total > 0 ? Math.min(1, done / total) : 0;
    const filled = Math.round(ratio * width);
    return `${brand('█'.repeat(filled)) + cMuted('░'.repeat(width - filled))} ${cCream.bold(`${Math.round(ratio * 100)}%`)}`;
  }

  private render(): void {
    if (!this.dirty && this.status !== 'running') return;
    const frame = this.buildFrame();
    const cols = process.stdout.columns ?? 140;
    const out: string[] = [];
    const max = Math.max(frame.length, this.prevFrame.length);
    for (let i = 0; i < max; i++) {
      const next = frame[i] ?? '';
      if (next === this.prevFrame[i]) continue;
      const trimmed = visualLength(next) > cols ? truncateAnsi(next, cols) : next;
      out.push(`\x1b[${i + 1};1H\x1b[2K${trimmed}`);
    }
    if (frame.length < this.prevFrame.length) {
      for (let i = frame.length; i < this.prevFrame.length; i++) out.push(`\x1b[${i + 1};1H\x1b[2K`);
    }
    if (out.length) { out.push(`\x1b[${frame.length + 1};1H`); process.stdout.write(out.join('')); }
    this.prevFrame = frame;
    this.dirty = false;
  }

  private renderHeader(): string[] {
    const elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
    const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    const sp = this.status === 'running' ? cHoney(SPINNER[this.spinnerFrame] ?? '*') : this.status === 'finished' ? cSage('✓') : cMuted('○');
    const dry = this.dryRun ? cHoney.bold(' DRY-RUN') : '';
    const who = this.me ? `${this.me.firstName} ${this.me.lastName}` : '...';
    const stats = this.finalSummary ?? this.liveStats();
    const top = `${sp}  ${brand('⟢ Auto-Apply Engine') + dry}  ${cMuted('·')}  ${cCream.bold(who)}  ${cMuted('·')}  ${cMuted(`⏱ ${m}:${s}`)}`;
    const salLabel = this.minSalary > 0 ? `Rp ${formatSalaryJt(this.minSalary)}+` : 'Any';
    const expLabel = this.minExp > 0 ? `${this.minExp}y+` : 'Any';
    const filterBar = cCaramel(`Filter: Salary >= ${salLabel} (No salary listed: Exp ${expLabel})`) + cMuted(` · ${this.jobTypesLabel}`);
    const counts =
      cMuted(`page ${this.currentPage}   `) +
      cSage(`● applied ${cSage.bold(stats.applied)}`) + '   ' +
      cTeal(`✉ intros ${cTeal.bold(stats.introsSent)}`) + '   ' +
      cHoney(`▲ skipped ${cHoney.bold(stats.skipped)}`) + '   ' +
      cTerra(`✗ failed ${cTerra.bold(stats.failed)}`) + '   ' +
      cMuted(`scanned ${stats.scanned}`);
    return [top, filterBar, counts, cMuted('apply ') + this.progressBar(stats.applied, stats.scanned || 1)];
  }

  private liveStats(): RunSummary {
    return { runId: '', startedAt: '', finishedAt: '', scanned: this.rows.length, applied: this.rows.filter((r) => r.state === 'applied').length, skipped: this.rows.filter((r) => r.state === 'skipped').length, failed: this.rows.filter((r) => r.state === 'failed').length, introsSent: this.introsSent, reasons: {} };
  }

  private renderTable(): string {
    const t = new Table({
      head: [
        cHoney.bold('◆ State'),
        cHoney.bold('Job'),
        cHoney.bold('Company'),
        cHoney.bold('Posted'),
        cHoney.bold('Type'),
        cHoney.bold('Salary'),
        cHoney.bold('Exp'),
        cHoney.bold('Note'),
      ],
      colWidths: [10, 23, 15, 11, 12, 14, 9, 20],
      wordWrap: false,
      style: { head: [], border: ['yellow'] },
      chars: { top: '─', 'top-mid': '┬', 'top-left': '╭', 'top-right': '╮', bottom: '─', 'bottom-mid': '┴', 'bottom-left': '╰', 'bottom-right': '╯', left: '│', 'left-mid': '├', mid: '─', 'mid-mid': '┼', right: '│', 'right-mid': '┤', middle: '│' },
    });
    if (!this.rows.length) t.push([cMuted('—'), cMuted('waiting for jobs…'), '', '', '', '', '', '']);
    for (const row of this.rows) {
      const titleColor = row.state === 'applied' ? cCream.bold : row.state === 'failed' ? cTerra : row.state === 'skipped' ? cMuted : cVanilla;
      t.push([
        this.stateBadge(row.state),
        titleColor(truncate(row.job.title, 21)),
        cDusty(truncate(row.job.Company?.displayName ?? row.job.Company?.name ?? '—', 13)),
        this.postedCell(row.job),
        this.typeBadge(row.job.type),
        this.salaryCell(row.job),
        this.expCell(row.job),
        this.noteCell(row),
      ]);
    }
    return t.toString();
  }

  private postedCell(job: RecommendedJob): string {
    const iso = job.createdAt || job.updatedAt;
    if (!iso) return cMuted('—');
    const ms = Date.now() - Date.parse(iso);
    const label = truncate(formatPostedAgo(iso), 9);
    if (Number.isNaN(ms) || ms < 24 * 3600_000) return cSage(label);
    if (ms < 7 * 24 * 3600_000) return cHoney(label);
    return cMuted(label);
  }

  private salaryCell(job: RecommendedJob): string {
    const sal = extractJobSalary(job);
    if (sal === null) return cMuted('Not listed');
    const label = truncate(formatJobSalaryRange(sal), 12);
    return sal.minIdr >= this.minSalary ? cSage(label) : cTerra(label);
  }

  private expCell(job: RecommendedJob): string {
    const min = typeof job.minYearsOfExperience === 'number' ? job.minYearsOfExperience : 0;
    const max = typeof job.maxYearsOfExperience === 'number' ? job.maxYearsOfExperience : 0;
    const raw = (min === 0 && max === 0) ? '0y' : (max > 0 && max < 99) ? `${min}-${max}y` : `${min}y+`;
    const label = truncate(raw, 7);
    return min >= this.minExp ? cTeal(label) : cHoney(label);
  }

  private typeBadge(type?: string): string {
    switch ((type ?? '').toUpperCase()) {
      case 'FULL_TIME': return cSage('● Full-time');
      case 'PART_TIME': return cTeal('● Part-time');
      case 'CONTRACT': return cHoney('▣ Contract');
      case 'INTERNSHIP': return cDusty('✎ Intern');
      case 'PROJECT_BASED': return cMauve('◈ Project');
      case 'FREELANCE': return cCream('✦ Freelance');
      default: return cMuted(type ? `• ${titleCase(type)}` : '—');
    }
  }

  private noteCell(row: Row): string {
    if (row.state === 'applied') return cSage('✓ submitted');
    if (row.state === 'applying') return cDusty('… sending');
    if (row.state === 'scanning') return cMuted('scanning…');
    const r = row.reason ?? '';
    if (r.startsWith('fraud')) return cTerra('⚠ fraud-flagged');
    if (r.startsWith('already-in-history') || r.startsWith('already-applied')) return cMuted('↻ already applied');
    if (r.startsWith('no-include-keyword')) return cHoney('✗ off-keyword');
    if (r.startsWith('excluded')) return cHoney(`✗ ${r.replace('excluded:', 'excl ')}`);
    if (r.startsWith('low-salary:')) return cTerra(`✗ salary ${r.slice(11)}`);
    if (r.startsWith('min-exp-low:')) return cHoney(`✗ exp ${r.slice(12)}`);
    if (r.startsWith('type=')) return cHoney(`✗ type ${r.slice(5)}`);
    if (r.startsWith('arrangement=')) return cHoney(`✗ ${r.slice(12)}`);
    if (r.startsWith('min-exp=')) return cHoney(`✗ exp >${r.slice(8)}y`);
    if (r.startsWith('missing-answers')) return cMauve('✎ needs info');
    if (r.startsWith('questions-failed')) return cTerra('✗ form error');
    if (row.state === 'failed') return cTerra(`✗ ${truncate(r, 18)}`);
    return cMuted(truncate(r, 18));
  }

  private stateBadge(state: Row['state']): string {
    switch (state) {
      case 'scanning': return chalk.bgHex('#639E9E').hex('#1E1A17').bold(' SCAN ');
      case 'applying': return chalk.bgHex('#6A94B3').hex('#FAF5E8').bold(`${SPINNER[this.spinnerFrame] ?? '*'} APPLY`);
      case 'applied': return chalk.bgHex('#5B7A5E').hex('#FAF5E8').bold(' ✓ DONE');
      case 'skipped': return chalk.bgHex('#C48F3F').hex('#1E1A17').bold(' SKIP ');
      case 'failed': return chalk.bgHex('#B85042').hex('#FAF5E8').bold(' ✗ FAIL');
    }
  }

  private renderSummary(s: RunSummary): string {
    const lines = [
      fire('═══ RUN SUMMARY ═══'),
      `  scanned ${cCream.bold(s.scanned)}   ${cSage(`● applied ${cSage.bold(s.applied)}`)}   ${cTeal(`✉ intros ${cTeal.bold(s.introsSent)}`)}   ${cHoney(`▲ skipped ${cHoney.bold(s.skipped)}`)}   ${cTerra(`✗ failed ${cTerra.bold(s.failed)}`)}`,
    ];
    if (this.limitNotice) lines.push(chalk.bgHex('#C48F3F').hex('#1E1A17')(` ${this.limitNotice} `));
    if (s.scanned === 0 && s.applied === 0) lines.push(cHoney('  No jobs scanned.'));
    const reasons = Object.entries(s.reasons).sort((a, b) => b[1] - a[1]);
    if (reasons.length) lines.push(cMuted('  reasons: ') + cVanilla(reasons.map(([k, v]) => `${k}=${v}`).join(', ')));
    return lines.join('\n');
  }
}

function formatPostedAgo(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms) || ms < 60_000) return 'just now';
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  const wk = Math.floor(day / 7);
  if (wk < 5) return `${wk}w ago`;
  const mo = Math.floor(day / 30);
  return `${mo}mo ago`;
}

function titleCase(s: string): string { return s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()); }
function truncate(s: string, n: number): string { return !s ? '' : s.length <= n ? s : s.slice(0, n - 1) + '…'; }
function truncateAnsi(s: string, max: number): string { let visible = 0, out = '', i = 0; while (i < s.length) { const ch = s[i]!; if (ch === '\x1b' && s[i + 1] === '[') { const end = s.indexOf('m', i); if (end >= 0) { out += s.slice(i, end + 1); i = end + 1; continue; } } if (visible >= max) break; out += ch; visible++; i++; } return out; }