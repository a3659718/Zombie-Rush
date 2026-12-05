import { useStore } from '../app/store';
import { MODES } from '../config/game.config';
import { MAPS } from '../config/maps.config';
import { WEAPON_BY_ID } from '../config/weapons.config';
import { dailyConfig, dailyKey, isMapUnlocked, isModeUnlocked } from '../progression/progression';
import type { DifficultyId } from '../types/game';
import { Header, unlockText } from './CharacterSelect';
import { fmtTime } from '../utils/format';

export function MatchSetup({ onBack, onPlay }: { onBack: () => void; onPlay: () => void }) {
  const { save, update, t } = useStore();
  const daily = dailyConfig();
  const todayBest = save.daily[dailyKey()];
  return (
    <div className="screen" data-testid="match-setup">
      <Header title={t('menu.modes')} onBack={onBack} />
      <h3>{t('menu.mode')}</h3>
      <div className="option-grid">
        {MODES.map((m) => {
          const ok = isModeUnlocked(save, m.id);
          return (
            <button
              key={m.id}
              disabled={!ok}
              className={`option ${save.selectedMode === m.id ? 'selected' : ''}`}
              onClick={() => update((d) => void (d.selectedMode = m.id))}
              data-testid={`mode-${m.id}`}
            >
              <b>{t(`mode.${m.id}.name`)}</b>
              <small>
                {ok
                  ? t(`mode.${m.id}.desc`)
                  : `🔒 ${t('unlock.achievement', { name: t(`achievement.${m.unlock.achievement}.name`) })}`}
              </small>
            </button>
          );
        })}
      </div>
      {save.selectedMode === 'daily' ? (
        <div className="daily-box">
          <h3>
            📅 {t('menu.daily')} · {dailyKey()}
          </h3>
          <p>{t('menu.dailyDesc')}</p>
          <p>
            {t('menu.character')}: <b>{t(`character.${daily.character}.name`)}</b> · {t('menu.map')}:{' '}
            <b>{t(`map.${daily.map}.name`)}</b>
          </p>
          <p>
            {t('menu.bannedWeapons')}:{' '}
            {daily.bannedWeapons?.map((w) => `${WEAPON_BY_ID[w].icon} ${t(`weapon.${w}.name`)}`).join(', ')}
          </p>
          {todayBest && (
            <p>
              ⭐ {t('menu.dailyBest')}: {t(`result.${todayBest.outcome}`)} · {fmtTime(todayBest.time)} · 💀{' '}
              {todayBest.kills}
            </p>
          )}
        </div>
      ) : (
        <>
          <h3>{t('menu.map')}</h3>
          <div className="option-grid maps">
            {MAPS.map((m) => {
              const ok = isMapUnlocked(save, m);
              return (
                <button
                  key={m.id}
                  disabled={!ok}
                  className={`option map-opt ${save.selectedMap === m.id ? 'selected' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${m.ground}, ${m.obstacleColor})` }}
                  onClick={() => update((d) => void (d.selectedMap = m.id))}
                  data-testid={`map-${m.id}`}
                >
                  <b>{t(`map.${m.id}.name`)}</b>
                  <small>{ok ? t(`map.${m.id}.desc`) : `🔒 ${unlockText(m.unlock, t)}`}</small>
                  <small>
                    Boss: {t(`boss.${m.boss}.name`)} · ×{m.rewardMult}
                  </small>
                </button>
              );
            })}
          </div>
          {save.selectedMode !== 'hardcore' && (
            <>
              <h3>{t('menu.difficulty')}</h3>
              <div className="seg">
                {(['easy', 'normal', 'hard'] as DifficultyId[]).map((d) => (
                  <button
                    key={d}
                    className={`btn small ${save.selectedDifficulty === d ? 'active' : ''}`}
                    onClick={() => update((s) => void (s.selectedDifficulty = d))}
                    data-testid={`diff-${d}`}
                  >
                    {t(`difficulty.${d}`)}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      <button className="btn primary big" onClick={onPlay} data-testid="setup-play">
        ▶ {t('menu.play')}
      </button>
    </div>
  );
}
