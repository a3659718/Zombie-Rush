import { useEffect, useState } from 'react';
import type { MatchResult } from '../types/game';
import type { TFn } from '../i18n';
import type { MatchRewards } from '../progression/progression';
import type { Best } from '../storage/schema';
import { WEAPON_BY_ID } from '../config/weapons.config';
import { fmtNum, fmtTime } from '../utils/format';

interface Props {
  result: MatchResult;
  rewards: MatchRewards;
  personalBest?: Best;
  t: TFn;
  onAgain: () => void;
  onLobby: () => void;
}

export function ResultScreen({ result: r, rewards, personalBest, t, onAgain, onLobby }: Props) {
  const [msg, setMsg] = useState('');
  const title =
    r.outcome === 'victory'
      ? r.perfect
        ? t('result.perfect')
        : t('result.victory')
      : r.outcome === 'survival'
        ? t('result.survival')
        : t('result.defeat');
  const maxDmg = Math.max(1, ...r.damageByWeapon.map((d) => d.damage));
  const best = [...r.damageByWeapon].sort((a, b) => b.dps - a.dps)[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') onAgain();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onAgain]);

  const share = async () => {
    const text = t('result.shareText', {
      outcome: title,
      time: Math.round(r.time),
      kills: r.kills,
      level: r.level,
      character: t(`character.${r.character}.name`),
    });
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title: t('app.title'), text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMsg(t('result.copied'));
    } catch {
      // user cancelled share sheet or clipboard blocked: show the text so it can be copied manually
      setMsg(`${text} ${url}`);
    }
  };

  return (
    <div
      className={`modal result outcome-${r.outcome} no-joy`}
      role="dialog"
      aria-modal="true"
      data-testid="result"
    >
      <h1 className="result-title" data-testid="result-title" data-outcome={r.outcome}>
        {title}
      </h1>
      {rewards.newBest && <div className="badge">⭐ {t('result.newBest')}</div>}
      {rewards.levelAfter > rewards.levelBefore && (
        <div className="badge">⬆ {t('result.levelUp', { n: rewards.levelAfter })}</div>
      )}
      <div className="result-grid">
        <Stat label={t('result.time')} value={fmtTime(r.time)} />
        <Stat label={t('result.kills')} value={fmtNum(r.kills)} testId="result-kills" />
        <Stat label={t('result.bossKills')} value={String(r.bossKills)} />
        <Stat label={t('result.level')} value={String(r.level)} />
        <Stat label={t('result.damage')} value={fmtNum(r.totalDamage)} />
        <Stat label={t('result.taken')} value={fmtNum(r.damageTaken)} />
        <Stat label={t('result.gold')} value={String(r.gold)} />
        <Stat label={t('result.coins')} value={`+${rewards.coins + rewards.achievementCoins}`} />
        <Stat label={t('result.xp')} value={`+${rewards.accountXp}`} />
        {r.bossHpLeft !== undefined && (
          <Stat label={t('result.bossLeft')} value={`${Math.round(r.bossHpLeft * 100)}%`} />
        )}
        {r.deathCause && <Stat label={t('result.cause')} value={causeName(r.deathCause, t)} />}
        {best && (
          <Stat label={t('result.bestWeapon')} value={`${WEAPON_BY_ID[best.id]?.icon ?? ''} ${best.dps}/s`} />
        )}
      </div>
      {r.evolutions.length > 0 && (
        <div className="result-evos">
          🧬 {t('result.evolutions')}: {r.evolutions.map((e) => t(`weapon.${e}.name`)).join(', ')}
        </div>
      )}
      <h3>{t('result.byWeapon')}</h3>
      <ul className="dmg-bars">
        {r.damageByWeapon
          .filter((d) => d.damage > 0)
          .map((d) => (
            <li key={d.id}>
              <span className="dmg-name">
                {WEAPON_BY_ID[d.id]?.icon} {t(`weapon.${d.id}.name`)}
              </span>
              <span className="dmg-track">
                <span
                  className="dmg-fill"
                  style={{ width: `${(d.damage / maxDmg) * 100}%`, background: WEAPON_BY_ID[d.id]?.color }}
                />
              </span>
              <span className="dmg-val">{fmtNum(d.damage)}</span>
            </li>
          ))}
      </ul>
      {rewards.newAchievements.length > 0 && (
        <div className="result-ach">
          🏆 {t('result.achievements')}:{' '}
          {rewards.newAchievements.map((a) => t(`achievement.${a}.name`)).join(', ')}
        </div>
      )}
      {personalBest && (
        <p className="hint">
          ⭐ {t('stats.best')}: {t(`result.${personalBest.outcome}`)} · {fmtTime(personalBest.time)} · 💀{' '}
          {personalBest.kills}
        </p>
      )}
      {msg && <p className="share-msg">{msg}</p>}
      <div className="menu-col">
        <button className="btn primary" onClick={onAgain} data-testid="play-again" autoFocus>
          ↻ {t('result.again')} <kbd className="desktop-only">R</kbd>
        </button>
        <button className="btn" onClick={share}>
          📤 {t('result.share')}
        </button>
        <button className="btn" onClick={onLobby} data-testid="to-lobby">
          🏠 {t('result.lobby')}
        </button>
      </div>
    </div>
  );
}

function causeName(id: string, t: TFn): string {
  const keys = [`enemy.${id}.name`, `boss.${id}.name`];
  for (const k of keys) {
    const s = t(k);
    if (s !== k) return s;
  }
  return id;
}

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value" data-testid={testId}>
        {value}
      </div>
    </div>
  );
}
