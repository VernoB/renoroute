import {
  configuratorCatalog,
  defaultSelections,
  optionById,
  type ConfiguratorCatalog,
} from '@renoroute/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

const EMPTY_SWATCH = '#F4EFE6';

export function RoomConfigurator({
  roomId,
  catalog = configuratorCatalog(),
  locale = 'fr',
  onSave,
  onViewIn3d,
}: {
  roomId: string;
  catalog?: ConfiguratorCatalog;
  locale?: 'fr' | 'en';
  onSave?: (selections: Record<string, string>) => Promise<'saved' | 'limit' | 'error'>;
  onViewIn3d?: () => void;
}) {
  const { t } = useTranslation();
  const room = catalog.find((entry) => entry.id === roomId) ?? catalog[0];
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    room ? defaultSelections(catalog, room.id) : {},
  );
  const [notice, setNotice] = useState<string | null>(null);
  if (!room) {
    return null;
  }
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 px-4 pb-8 pt-6">
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('configurator.title')}
      </Text>
      <View className="gap-2" testID="configurator-preview">
        {room.surfaces.map((surface) => {
          const chosen = optionById(catalog, room.id, selections[surface.id] ?? '');
          const hex = chosen?.option.hex ?? EMPTY_SWATCH;
          const name = chosen ? chosen.option.label[locale] : surface.label[locale];
          return (
            <View
              key={surface.id}
              className="min-h-12 flex-row items-center gap-3"
              style={{ backgroundColor: hex }}
            >
              <Text className="px-3 font-inter text-body text-neutral-900">
                {surface.label[locale]}: {name}
              </Text>
            </View>
          );
        })}
      </View>
      {room.surfaces.map((surface) => (
        <View key={surface.id} className="gap-2">
          <Text className="font-inter-semibold text-body text-neutral-900">
            {surface.label[locale]}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {surface.options.map((option) => (
              <Pressable
                accessibilityLabel={option.label[locale]}
                accessibilityRole="button"
                className="min-h-12 min-w-12 items-center justify-center rounded-lg border border-neutral-300 px-3"
                key={option.id}
                onPress={() =>
                  setSelections((current) => ({ ...current, [surface.id]: option.id }))
                }
                testID={`finish-${option.id}`}
              >
                <Text className="font-inter text-caption text-neutral-900">
                  {option.label[locale]}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
        onPress={() => {
          void onSave?.(selections).then((result) => {
            setNotice(
              result === 'limit'
                ? t('configurator.saveLimit')
                : result === 'saved'
                  ? t('configurator.saved')
                  : null,
            );
          });
        }}
        testID="configurator-save"
      >
        <Text className="font-inter-semibold text-button text-surface">
          {t('configurator.save')}
        </Text>
      </Pressable>
      {notice ? <Text className="font-inter text-body text-neutral-700">{notice}</Text> : null}
      {onViewIn3d ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-12 items-center justify-center rounded-lg border border-primary-700 px-4"
          onPress={onViewIn3d}
          testID="configurator-view-3d"
        >
          <Text className="font-inter-semibold text-button text-primary-700">
            {t('plan3d.entry')}
          </Text>
        </Pressable>
      ) : null}
      <Text className="font-inter text-caption text-neutral-700">
        {t('configurator.disclaimer')}
      </Text>
    </ScrollView>
  );
}
