import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RoomConfigurator } from '@/features/configurator/room-configurator';
import { isPlan3dEnabled } from '@/features/plan3d/flags';
import { supabase } from '@/lib/supabase';

export default function ConfiguratorRoomRoute() {
  const { room } = useLocalSearchParams<{ room: string }>();
  const { i18n } = useTranslation();
  const router = useRouter();
  return (
    <RoomConfigurator
      locale={i18n.language === 'en' ? 'en' : 'fr'}
      onSave={async (selections) => {
        if (!supabase) {
          return 'saved';
        }
        const user = await supabase.auth.getUser();
        const ownerId = user.data.user?.id;
        if (!ownerId || !room) {
          return 'error';
        }
        const { error } = await supabase.from('room_designs').insert({
          owner_id: ownerId,
          room,
          selections,
        });
        if (error?.message.includes('room_design_limit')) {
          return 'limit';
        }
        return error ? 'error' : 'saved';
      }}
      onViewIn3d={
        isPlan3dEnabled()
          ? () => router.push(`/(app)/plan3d?room=${encodeURIComponent(room ?? 'kitchen')}` as Href)
          : undefined
      }
      roomId={room ?? 'kitchen'}
    />
  );
}
