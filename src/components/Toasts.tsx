import type { Toast } from '../game/GameEngine';
import type { TFn } from '../i18n';

export type ToastItem = Toast & { key: number };

function text(tt: Toast, t: TFn): string {
  switch (tt.kind) {
    case 'event':
      return `${t(`event.${tt.id}.name`)} — ${t(`event.${tt.id}.desc`)}`;
    case 'boss':
      if (tt.extra === 'defeated') return t('hud.defeated', { name: t(`boss.${tt.id}.name`) });
      if (tt.extra?.startsWith('phase'))
        return `${t(`boss.${tt.id}.name`)} · ${t('hud.phase', { n: tt.extra.slice(5) })}`;
      return '';
    case 'evolve':
      return t('hud.evolved', { from: t(`weapon.${tt.extra}.name`), to: t(`weapon.${tt.id}.name`) });
    case 'hazard':
      return `⚠ ${t(`hazardKind.${tt.id}`)}`;
    case 'achievement':
      return `🏆 ${t(`achievement.${tt.id}.name`)}`;
    default:
      return tt.id;
  }
}

export function Toasts({ items, t }: { items: ToastItem[]; t: TFn }) {
  return (
    <div className="toasts" aria-live="polite">
      {items
        .map((it) => ({ it, s: text(it, t) }))
        .filter((x) => x.s)
        .map(({ it, s }) => (
          <div key={it.key} className={`toast toast-${it.kind}`}>
            {s}
          </div>
        ))}
    </div>
  );
}
