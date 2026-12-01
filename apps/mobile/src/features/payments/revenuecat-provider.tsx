import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { supabase } from '@/lib/supabase';

import {
  configureRevenueCat,
  syncRevenueCatUser,
  updateRevenueCatLocale,
} from './revenuecat-client';

/** Configures RevenueCat once, with the current Supabase user when a session exists. */
export function RevenueCatProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();

  useEffect(() => {
    let live = true;
    let unsubscribe: () => void = () => undefined;
    void (async () => {
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      if (!live) {
        return;
      }
      await configureRevenueCat({
        locale: i18n.language,
        appUserId: session?.user.id ?? null,
      });
      if (!live || !supabase) {
        return;
      }
      const { data } = supabase.auth.onAuthStateChange((event, next) => {
        if (event === 'INITIAL_SESSION') {
          return;
        }
        void syncRevenueCatUser(next?.user.id ?? null);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    })();
    const onLanguage = (language: string) => {
      void updateRevenueCatLocale(language);
    };
    i18n.on('languageChanged', onLanguage);
    return () => {
      live = false;
      unsubscribe();
      i18n.off('languageChanged', onLanguage);
    };
  }, [i18n]);

  return children;
}
