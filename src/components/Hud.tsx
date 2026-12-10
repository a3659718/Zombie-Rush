import type { HudSnapshot } from '../game/GameEngine';
import type { TFn } from '../i18n';
import { fmtTime } from '../utils/format';

interface Props {
  hud: HudSnapshot;
  t: TFn;
  onPause: () => void;
  onSkill: () => void;
}

const SKILL_ICON: Record<string, string> = {
  heal: '💉',
  bulletRing: '🎆',
  turret: '🤖',
  pulse: '💫',
  blink: '💨',
  flameBurst: '🔥',
  invulnerable: '🛡️',
  frostNova: '❄️',
};

export function Hud({ hud, t, onPause, onSkill }: Props) {
  const hpPct = Math.max(0, (hud.hp / hud.maxHp) * 100);
  const xpPct = Math.min(100, (hud.xp / hud.xpNext) * 100);
  const skillReady = hud.skillCd <= 0;
  const skillPct = hud.skillMax > 0 ? (1 - hud.skillCd / hud.skillMax) * 100 : 100;
  const timeText = hud.timed ? fmtTime(hud.remaining) : fmtTime(hud.time);
  const urgent = hud.timed && hud.remaining <= 30;
  return (
    <div className="hud" data-testid="hud">
      <div className="xpbar" role="progressbar" aria-valuenow={Math.round(xpPct)} aria-label="XP">
        <div className="xpfill" style={{ width: `${xpPct}%` }} />
        <span className="xplevel" data-testid="hud-level">
          {t('hud.level', { n: hud.level })}
        </span>
      </div>
      <div className="hud-top">
        <div className="hud-left">
          <div className="hpbar" role="progressbar" aria-valuenow={Math.round(hpPct)} aria-label="HP">
            <div className={`hpfill ${hpPct < 30 ? 'low' : ''}`} style={{ width: `${hpPct}%` }} />
            <span data-testid="hud-hp">
              {Math.ceil(hud.hp)} / {Math.round(hud.maxHp)}
            </span>
          </div>
          <div className="hud-stats">
            <span title={t('hud.kills')}>
              💀 <b data-testid="hud-kills">{hud.kills}</b>
            </span>
            <span>🪙 {hud.gold}</span>
            {hud.invulnerable && <span className="tag">✨ {t('hud.invulnerable')}</span>}
          </div>
        </div>
        <div className={`hud-timer ${urgent ? 'urgent' : ''}`} data-testid="hud-timer">
          {!hud.timed && <small>{t('hud.endless')} </small>}
          {timeText}
        </div>
        <button
          className="icon-btn pause-btn no-joy"
          aria-label={t('hud.pause')}
          onClick={onPause}
          data-testid="pause-btn"
        >
          ⏸
        </button>
      </div>
      <div className="hud-slots">
        {hud.weapons.map((w) => (
          <div
            key={w.id}
            className={`slot ${w.evolved ? 'evolved' : ''} ${w.evoReady ? 'evo-ready' : ''}`}
            title={t(`weapon.${w.id}.name`)}
            data-testid={`slot-${w.id}`}
          >
            <span>{w.icon}</span>
            <small>{w.evolved ? '★' : w.level}</small>
          </div>
        ))}
        <div className="slot-sep" />
        {hud.passives.map((p) => (
          <div key={p.id} className="slot passive" title={t(`passive.${p.id}.name`)}>
            <span>{p.icon}</span>
            <small>{p.level}</small>
          </div>
        ))}
      </div>
      {hud.boss && (
        <div className="bossbar" data-testid="bossbar">
          <div className="bossname">
            {t(`boss.${hud.boss.id}.name`)} {hud.boss.mini ? '(mini)' : ''} ·{' '}
            {t('hud.phase', { n: hud.boss.phase })}
          </div>
          <div className="bossbar-track">
            <div
              className="bossbar-fill"
              style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {hud.bossWarning && (
        <div className="boss-warning" role="alert">
          ⚠{' '}
          {hud.bossWarning.mini
            ? t('hud.miniBossIncoming', { name: t(`boss.${hud.bossWarning.id}.name`) })
            : t('hud.bossIncoming', { name: t(`boss.${hud.bossWarning.id}.name`) })}
        </div>
      )}
      {hud.events.length > 0 && (
        <div className="hud-events">
          {hud.events.map((e) => (
            <div key={e.id} className="event-chip">
              {t(`event.${e.id}.name`)} · {Math.ceil(e.remaining)}s
            </div>
          ))}
        </div>
      )}
      <button
        className={`skill-btn no-joy ${skillReady ? 'ready' : ''}`}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSkill();
        }}
        // keyboard / switch activation (pointer activation is handled on pointerdown for latency)
        onClick={(e) => {
          if (e.detail === 0) onSkill();
        }}
        aria-label={`${t('hud.skill')}: ${t(`skill.${hud.skillKind}`)}`}
        data-testid="skill-btn"
        style={{ ['--pct' as string]: `${skillPct}%` }}
      >
        <span>{SKILL_ICON[hud.skillKind] ?? '⭐'}</span>
        {!skillReady && <small>{Math.ceil(hud.skillCd)}</small>}
        <kbd className="desktop-only">Space</kbd>
      </button>
    </div>
  );
}
