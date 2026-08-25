import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

/**
 * Small persistent badge showing this device's browser-level connectivity
 * (navigator.onLine). This is deliberately simple — it does NOT confirm the
 * Supabase cloud sync itself is healthy (that would need a real ping), only
 * whether the device has *any* network path at all. Paired with the app's
 * existing "local + cloud" save strategy, this gives the operator a quick,
 * always-visible signal instead of only finding out via a transient error
 * banner after something already failed to save.
 */
export default function ConnectionBadge({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return (
    <div
      title={online ? t('onlineSynced') : t('offline')}
      className={`flex items-center gap-1 rounded-full font-semibold transition-colors ${
        compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'
      } ${
        online
          ? 'bg-[hsl(var(--success))]/15 text-[hsl(var(--success))] border border-[hsl(var(--success))]/30'
          : 'bg-[hsl(var(--destructive))]/15 text-[hsl(var(--destructive))] border border-[hsl(var(--destructive))]/30 animate-pulse'
      }`}
    >
      {online ? <Wifi size={compact ? 11 : 13} /> : <WifiOff size={compact ? 11 : 13} />}
      {!compact && <span>{online ? t('onlineSynced') : t('offline')}</span>}
    </div>
  );
}
