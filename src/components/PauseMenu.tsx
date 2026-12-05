import { useState } from 'react';
import type { HudSnapshot } from '../game/GameEngine';
import type { TFn } from '../i18n';

interface Props {
  hud: HudSnapshot;
  t: TFn;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseMenu({ hud, t, onResume, onRestart, onQuit }: Props) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="modal pause no-joy" role="dialog" aria-modal="true" data-testid="pause-menu">
      <h2>{t('pause.title')}</h2>
      <div className="pause-build">
        <h3>{t('pause.build')}</h3>
        <div className="build-row">
          {hud.weapons.map((w) => (
            <span key={w.id} className="chip">
              {w.icon} {t(`weapon.${w.id}.name`)} {w.evolved ? '★' : `Lv${w.level}`}
            </span>
          ))}
        </div>
        <div className="build-row">
          {hud.passives.map((p) => (
            <span key={p.id} className="chip">
              {p.icon} {t(`passive.${p.id}.name`)} Lv{p.level}
            </span>
          ))}
        </div>
        {hud.weapons.some((w) => w.evoResult) && (
          <>
            <h3>{t('pause.evoTitle')}</h3>
            <ul className="evo-progress">
              {hud.weapons
                .filter((w) => w.evoResult)
                .map((w) => (
                  <li key={w.id}>
                    {w.icon} {t(`weapon.${w.id}.name`)}{' '}
                    <span className={w.weaponReady ? 'ok' : 'no'}>{w.weaponReady ? '✔' : '✘'} Lv MAX</span> +{' '}
                    <span className={w.passiveReady ? 'ok' : 'no'}>
                      {w.passiveReady ? '✔' : '✘'} {t(`passive.${w.evoPassive}.name`)}
                    </span>{' '}
                    → <b>{t(`weapon.${w.evoResult}.name`)}</b>
                  </li>
                ))}
            </ul>
          </>
        )}
      </div>
      <div className="menu-col">
        <button className="btn primary" onClick={onResume} data-testid="resume-btn" autoFocus>
          ▶ {t('pause.resume')}
        </button>
        <button className="btn" onClick={onRestart}>
          ↻ {t('pause.restart')}
        </button>
        <button
          className="btn danger"
          onClick={() => (confirm ? onQuit() : setConfirm(true))}
          data-testid="quit-btn"
        >
          ⏏ {confirm ? t('pause.confirmQuit') : t('pause.quit')}
        </button>
      </div>
    </div>
  );
}
