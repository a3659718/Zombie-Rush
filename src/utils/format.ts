import type { TFn } from '../i18n';

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtNum(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
}

export function fmtStat(stat: string, v: number): string {
  if (['cooldown', 'duration'].includes(stat)) return `${v.toFixed(2)}s`;
  if (
    [
      'might',
      'attackSpeed',
      'crit',
      'critDamage',
      'moveSpeed',
      'area',
      'projSpeed',
      'magnet',
      'growth',
      'luck',
      'energy',
      'mechanical',
      'cooldownR',
      'duration%',
    ].includes(stat)
  )
    return `+${Math.round(v * 100)}%`;
  if (stat === 'regen') return `+${v.toFixed(1)}`;
  if (stat === 'pierce' && v > 100) return '∞';
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function download(filename: string, text: string, mime = 'application/json'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Human-readable name for a death cause / damage source id (enemy, boss, hazard, event, quit). */
export function causeName(id: string, t: TFn): string {
  for (const k of [`enemy.${id}.name`, `boss.${id}.name`, `cause.${id}`]) {
    const s = t(k);
    if (s !== k) return s;
  }
  return t('cause.unknown');
}
