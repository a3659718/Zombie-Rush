import { useStore } from '../app/store';
import { CHARACTERS } from '../config/characters.config';
import { WEAPON_BY_ID } from '../config/weapons.config';
import { buyCharacter, isCharacterUnlocked } from '../progression/progression';
import type { TFn } from '../i18n';
import type { UnlockCondition } from '../types/game';

export function unlockText(u: UnlockCondition, t: TFn): string {
  switch (u.type) {
    case 'coins':
      return t('unlock.coins', { n: u.value ?? 0 });
    case 'achievement':
      return t('unlock.achievement', { name: t(`achievement.${u.achievement}.name`) });
    case 'accountLevel':
      return t('unlock.accountLevel', { n: u.value ?? 1 });
    default:
      return t('unlock.default');
  }
}

export function Header({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useStore();
  return (
    <div className="screen-header">
      <button className="btn small" onClick={onBack} data-testid="back">
        ← {t('menu.back')}
      </button>
      <h2>{title}</h2>
    </div>
  );
}

export function CharacterSelect({ onBack }: { onBack: () => void }) {
  const { save, update, t } = useStore();
  return (
    <div className="screen" data-testid="character-select">
      <Header title={t('menu.characters')} onBack={onBack} />
      <p className="hint">🪙 {save.coins}</p>
      <div className="char-grid">
        {CHARACTERS.map((c) => {
          const unlocked = isCharacterUnlocked(save, c);
          const selected = save.selectedCharacter === c.id;
          const canBuy = c.unlock.type === 'coins' && !unlocked && save.coins >= (c.unlock.value ?? 0);
          const w = WEAPON_BY_ID[c.startingWeapon];
          return (
            <div
              key={c.id}
              className={`char-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}
              data-testid={`char-${c.id}`}
            >
              <div className="char-avatar" style={{ background: c.color, borderColor: c.accent }}>
                <span className="eyes">• •</span>
              </div>
              <h3>{t(`character.${c.id}.name`)}</h3>
              <p className="desc">{t(`character.${c.id}.desc`)}</p>
              <div className="char-stats">
                <span>❤️ {c.baseHp}</span>
                <span>👟 {c.moveSpeed}</span>
                <span>
                  {w.icon} {t(`weapon.${w.id}.name`)}
                  {c.startingWeaponLevel ? ` Lv${c.startingWeaponLevel}` : ''}
                </span>
                <span>⭐ {t(`skill.${c.skill.kind}`)}</span>
              </div>
              {unlocked ? (
                <button
                  className={`btn ${selected ? 'active' : 'primary'}`}
                  onClick={() => update((d) => void (d.selectedCharacter = c.id))}
                  data-testid={`select-${c.id}`}
                >
                  {selected ? `✔ ${t('menu.selected')}` : t('menu.start')}
                </button>
              ) : (
                <>
                  <p className="lock-text">🔒 {unlockText(c.unlock, t)}</p>
                  {c.unlock.type === 'coins' && (
                    <button
                      className="btn"
                      disabled={!canBuy}
                      onClick={() => update((d) => void buyCharacter(d, c.id), true)}
                    >
                      🪙 {t('menu.buy')} ({c.unlock.value})
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
