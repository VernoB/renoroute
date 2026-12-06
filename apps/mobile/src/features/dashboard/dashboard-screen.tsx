import { nextActionKey, type DashboardState } from '@renoroute/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

import {
  dashboardColumnsClassName,
  dashboardColumnStyle,
  mainContentClassName,
  mainContentStyle,
} from '@/lib/layout/screen-layout';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';

const STATE_STATUS_KEY = {
  no_home: 'dashboard.stateNoHome',
  intake_partial: 'dashboard.stateIntakePartial',
  plan_preview: 'dashboard.statePlanPreview',
  plan_complete: 'dashboard.statePlanComplete',
} as const satisfies Record<DashboardState, string>;

export function DashboardScreen({
  state,
  homeLabel,
  percent,
  offline,
  onNext,
  onOpenRebates,
  onOpenAccount,
  onOpenStudio,
  onOpenConfigurator,
  nextKey,
}: {
  state: DashboardState;
  homeLabel: string;
  percent: number;
  offline: boolean;
  onNext: () => void;
  onOpenRebates?: () => void;
  onOpenAccount?: () => void;
  onOpenStudio?: () => void;
  onOpenConfigurator?: () => void;
  nextKey?: ReturnType<typeof nextActionKey>;
}) {
  const { useDesktopLayout, useWideLayout } = useBreakpoint();
  const primary = (
    <View className="gap-4" style={dashboardColumnStyle(useWideLayout)}>
      <HomeCard homeLabel={homeLabel} percent={percent} />
      <NextActionCard nextKey={nextKey} offline={offline} onNext={onNext} state={state} />
    </View>
  );
  const secondary = (
    <View className="gap-4" style={dashboardColumnStyle(useWideLayout)}>
      <PlanCard state={state} />
      {onOpenStudio ? (
        <LinkCard labelKey="studio.entry" onOpen={onOpenStudio} testID="open-studio" />
      ) : null}
      {onOpenConfigurator ? (
        <LinkCard
          labelKey="configurator.entry"
          onOpen={onOpenConfigurator}
          testID="open-configurator"
        />
      ) : null}
      <RebatesCard onOpen={onOpenRebates} />
      <AccountCard onOpen={onOpenAccount} />
    </View>
  );

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName={mainContentClassName(useDesktopLayout)}
      contentContainerStyle={mainContentStyle(useDesktopLayout)}
      testID="dashboard-screen"
    >
      <View className={dashboardColumnsClassName(useWideLayout)}>
        {primary}
        {secondary}
      </View>
    </ScrollView>
  );
}

function HomeCard({ homeLabel, percent }: { homeLabel: string; percent: number }) {
  const { t } = useTranslation();
  return (
    <View className="rr-card gap-2 rounded-lg bg-surface p-4 shadow-1">
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('dashboard.homeCard')}
      </Text>
      {homeLabel ? (
        <Text className="font-inter text-body text-neutral-900">{homeLabel}</Text>
      ) : null}
      <Text className="font-inter text-body text-neutral-700">
        {t('dashboard.percentComplete', { percent })}
      </Text>
    </View>
  );
}

function NextActionCard({
  state,
  offline,
  onNext,
  nextKey,
}: {
  state: DashboardState;
  offline: boolean;
  onNext: () => void;
  nextKey?: ReturnType<typeof nextActionKey>;
}) {
  const { t } = useTranslation();
  const nextLabel = t(nextKey ?? nextActionKey(state));
  return (
    <View className="rr-card gap-3 rounded-lg bg-surface p-4 shadow-1">
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('dashboard.nextAction')}
      </Text>
      <Pressable
        accessibilityLabel={nextLabel}
        accessibilityRole="button"
        accessibilityState={{ disabled: offline }}
        className="rr-btn-primary min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
        disabled={offline}
        onPress={onNext}
      >
        <Text className="font-inter-semibold text-button text-surface">{nextLabel}</Text>
      </Pressable>
    </View>
  );
}

function PlanCard({ state }: { state: DashboardState }) {
  const { t } = useTranslation();
  return (
    <View className="rr-card gap-2 rounded-lg bg-surface p-4 shadow-1">
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('dashboard.planCard')}
      </Text>
      <Text className="font-inter text-body text-neutral-700">{t(STATE_STATUS_KEY[state])}</Text>
    </View>
  );
}

function LinkCard({
  labelKey,
  onOpen,
  testID,
}: {
  labelKey: 'studio.entry' | 'configurator.entry';
  onOpen: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityLabel={t(labelKey)}
      accessibilityRole="button"
      className="rr-card min-h-12 justify-center rounded-lg bg-surface p-4 shadow-1"
      onPress={onOpen}
      testID={testID}
    >
      <Text className="font-inter-semibold text-body text-neutral-900">{t(labelKey)}</Text>
    </Pressable>
  );
}

function RebatesCard({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole={onOpen ? 'button' : undefined}
      className="rr-card min-h-[44px] gap-2 rounded-lg bg-surface p-4 shadow-1"
      disabled={!onOpen}
      onPress={onOpen}
    >
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('dashboard.rebatesCard')}
      </Text>
    </Pressable>
  );
}

function AccountCard({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole={onOpen ? 'button' : undefined}
      className="rr-card min-h-[44px] gap-2 rounded-lg bg-surface p-4 shadow-1"
      disabled={!onOpen}
      onPress={onOpen}
    >
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('dashboard.accountCard')}
      </Text>
    </Pressable>
  );
}
