import AsyncStorage from '@react-native-async-storage/async-storage';
import { type AppLocale } from '@renoroute/shared';
import { BRAND } from '@renoroute/shared/config/brand';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { loadAccountSettings } from '@/features/account/account-client';
import { loadPlanView } from '@/features/plan/load-plan';
import { PlanItemScreen } from '@/features/plan/plan-item-screen';
import { isPreviewLocked, type PlanMeasureCard } from '@/features/plan/plan-view';
import { isStudioEnabled } from '@/features/studio/flags';
import { DictationButton } from '@/features/voice/dictation-button';
import { loadFirstBeforePhotoDataUrl } from '@/features/visualize/load-before-photo';
import { currentUserId, loadFirstHome } from '@/lib/homes';

export default function PlanItemRoute() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const locale: AppLocale = i18n.language === 'en' ? 'en' : 'fr';
  const { planId, itemId } = useLocalSearchParams<{ planId: string; itemId: string }>();
  const [item, setItem] = useState<PlanMeasureCard | null | undefined>(undefined);
  const [beforeUri, setBeforeUri] = useState<string | null>(null);
  const [afterUri] = useState<string | null>(null);
  const [visualizationPending] = useState(false);
  const [notes, setNotes] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState<'auto' | 'fr' | 'en'>('auto');
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  useEffect(() => {
    if (!planId || !itemId) {
      setItem(null);
      return;
    }
    void loadPlanView(planId, locale).then((plan) => {
      const found = plan?.items.find((row) => row.id === itemId) ?? null;
      if (!found || !plan || isPreviewLocked(found.priority, plan.unlocked)) {
        setItem(null);
        return;
      }
      setItem(found);
    });
  }, [planId, itemId, locale]);

  useEffect(() => {
    if (!itemId) {
      return;
    }
    const key = `${BRAND.slug}.plan_item_notes.${itemId}`;
    void AsyncStorage.getItem(key).then((saved) => {
      if (saved) {
        setNotes(saved);
      }
    });
    void loadAccountSettings().then((settings) => {
      setVoiceLanguage(settings.voiceLanguage);
      setVoiceEnabled(process.env.EXPO_PUBLIC_VOICE_ENABLED === '1' && settings.aiConsented);
    });
  }, [itemId]);

  useEffect(() => {
    if (!item) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const userId = await currentUserId();
      if (!userId) {
        return;
      }
      const home = await loadFirstHome(userId);
      if (!home) {
        return;
      }
      const dataUrl = await loadFirstBeforePhotoDataUrl(home.row.id);
      if (!dataUrl || cancelled) {
        return;
      }
      setBeforeUri(dataUrl);
    })();
    return () => {
      cancelled = true;
    };
  }, [item]);

  if (item === undefined) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator accessibilityLabel={t('plan.loading')} />
      </View>
    );
  }
  if (item === null) {
    return (
      <View className="flex-1 bg-background px-4 pt-6">
        <Text className="font-inter text-body text-neutral-700">{t('plan.itemUnavailable')}</Text>
      </View>
    );
  }
  return (
    <PlanItemScreen
      afterUri={afterUri}
      beforeUri={beforeUri}
      dictationSlot={
        voiceEnabled ? (
          <DictationButton
            appLocale={locale}
            currentText={notes}
            onTranscript={(text) => {
              setNotes(text);
              if (itemId) {
                void AsyncStorage.setItem(`${BRAND.slug}.plan_item_notes.${itemId}`, text);
              }
            }}
            voiceLanguage={voiceLanguage}
          />
        ) : null
      }
      item={item}
      notes={notes}
      onAddPhotos={() => {
        router.push('/(app)/photos');
      }}
      onNotesChange={(value) => {
        setNotes(value);
        if (itemId) {
          void AsyncStorage.setItem(`${BRAND.slug}.plan_item_notes.${itemId}`, value);
        }
      }}
      onOpenStudio={isStudioEnabled() ? () => router.push('/(app)/studio' as Href) : undefined}
      visualizationPending={visualizationPending}
    />
  );
}
