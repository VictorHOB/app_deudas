import { useState, type ComponentProps } from 'react';
import { Platform, Pressable } from 'react-native';

import type { ReviewColors } from '@/constants/palettes';
import { Border, Interaction } from '@/constants/visual-tokens';

type Props = ComponentProps<typeof Pressable> & {
  colors: ReviewColors;
};

/** Feedback compartido; conserva los eventos, estilos y ref del control que lo usa. */
export function InteractivePressable({ colors, style, disabled, accessibilityState,
  onHoverIn, onHoverOut, onFocus, onBlur, android_ripple, ...props }: Props) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable {...props} disabled={disabled}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      onHoverIn={(event) => { setHovered(true); onHoverIn?.(event); }}
      onHoverOut={(event) => { setHovered(false); onHoverOut?.(event); }}
      onFocus={(event) => { setFocused(Platform.OS === 'web'); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      android_ripple={disabled ? undefined : android_ripple ?? { color: colors.backgroundSelected }}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        !disabled && (hovered || focused || state.pressed) && { backgroundColor: colors.backgroundSelected },
        !disabled && focused && Platform.OS === 'web' && {
          outlineStyle: 'solid', outlineWidth: Border.selected, outlineOffset: Border.selected, outlineColor: colors.accent,
        },
        state.pressed && !disabled && { opacity: Interaction.pressedOpacity },
        disabled && { opacity: Interaction.disabledOpacity },
      ]} />
  );
}
