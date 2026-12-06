import { BRAND } from '@renoroute/shared/config/brand';
import { WEB_SIDEBAR_WIDTH } from '@renoroute/shared/layout/breakpoints';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { isConfiguratorEnabled, isStudioEnabled } from '@/features/studio/flags';
import { currentUserId, loadFirstHome } from '@/lib/homes';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

type NavItem = {
  key: string;
  labelKey: string;
  href: Href;
  testID: string;
  resolveHref?: () => Promise<Href>;
};

const BASE_ITEMS: NavItem[] = [
  {
    key: 'home',
    labelKey: 'nav.home',
    href: '/(app)/home',
    testID: 'nav-home',
  },
  {
    key: 'plan',
    labelKey: 'nav.plan',
    href: '/(app)/home',
    testID: 'nav-plan',
    resolveHref: resolvePlanHref,
  },
  {
    key: 'photos',
    labelKey: 'nav.photos',
    href: '/(app)/photos',
    testID: 'nav-photos',
  },
  {
    key: 'rebates',
    labelKey: 'nav.rebates',
    href: '/(app)/rebates',
    testID: 'nav-rebates',
  },
];

const ACCOUNT_ITEM: NavItem = {
  key: 'account',
  labelKey: 'nav.account',
  href: '/(app)/account',
  testID: 'nav-account',
};

export function AppSidebar() {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const items = buildNavItems();

  return (
    <View
      accessibilityRole="navigation"
      className="border-r border-neutral-200 bg-surface px-3 py-6"
      style={{ width: WEB_SIDEBAR_WIDTH, backgroundColor: colors.surface }}
      testID="app-sidebar"
    >
      <Text
        accessibilityRole="header"
        className="mb-6 px-2 font-display text-h2 text-primary-900"
        testID="app-sidebar-brand"
      >
        {BRAND.name}
      </Text>
      <View className="gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item.key);
          return (
            <Pressable
              key={item.key}
              accessibilityLabel={t(item.labelKey)}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              className={`rr-nav-item min-h-11 justify-center rounded-lg px-3 ${
                active ? 'bg-primary-50' : 'bg-transparent'
              }`}
              onPress={() => {
                void (async () => {
                  const href = item.resolveHref ? await item.resolveHref() : item.href;
                  router.push(href);
                })();
              }}
              testID={item.testID}
            >
              <Text
                className={`font-inter-semibold text-body ${
                  active ? 'text-primary-700' : 'text-neutral-900'
                }`}
              >
                {t(item.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function buildNavItems(): NavItem[] {
  const items = [...BASE_ITEMS];
  if (isStudioEnabled()) {
    items.push({
      key: 'studio',
      labelKey: 'nav.studio',
      href: '/(app)/studio' as Href,
      testID: 'nav-studio',
    });
  }
  if (isConfiguratorEnabled()) {
    items.push({
      key: 'configurator',
      labelKey: 'nav.configurator',
      href: '/(app)/configurator' as Href,
      testID: 'nav-configurator',
    });
  }
  items.push(ACCOUNT_ITEM);
  return items;
}

function isActive(pathname: string, key: string): boolean {
  const path = pathname.toLowerCase();
  if (key === 'home') {
    return path === '/' || path.endsWith('/home') || path.includes('/home/');
  }
  return path.includes(`/${key}`);
}

async function resolvePlanHref(): Promise<Href> {
  if (!supabase) {
    return '/(app)/home';
  }
  const userId = await currentUserId();
  if (!userId) {
    return '/(app)/home';
  }
  const home = await loadFirstHome(userId);
  if (!home) {
    return '/(app)/home';
  }
  const { data } = await supabase
    .from('plans')
    .select('id')
    .eq('home_id', home.row.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data && typeof data.id === 'string') {
    return { pathname: '/(app)/plan/[planId]', params: { planId: data.id } };
  }
  return '/(app)/review';
}
