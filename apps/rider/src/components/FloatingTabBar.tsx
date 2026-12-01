import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, radius, spacing } from '@aurago/shared';
import { Icon, tap, type IconName } from '@/components/ui';

const ICONS: Record<string, IconName> = { index: 'home', history: 'clock', profile: 'user' };

/** Floating white pill, 60 tall, 16px inset, icon-only with accessibility labels (design rule 5). */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, layout.bottomNav.inset) }]}>
      <View style={styles.pill}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = descriptors[route.key]?.options.title ?? route.name;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }}
              onPress={() => {
                tap();
                const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !ev.defaultPrevented) navigateToTab(route.key);
              }}
              style={[styles.tab, focused && styles.active]}>
              <Icon name={ICONS[route.name] ?? 'circle'} tint={focused ? color.text.brand : color.text.secondary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: layout.bottomNav.inset, right: layout.bottomNav.inset },
  pill: {
    height: layout.bottomNav.height, borderRadius: radius.full, backgroundColor: color.surface.white,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: spacing.xs, ...elevation.raised,
  },
  // Wider than the customer app's tabs: three tabs, used with gloves-off thumbs on a bike.
  tab: { flex: 1, height: layout.minTouchTarget + spacing['2xs'], marginHorizontal: spacing['2xs'], borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: color.brand.purple100 },
});
