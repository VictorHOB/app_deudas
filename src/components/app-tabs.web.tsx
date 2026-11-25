import {
  TabList,
  TabListProps,
  Tabs,
  TabSlot,
  TabTrigger,
  TabTriggerSlotProps,
} from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import type { ComponentProps } from 'react';

import { ThemeSwitch } from './theme-switch';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { InteractivePressable } from './interactive-pressable';
import { useAppTheme } from '@/contexts/app-theme';
import { semanticPalette } from '@/constants/palettes';
import { ControlSize, Radius, Space } from '@/constants/visual-tokens';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton>Inicio</TabButton>
          </TabTrigger>
          <TabTrigger name="personas" href="/personas" asChild>
            <TabButton>Personas</TabButton>
          </TabTrigger>
          <TabTrigger name="movimientos" href="/movimientos" asChild>
            <TabButton>Movimientos</TabButton>
          </TabTrigger>
          <TabTrigger name="navegacion" href="/navegacion" style={{ display: 'none' }} />
          {__DEV__ && <TabTrigger name="revision_movimientos" href="/revision_movimientos" style={{ display: 'none' }} />}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, style, ...props }: TabButtonProps) {
  const { scheme } = useAppTheme();
  const colors = semanticPalette[scheme];
  return (
    <InteractivePressable {...props} colors={colors} style={(state) => [
      styles.tabButtonView,
      { backgroundColor: isFocused ? colors.backgroundSelected : colors.backgroundElement },
      typeof style === 'function' ? style(state) : style,
    ]}>
        <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
          {children}
        </ThemedText>
    </InteractivePressable>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & {
  ref?: ComponentProps<typeof Pressable>['ref'];
};

export function CustomTabList(props: TabListProps) {
  const compact = useWindowDimensions().width < 600;
  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        <View style={[styles.brandText, compact && styles.mobileBrand]}><ThemeSwitch /></View>

        {props.children}

      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    width: '100%',
    minWidth: 0,
    flexShrink: 1,
    flexWrap: 'wrap',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.capsule,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    gap: Spacing.one,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
  },
  mobileBrand: {
    width: '100%',
    marginRight: 0,
    alignItems: 'flex-end',
  },
  tabButtonView: {
    minHeight: ControlSize.touch,
    justifyContent: 'center',
    paddingVertical: Space.xxs,
    paddingHorizontal: Space.xs,
    borderRadius: Radius.surface,
  },
});
