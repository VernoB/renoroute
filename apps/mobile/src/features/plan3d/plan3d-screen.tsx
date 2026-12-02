import { buildRoomModel, roomQuantities, type RoomPlanInput } from '@renoroute/shared';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { exportPlanPdf, exportPlanPng } from './export-plan';
import { planExportHtml } from './plan-export-html';
import { isPlan3dEnabled } from './flags';
import { ViewerCanvas } from './viewer-canvas';

function cmFromFeetInches(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * 2.54);
}

function DimensionField({
  axis,
  label,
  value,
  setValue,
  unit,
}: {
  axis: 'length' | 'width' | 'height';
  label: string;
  value: number;
  setValue: (value: number) => void;
  unit: 'cm' | 'ft';
}) {
  return (
    <View className="gap-1">
      <Text className="font-inter text-body text-neutral-900">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className="min-h-12 rounded-lg border border-neutral-300 px-3 font-inter text-body text-neutral-900"
        keyboardType="numeric"
        onChangeText={(raw) => {
          const parsed = Number(raw);
          if (!Number.isFinite(parsed)) {
            return;
          }
          if (unit === 'cm') {
            setValue(Math.round(parsed));
            return;
          }
          setValue(cmFromFeetInches(Math.floor(parsed), Math.round((parsed % 1) * 12)));
        }}
        testID={`plan3d-${axis}`}
        value={String(value)}
      />
    </View>
  );
}

export function Plan3dScreen({
  enabled = isPlan3dEnabled(),
  initial,
  materials,
  onSave,
}: {
  enabled?: boolean;
  initial?: Partial<Pick<RoomPlanInput, 'lengthCm' | 'widthCm' | 'heightCm'>>;
  materials?: Record<string, string>;
  onSave?: (plan: { dimensions: { lengthCm: number; widthCm: number; heightCm: number } }) => void;
}) {
  const { t } = useTranslation();
  const [lengthCm, setLengthCm] = useState(initial?.lengthCm ?? 400);
  const [widthCm, setWidthCm] = useState(initial?.widthCm ?? 300);
  const [heightCm, setHeightCm] = useState(initial?.heightCm ?? 240);
  const [unit, setUnit] = useState<'cm' | 'ft'>('cm');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const plan = useMemo<RoomPlanInput>(
    () => ({
      lengthCm,
      widthCm,
      heightCm,
      openings: [],
      materials: materials ?? {},
    }),
    [heightCm, lengthCm, materials, widthCm],
  );

  const quantities = useMemo(() => {
    const model = buildRoomModel(plan);
    const q = roomQuantities(model);
    return { floorM2: q.floorM2, wallM2: q.netWallM2, ceilingM2: q.ceilingM2 };
  }, [plan]);

  if (!enabled) {
    return null;
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-4 pb-8 pt-6"
      testID="plan3d-screen"
    >
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('plan3d.title')}
      </Text>
      <View className="flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          className={`min-h-11 flex-1 items-center justify-center rounded-lg ${unit === 'cm' ? 'bg-primary-700' : 'bg-surface'}`}
          onPress={() => setUnit('cm')}
          testID="plan3d-unit-cm"
        >
          <Text
            className={`font-inter-semibold ${unit === 'cm' ? 'text-white' : 'text-neutral-900'}`}
          >
            {t('plan3d.unitCm')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          className={`min-h-11 flex-1 items-center justify-center rounded-lg ${unit === 'ft' ? 'bg-primary-700' : 'bg-surface'}`}
          onPress={() => setUnit('ft')}
          testID="plan3d-unit-ft"
        >
          <Text
            className={`font-inter-semibold ${unit === 'ft' ? 'text-white' : 'text-neutral-900'}`}
          >
            {t('plan3d.unitFt')}
          </Text>
        </Pressable>
      </View>
      <DimensionField
        axis="length"
        label={t('plan3d.length')}
        setValue={setLengthCm}
        unit={unit}
        value={lengthCm}
      />
      <DimensionField
        axis="width"
        label={t('plan3d.width')}
        setValue={setWidthCm}
        unit={unit}
        value={widthCm}
      />
      <DimensionField
        axis="height"
        label={t('plan3d.height')}
        setValue={setHeightCm}
        unit={unit}
        value={heightCm}
      />
      <ViewerCanvas
        canvasRef={canvasRef}
        materials={materials}
        plan={plan}
        quantities={quantities}
      />
      <Pressable
        accessibilityRole="button"
        className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
        onPress={() => onSave?.({ dimensions: { lengthCm, widthCm, heightCm } })}
        testID="plan3d-save"
      >
        <Text className="font-inter-semibold text-button text-surface">{t('plan3d.save')}</Text>
      </Pressable>
      <View className="flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          className="min-h-12 flex-1 items-center justify-center rounded-lg bg-surface px-4"
          onPress={() => {
            void (async () => {
              const dataUrl = canvasRef.current?.toDataURL?.('image/png');
              if (!dataUrl) {
                setExportNotice(t('plan3d.exportUnavailable'));
                return;
              }
              const result = await exportPlanPng(dataUrl);
              setExportNotice(
                result === 'error' || result === 'unavailable'
                  ? t('plan3d.exportUnavailable')
                  : t('plan3d.exportDone'),
              );
            })();
          }}
          testID="plan3d-export-png"
        >
          <Text className="font-inter-semibold text-body text-neutral-900">
            {t('plan3d.exportPng')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          className="min-h-12 flex-1 items-center justify-center rounded-lg bg-surface px-4"
          onPress={() => {
            void (async () => {
              const html = planExportHtml({
                title: t('plan3d.title'),
                disclaimer: t('plan3d.estimateDisclaimer'),
                lengthCm,
                widthCm,
                heightCm,
                ...quantities,
              });
              const result = await exportPlanPdf(html);
              setExportNotice(
                result === 'error' || result === 'unavailable'
                  ? t('plan3d.exportUnavailable')
                  : t('plan3d.exportDone'),
              );
            })();
          }}
          testID="plan3d-export-pdf"
        >
          <Text className="font-inter-semibold text-body text-neutral-900">
            {t('plan3d.exportPdf')}
          </Text>
        </Pressable>
      </View>
      {exportNotice ? (
        <Text className="font-inter text-caption text-neutral-700">{exportNotice}</Text>
      ) : null}
    </ScrollView>
  );
}
