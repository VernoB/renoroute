import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { isPlan3dEnabled } from '@/features/plan3d/flags';
import { Plan3dScreen } from '@/features/plan3d/plan3d-screen';
import { supabase } from '@/lib/supabase';

export default function Plan3dRoute() {
  const { t } = useTranslation();
  const { designId, room } = useLocalSearchParams<{ designId?: string; room?: string }>();

  if (!isPlan3dEnabled()) {
    return (
      <View className="flex-1 bg-background px-4 pt-6" testID="plan3d-disabled">
        <Text className="font-inter text-body text-neutral-700">{t('plan3d.disabled')}</Text>
      </View>
    );
  }

  return (
    <Plan3dScreen
      onSave={async (plan) => {
        if (!supabase) {
          return;
        }
        const user = await supabase.auth.getUser();
        const ownerId = user.data.user?.id;
        if (!ownerId) {
          return;
        }
        await supabase.from('room_plans').insert({
          owner_id: ownerId,
          design_id: designId && designId.length > 0 ? designId : null,
          name: room ?? null,
          dimensions: plan.dimensions,
          openings: [],
          materials: {},
        });
      }}
    />
  );
}
