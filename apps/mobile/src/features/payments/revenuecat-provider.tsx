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
    let sawInitialSession = false;
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((event, next) => {
        if (!live) {
          return;
        }
        const userId = next?.user.id ?? null;
        if (event === 'INITIAL_SESSION') {
          sawInitialSession = true;
          void configureRevenueCat({
            locale: i18n.language,
            appUserId: userId,
          }).then(() => {
            if (live) {
              return syncRevenueCatUser(userId);
            }
            return undefined;
          });
          return;
        }
        void syncRevenueCatUser(userId);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }
    void (async () => {
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      if (!live || sawInitialSession) {
        return;
      }
      const userId = session?.user.id ?? null;
      await configureRevenueCat({
        locale: i18n.language,
        appUserId: userId,
      });
      await syncRevenueCatUser(userId);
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
