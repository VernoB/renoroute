import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';

export default function AuthCallbackRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    if (!supabase || !code) {
      setFailed(true);
      return;
    }
    let live = true;
    void supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (!live) {
        return;
      }
      if (error) {
        setFailed(true);
        return;
      }
      router.replace('/(onboarding)/profile');
    });
    return () => {
      live = false;
    };
  }, [router]);

  return (
    <View className="flex-1 items-center justify-center bg-background px-4">
      <Text className="font-inter text-body text-neutral-700">
        {failed ? t('auth.verifyError') : t('auth.verifying')}
      </Text>
    </View>
  );
}
