import { useEffect, useState } from 'react';
import type { UpgradeOption } from '../game/systems/upgrades';
import type { HudSnapshot } from '../game/GameEngine';
import type { TFn } from '../i18n';
import { WEAPON_BY_ID } from '../config/weapons.config';
import { fmtStat } from '../utils/format';

interface Props {
  options: UpgradeOption[];
  hud: HudSnapshot;
  t: TFn;
  onChoose: (i: number) => void;
  onReroll: () => void;
  onSkip: () => void;
  onBanish: (i: number) => void;
}

const PCT_PASSIVES = new Set([
  'might',
  'attackSpeed',
  'cooldown',
  'crit',
  'critDamage',
  'moveSpeed',
  'area',
  'projSpeed',
  'magnet',
  'growth',
  'luck',
  'duration',
  'energy',
  'mechanical',
]);

function deltaText(o: UpgradeOption, stat: string, from: number, to: number): string {
  const isPassive = o.type === 'newPassive' || o.type === 'passiveUpgrade';
  if (isPassive) {
    const f = (v: number) =>
      PCT_PASSIVES.has(stat) ? `${Math.round(v * 100)}%` : Number.isInteger(v) ? String(v) : v.toFixed(1);
    return `${f(from)} → ${f(to)}`;
  }
  if (o.type === 'newWeapon') return fmtStat(stat, to);
  return `${fmtStat(stat, from)} → ${fmtStat(stat, to)}`;
}

export function LevelUpModal({ options, hud, t, onChoose, onReroll, onSkip, onBanish }: Props) {
  const [banishMode, setBanishMode] = useState(false);
  // brief guard so a finger still dragging the joystick can't pick a card by accident
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    setArmed(false);
    const id = setTimeout(() => setArmed(true), 350);
    return () => clearTimeout(id);
  }, [options]);
  const name = (o: UpgradeOption) =>
    o.type === 'recovery'
      ? t('levelup.recovery')
      : o.type === 'gold'
        ? t('levelup.gold')
        : t(`${o.type.includes('Weapon') ? 'weapon' : 'passive'}.${o.id}.name`);
  const desc = (o: UpgradeOption) =>
    o.type === 'recovery' || o.type === 'gold'
      ? ''
      : t(`${o.type.includes('Weapon') ? 'weapon' : 'passive'}.${o.id}.desc`);
  return (
    <div
      className="modal levelup no-joy"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lvl-title"
      data-testid="levelup"
    >
      <h2 id="lvl-title">{t('levelup.title')}</h2>
      <p className="sub">{banishMode ? t('levelup.banishHint') : t('levelup.choose')}</p>
      <div className="cards">
        {options.map((o, i) => {
          const isNew = o.type === 'newWeapon' || o.type === 'newPassive';
          const color = o.type.includes('Weapon') ? WEAPON_BY_ID[o.id]?.color : undefined;
          return (
            <button
              key={`${o.id}-${i}`}
              className={`card rarity-${o.rarity} ${banishMode && isNew ? 'banishable' : ''}`}
              data-testid={`upgrade-card-${i}`}
              disabled={!armed}
              onClick={() => {
                if (banishMode) {
                  if (isNew) {
                    onBanish(i);
                    setBanishMode(false);
                  }
                  return;
                }
                onChoose(i);
              }}
              style={color ? { ['--accent' as string]: color } : undefined}
            >
              <div className="card-head">
                <span className="card-icon">{o.icon}</span>
                <div>
                  <div className="card-name">{name(o)}</div>
                  <div className="card-meta">
                    <span className={`rarity rarity-${o.rarity}`}>{t(`rarity.${o.rarity}`)}</span>
                    {isNew ? (
                      <span className="new-tag">{t('levelup.new')}</span>
                    ) : (
                      o.level > 0 && <span>{t('levelup.lv', { a: o.level, b: o.nextLevel })}</span>
                    )}
                  </div>
                </div>
                <kbd className="desktop-only">{i + 1}</kbd>
              </div>
              <div className="card-desc">{desc(o)}</div>
              {o.deltas.length > 0 && (
                <ul className="deltas">
                  {o.deltas.slice(0, 4).map((d) => (
                    <li key={d.stat}>
                      <span>{t(`statName.${d.stat}`)}</span> <b>{deltaText(o, d.stat, d.from, d.to)}</b>
                    </li>
                  ))}
                </ul>
              )}
              {o.evolvesTo && (
                <div className={`evo-hint ${o.evolutionReady ? 'ready' : ''}`}>
                  🧬{' '}
                  {o.evolutionReady
                    ? t('levelup.evolutionReady')
                    : t('levelup.evolutionHint', {
                        name: t(`weapon.${o.evolvesTo}.name`),
                        passive: t(`passive.${o.evolutionPassive}.name`),
                      })}
                </div>
              )}
            </button>
          );
        })}
      </div>
      <div className="levelup-actions">
        <button className="btn small" disabled={hud.rerolls <= 0} onClick={onReroll} data-testid="reroll">
          🎲 {t('levelup.reroll', { n: hud.rerolls })}
        </button>
        <button className="btn small" disabled={hud.skips <= 0} onClick={onSkip}>
          ⏭ {t('levelup.skip', { n: hud.skips })}
        </button>
        <button
          className={`btn small ${banishMode ? 'active' : ''}`}
          disabled={hud.banishes <= 0}
          onClick={() => setBanishMode((b) => !b)}
        >
          🚫 {t('levelup.banish', { n: hud.banishes })}
        </button>
      </div>
      <p className="hint desktop-only">{t('levelup.keyHint')}</p>
    </div>
  );
}
