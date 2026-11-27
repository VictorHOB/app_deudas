import { useState, type ComponentProps } from 'react';
import { Platform, Pressable } from 'react-native';

import type { ReviewColors } from '@/constants/palettes';
import { Border, Interaction } from '@/constants/visual-tokens';

type Props = ComponentProps<typeof Pressable> & {
  colors: ReviewColors;
  /** Fondo al pasar el cursor o pulsar. Sin él, el control conserva su color y solo cambia la opacidad. */
  hoverBackground?: string;
};

/**
 * Estados compartidos. Regla: hover/pulsado nunca usan el color de «seleccionado» ni de «primario»;
 * el foco de teclado es siempre un anillo de acento, nunca un relleno.
 */
export function InteractivePressable({ colors, style, disabled, accessibilityState, hoverBackground,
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
      android_ripple={disabled ? undefined : android_ripple ?? { color: colors.hover }}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        !disabled && (hovered || state.pressed) && hoverBackground && { backgroundColor: hoverBackground },
        !disabled && hovered && !hoverBackground && { opacity: 0.88 },
        !disabled && focused && Platform.OS === 'web' && {
          outlineStyle: 'solid', outlineWidth: Border.selected, outlineOffset: Border.selected, outlineColor: colors.accent,
        },
        state.pressed && !disabled && { opacity: Interaction.pressedOpacity },
        disabled && { opacity: Interaction.disabledOpacity },
      ]} />
  );
}
