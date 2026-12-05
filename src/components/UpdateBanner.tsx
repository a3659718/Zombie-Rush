import { useEffect, useState } from 'react';
import { useStore } from '../app/store';
import { applyUpdate, onUpdateAvailable } from '../pwa';

export function UpdateBanner() {
  const { t } = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => onUpdateAvailable(() => setShow(true)), []);
  if (!show) return null;
  return (
    <div className="notice update" role="status">
      {t('app.updateAvailable')}{' '}
      <button className="btn small primary" onClick={applyUpdate}>
        {t('app.reload')}
      </button>
    </div>
  );
}
