import { useEffect, useState } from 'react';
import { toLocalDateStr } from '../lib/utils';

/**
 * Bugünün tarihi (YYYY-MM-DD). Uygulama telefonda gece boyunca açık kalırsa
 * ertesi gün geri dönüldüğünde kendiliğinden yenilenir.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDateStr());
  useEffect(() => {
    const check = () => setToday(toLocalDateStr());
    const interval = window.setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}
