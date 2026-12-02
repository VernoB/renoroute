import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

export function FloorPlan2d({
  lengthCm,
  widthCm,
  heightCm,
  quantities,
}: {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  quantities: { floorM2: number; wallM2: number; ceilingM2: number };
}) {
  const { t } = useTranslation();
  const scale = Math.min(280 / lengthCm, 180 / widthCm);
  return (
    <View className="gap-3" testID="plan3d-floor-2d">
      <View
        accessibilityLabel={t('plan3d.floorPlanA11y', {
          length: lengthCm,
          width: widthCm,
          height: heightCm,
        })}
        className="items-center justify-center rounded-lg bg-surface p-4"
      >
        <View
          className="border-2 border-neutral-700 bg-primary-50"
          style={{ width: lengthCm * scale, height: widthCm * scale }}
        />
      </View>
      <Text className="font-inter text-body text-neutral-900">
        {t('plan3d.quantities', {
          floor: quantities.floorM2.toFixed(1),
          wall: quantities.wallM2.toFixed(1),
          ceiling: quantities.ceilingM2.toFixed(1),
        })}
      </Text>
      <Text className="font-inter text-caption text-neutral-700">
        {t('plan3d.estimateDisclaimer')}
      </Text>
    </View>
  );
}
