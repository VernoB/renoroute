import { configuratorCatalog } from '@renoroute/shared';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text } from 'react-native';

export default function ConfiguratorIndex() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'fr';
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-3 px-4 pb-8 pt-6">
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('configurator.title')}
      </Text>
      {configuratorCatalog().map((room) => (
        <Pressable
          accessibilityRole="button"
          className="min-h-12 justify-center rounded-lg bg-surface px-4"
          key={room.id}
          onPress={() => router.push(`/(app)/configurator/${room.id}` as Href)}
          testID={`configurator-room-${room.id}`}
        >
          <Text className="font-inter text-body text-neutral-900">{room.label[locale]}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
