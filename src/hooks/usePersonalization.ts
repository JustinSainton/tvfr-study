/**
 * React hook that subscribes to the current PersonalizationProvider.
 * Re-renders when bootPersonalization() installs a new provider.
 */
import { useEffect, useState } from 'react';
import {
  getPersonalizationProvider,
  subscribePersonalization,
  type PersonalizationProvider,
} from '@/lib/flashcards';

export function usePersonalization(): PersonalizationProvider {
  const [provider, setProvider] = useState(getPersonalizationProvider());

  useEffect(() => {
    return subscribePersonalization((p) => setProvider(p));
  }, []);

  return provider;
}
