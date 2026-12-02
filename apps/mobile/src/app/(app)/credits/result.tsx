import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

export default function CreditResultRoute() {
  const { t } = useTranslation();
  const { status } = useLocalSearchParams<{ status?: string }>();
  return (
    <View className="flex-1 bg-background px-4 pt-6" testID="credits-result">
      <Text className="font-inter text-body text-neutral-900">
        {status === 'success' ? t('credits.resultSuccess') : t('credits.resultCancel')}
      </Text>
    </View>
  );
}
