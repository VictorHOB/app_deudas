import { Host, Switch } from '@expo/ui';
import { Children, createContext, use, useEffect, useId, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch as NativeSwitch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { semanticPalette } from '@/constants/palettes';
import { FloatingBottom } from '@/constants/theme';
import { Border, ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { setStringAsync } from 'expo-clipboard';
import { useFinanceSession } from '@/contexts/finance-session';
import { maskMoney, moneyCopyText } from '@/domain/format';
import { Icon, type IconName } from './icon';
import { InteractivePressable } from './interactive-pressable';
export { FinanceSelect as Select } from './finance-select';

export function useFinanceColors() { return semanticPalette[useColorScheme()]; }
type Tone = 'text' | 'textSecondary' | 'accent' | 'income' | 'expense' | 'danger';

const copyableVariants: (keyof typeof Typography)[] = ['amount', 'amountCompact', 'result'];

/**
 * Texto de la app. No es seleccionable (Q2, revisión móvil 07/12): en Android la pulsación larga sobre una
 * fila empezaba a seleccionar en vez de abrirla. Los importes grandes (amount, amountCompact, result) se
 * copian solos con una pulsación larga; nunca van dentro de una fila pulsable.
 */
export function Copy({ children, tone = 'text', variant = 'body', strike = false, lines }: { children: ReactNode; tone?: Tone; variant?: keyof typeof Typography; strike?: boolean; lines?: number }) {
  const colors = useFinanceColors();
  const amount = copyableVariants.includes(variant) && typeof children === 'string';
  const longAmount = amount && (children as string).length > 18;
  const style = [Typography[variant], longAmount && Typography.value, { color: colors[tone], flexShrink: 1 }, strike && { textDecorationLine: 'line-through' as const }];
  if (amount) return <CopyableAmount text={children as string} style={style} lines={lines} />;
  // Los títulos de sección son encabezados: con lector de pantalla se salta de uno a otro.
  return <Text numberOfLines={lines} accessibilityRole={variant === 'section' ? 'header' : undefined} style={style}>{children}</Text>;
}

/** Importe que se copia con una pulsación larga y lo confirma con el aviso «Copiado: $25,50». */
function CopyableAmount({ text, style, lines }: { text: string; style: ComponentProps<typeof Text>['style']; lines?: number }) {
  const { notify } = useFinanceSession();
  const copy = async () => {
    const value = moneyCopyText(text);
    try { await setStringAsync(value); notify(`Copiado: ${value}`); }
    catch { notify('No se pudo copiar.'); }
  };
  // Pressable y no Text.onLongPress: en la web, Text solo conecta onPress.
  return <Pressable onLongPress={copy} accessibilityLabel={text} accessibilityHint="Mantén pulsado para copiar el importe"
    accessibilityActions={[{ name: 'longpress', label: 'Copiar importe' }]} onAccessibilityAction={copy} style={{ flexShrink: 1 }}>
    <Text numberOfLines={lines} style={style}>{text}</Text>
  </Pressable>;
}

/**
 * La firma de la app (auditoría unslop 06/12): el «recibo». Caja de línea punteada con renglones
 * «concepto … importe» (el importe a la derecha, en cifras tabulares). Se usa en «Así queda» y en el detalle
 * de un movimiento, siempre igual.
 */
export function Receipt({ title, children }: { title?: string; children: ReactNode }) {
  const colors = useFinanceColors();
  return <View style={[ui.receipt, { borderColor: surfaceBorder(colors), backgroundColor: colors.background }]}>
    {!!title && <Copy variant="label" tone="textSecondary">{title}</Copy>}
    {children}
  </View>;
}

/** Renglón de un recibo: concepto a la izquierda, valor a la derecha. */
export function ReceiptLine({ label, value, tone = 'text' }: { label: string; value: string; tone?: Tone }) {
  const colors = useFinanceColors();
  return <View style={ui.receiptLine}>
    <Text style={[Typography.secondary, { color: colors.textSecondary, flexShrink: 1 }]}>{label}</Text>
    <Text style={[Typography.figure, { color: colors[tone], flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
  </View>;
}

export function Surface({ children }: { children: ReactNode }) {
  const colors = useFinanceColors();
  return <View style={[ui.surface, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>{children}</View>;
}

/**
 * Roles de botón — cada uno con un aspecto único:
 * primary: relleno sólido (una acción principal por pantalla) · secondary: contorno ·
 * danger: contorno rojo (anular, descartar) · dangerSolid: relleno rojo (confirmar algo destructivo).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerSolid';
export function ActionButton({ label, onPress, variant, primary = false, selected, disabled = false, compact = false, icon }: {
  label: string; onPress: () => void; variant?: ButtonVariant; primary?: boolean; disabled?: boolean; compact?: boolean;
  /** Icono pequeño a la izquierda del texto (2.3b): se aprende y luego se reconoce sin leer. */
  icon?: IconName;
  /** Compatibilidad: un botón con estado seleccionado es un filtro → usa Chip. */
  selected?: boolean;
}) {
  const colors = useFinanceColors();
  if (selected !== undefined) return <Chip label={label} selected={selected} onPress={onPress} />;
  const role: ButtonVariant = variant ?? (primary ? 'primary' : 'secondary');
  const look = {
    primary: { background: colors.accent, border: colors.accent, text: colors.onAccent, hover: undefined },
    secondary: { background: 'transparent', border: colors.border, text: colors.text, hover: colors.hover },
    danger: { background: 'transparent', border: colors.danger, text: colors.danger, hover: colors.dangerSurface },
    dangerSolid: { background: colors.danger, border: colors.danger, text: colors.background, hover: undefined },
  }[role];
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hoverBackground={look.hover}
    style={[ui.button, compact && ui.buttonCompact, icon && ui.buttonIcon, { backgroundColor: look.background, borderColor: look.border }]}>
    <View style={ui.iconLabel}>
      {!!icon && <Icon name={icon} color={look.text} />}
      <Text style={[Typography.secondary, { color: look.text, flexShrink: 1, textAlign: 'center', fontWeight: role === 'primary' || role === 'dangerSolid' ? '600' : '400' }]}>{label}</Text>
    </View>
  </InteractivePressable>;
}

/** Filtro o modo: contorno fino; seleccionado = fondo suave + ✓ + texto de acento. Nunca relleno sólido. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
    accessibilityState={{ selected }} onPress={onPress} hitSlop={TouchSlop.control} hoverBackground={selected ? undefined : colors.hover}
    style={[ui.chip, { backgroundColor: selected ? colors.backgroundSelected : 'transparent', borderColor: selected ? colors.accent : surfaceBorder(colors) }]}>
    <Text style={[Typography.label, { color: selected ? colors.accent : colors.textSecondary, fontWeight: selected ? '600' : '400', textAlign: 'center' }]}>{label}</Text>
  </InteractivePressable>;
}

/**
 * Interruptor pequeño para la cabecera de una lista: muestra u oculta parte de ella (p. ej. «Saldadas»).
 * El icono cambia con el estado, así no depende solo del color. Es un interruptor (encendido/apagado), no un filtro exclusivo como Chip.
 * Web: botón con aria-pressed, porque react-native-web solo atiende la barra espaciadora en role="button".
 */
export function ToggleChip({ label, accessibilityLabel, value, onChange, iconOn, iconOff }: {
  label: string; accessibilityLabel: string; value: boolean; onChange: (value: boolean) => void; iconOn: IconName; iconOff: IconName;
}) {
  const colors = useFinanceColors();
  const color = value ? colors.accent : colors.textSecondary;
  return <InteractivePressable colors={colors} accessibilityRole={Platform.OS === 'web' ? 'button' : 'switch'} accessibilityLabel={accessibilityLabel} {...(Platform.OS === 'web' ? { 'aria-pressed': value } : null)}
    accessibilityState={{ checked: value }} onPress={() => onChange(!value)} hitSlop={TouchSlop.control} hoverBackground={value ? undefined : colors.hover}
    style={[ui.chip, { backgroundColor: value ? colors.backgroundSelected : 'transparent', borderColor: value ? colors.accent : surfaceBorder(colors) }]}>
    <View style={ui.iconLabel}>
      <Icon name={value ? iconOn : iconOff} size={18} color={color} />
      {/* El peso no cambia al encender: el ancho queda fijo y nada se mueve. */}
      <Text style={[Typography.label, { color, fontWeight: '600' }]}>{label}</Text>
    </View>
  </InteractivePressable>;
}

/**
 * Rejilla de botones: reparte el ancho en columnas iguales. Por defecto 2 columnas en teléfono y
 * hasta 4 en pantallas anchas; las filas incompletas conservan el mismo ancho de celda.
 */
export function ButtonGrid({ children, columns }: { children: ReactNode; columns?: number }) {
  const { width } = useWindowDimensions();
  const items = Children.toArray(children).filter(Boolean);
  if (items.length === 0) return null;
  const cols = Math.max(1, columns ?? Math.min(items.length, width < 480 ? 2 : 4));
  const rows: ReactNode[][] = [];
  for (let index = 0; index < items.length; index += cols) rows.push(items.slice(index, index + cols));
  return <View style={{ gap: Space.xs }}>
    {rows.map((row, rowIndex) => <View key={rowIndex} style={{ flexDirection: 'row', gap: Space.xs }}>
      {row.map((item, cellIndex) => <View key={cellIndex} style={[ui.cell, ui.cellFill]}>{item}</View>)}
      {Array.from({ length: cols - row.length }, (_, index) => <View key={`empty-${index}`} style={ui.cell} />)}
    </View>)}
  </View>;
}

/** Atajo pequeño de texto (p. ej. «Todo: $100»). Se distingue de un campo y de un botón. */
export function LinkButton({ label, onPress, accessibilityLabel, icon }: { label: string; onPress: () => void; accessibilityLabel?: string; icon?: IconName }) {
  const colors = useFinanceColors();
  // Con icono ya se reconoce como acción: sin subrayado (menos aspecto de «página web antigua»).
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
    hoverBackground={colors.hover} hitSlop={TouchSlop.link} style={ui.link}>
    <View style={ui.iconLabel}>
      {!!icon && <Icon name={icon} size={16} color={colors.accent} />}
      <Text style={[Typography.label, { color: colors.accent, textDecorationLine: icon ? 'none' : 'underline', fontWeight: icon ? '600' : '400' }]}>{label}</Text>
    </View>
  </InteractivePressable>;
}

/** Fila de lista que abre una ficha: toda la fila es pulsable y lleva chevron. */
export function ListRow({ children, onPress, label }: { children: ReactNode; onPress: () => void; label: string }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    hoverBackground={colors.hover} style={[ui.row, ui.listRow, { borderTopColor: surfaceBorder(colors) }]}>
    <View style={[ui.grow, { gap: Space.xxs }]}>{children}</View>
    <Icon name="chevron" size={20} color={colors.textSecondary} />
  </InteractivePressable>;
}

export function Badge({ label, tone = 'textSecondary' }: { label: string; tone?: Tone }) {
  const colors = useFinanceColors();
  return <View style={[ui.badge, { borderColor: colors[tone] }]}>
    <Text style={[Typography.label, { color: colors[tone], fontWeight: '600' }]}>{label}</Text>
  </View>;
}

/**
 * Ayuda contextual: el ⓘ abre un mensaje flotante de solo lectura anclado al icono.
 * No desplaza el contenido; se cierra tocando fuera, con «Entendido» o con Atrás.
 */
/** Campo que no aplica con la opción elegida: se ve atenuado y no responde, pero conserva su sitio (nada salta). */
export function Inactive({ when, children }: { when: boolean; children: ReactNode }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  // Web: `pointerEvents` solo bloquea el ratón; `inert` quita también el foco y el teclado (Tab + Intro)
  // a todo lo de dentro (revisión de accesibilidad 07/12).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = box.current as unknown as HTMLElement | null;
    if (node) node.inert = when;
  }, [when]);
  return <View ref={box} pointerEvents={when ? 'none' : 'auto'} aria-disabled={when} accessibilityState={{ disabled: when }}
    importantForAccessibility={when ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={when}
    style={when ? { opacity: 0.45 } : undefined}>{children}</View>;
}

/** Web: Escape cierra lo que esté abierto (ayuda, hoja). En el teléfono lo cierra Atrás (onRequestClose). */
function useEscape(active: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

/**
 * Nota que cambia con la opción elegida sin cambiar de alto: reserva el espacio del texto más largo,
 * para que al tocar Sí / No lo de abajo no se mueva.
 */
export function StableNote({ texts, index, tone = 'accent' }: { texts: string[]; index: number; tone?: Tone }) {
  const colors = useFinanceColors();
  const longest = texts.reduce((best, text, at) => (text.length > texts[best].length ? at : best), 0);
  return <View>
    {texts.map((text, at) => <View key={at} pointerEvents="none" style={at === longest ? undefined : StyleSheet.absoluteFill}
      aria-hidden={at !== index} accessibilityElementsHidden={at !== index} importantForAccessibility={at === index ? 'auto' : 'no-hide-descendants'}>
      <Text style={[Typography.secondary, { color: colors[tone], opacity: at === index ? 1 : 0 }]}>{text}</Text>
    </View>)}
  </View>;
}

export function Help({ children, label = 'Cómo funciona' }: { children: ReactNode; label?: string }) {
  const colors = useFinanceColors();
  const { width, height } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [position, setPosition] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const bubbleWidth = Math.min(340, width - Space.md * 2);
  useEscape(!!position, () => setPosition(null));
  function open() {
    anchor.current?.measureInWindow((x: number, y: number, _w: number, h: number) => {
      const left = Math.max(Space.md, Math.min(x, width - bubbleWidth - Space.md));
      // Debajo del icono si cabe; si no, encima.
      setPosition(y + h + 220 < height ? { top: y + h + Space.xxs, left } : { bottom: height - y + Space.xxs, left });
    });
  }
  return <View ref={anchor} collapsable={false} style={{ alignSelf: 'flex-start' }}>
    <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`${label}. Abre una explicación`} accessibilityState={{ expanded: !!position }}
      onPress={open} hoverBackground={colors.hover} hitSlop={TouchSlop.link} style={ui.link}>
      {/* La ayuda va en gris: el color de acento queda para las acciones (auditoría unslop 06/12). */}
      <View style={ui.iconLabel}><Icon name="help" size={16} color={colors.textSecondary} /><Text style={[Typography.label, { color: colors.textSecondary }]}>{label}</Text></View>
    </InteractivePressable>
    <Modal visible={!!position} transparent animationType="fade" onRequestClose={() => setPosition(null)}>
      <Pressable accessibilityLabel="Cerrar explicación" style={StyleSheet.absoluteFill} onPress={() => setPosition(null)} />
      {!!position && <View accessibilityRole="alert" accessibilityLiveRegion="polite"
        style={[ui.bubble, { width: bubbleWidth, ...position, backgroundColor: colors.backgroundElement, borderColor: colors.accent }]}>
        <Text style={[Typography.label, { color: colors.accent, fontWeight: '600' }]}>ⓘ {label}</Text>
        {typeof children === 'string' ? <Text style={[Typography.secondary, { color: colors.text }]}>{children}</Text> : children}
        <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel="Entendido" onPress={() => setPosition(null)}
          hoverBackground={colors.hover} hitSlop={TouchSlop.link} style={[ui.link, { alignSelf: 'flex-end' }]}>
          <Text style={[Typography.label, { color: colors.accent, fontWeight: '600' }]}>Entendido</Text>
        </InteractivePressable>
      </View>}
    </Modal>
  </View>;
}

/** Hoja inferior de solo lectura (p. ej. proyecciones). Se cierra tocando fuera, con «Cerrar» o con Atrás. */
export function InfoSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const colors = useFinanceColors();
  const { height } = useWindowDimensions();
  useEscape(visible, onClose);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <Pressable accessibilityLabel="Cerrar" style={[StyleSheet.absoluteFill, { backgroundColor: '#00000066' }]} onPress={onClose} />
    <View style={[ui.sheet, { maxHeight: height * 0.8, backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
      <View style={[ui.row, { flexWrap: 'nowrap' }]}>
        <Text accessibilityRole="header" style={[Typography.section, { color: colors.text, flex: 1 }]}>{title}</Text>
        <LinkButton label="Cerrar" onPress={onClose} />
      </View>
      <ScrollView contentContainerStyle={{ gap: Space.sm, paddingBottom: Space.lg }}>{children}</ScrollView>
    </View>
  </Modal>;
}

/** Aviso temporal inferior. Desaparece solo y no se arrastra a otras pantallas. */
export function Toast({ message, onHide, actionLabel, onAction }: { message: string; onHide: () => void; actionLabel?: string; onAction?: () => void }) {
  const colors = useFinanceColors();
  const hideRef = useRef(onHide);
  hideRef.current = onHide;
  const hasAction = !!onAction;
  useEffect(() => {
    if (!message) return;
    // Solo un temporizador por aviso. Con acción (Deshacer) se deja más tiempo para reaccionar.
    const timer = setTimeout(() => hideRef.current(), hasAction ? 6500 : 3500);
    return () => clearTimeout(timer);
  }, [message, hasAction]);
  if (!message) return null;
  return <View pointerEvents="box-none" style={ui.toastWrap}>
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[ui.toast, { backgroundColor: colors.text }]}>
      <Text style={[Typography.secondary, { color: colors.background, flexShrink: 1 }]}>✓ {message}</Text>
      {!!onAction && <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={actionLabel ?? 'Deshacer'}
        onPress={onAction} hitSlop={TouchSlop.control} style={ui.toastAction}>
        <Text style={[Typography.secondary, { color: colors.background, fontWeight: '600', textDecorationLine: 'underline' }]}>{actionLabel ?? 'Deshacer'}</Text>
      </InteractivePressable>}
    </View>
  </View>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  const colors = useFinanceColors();
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[ui.error, { backgroundColor: colors.dangerSurface, borderColor: colors.danger }]}>
    <Text style={[Typography.secondary, { color: colors.danger, flexShrink: 1 }]}>⚠ {children}</Text>
  </View>;
}

/**
 * Campo de texto. money: solo importes (máscara maskMoney: dígitos, una coma y 2 decimales).
 * Con maxLength en un campo de varias líneas se reserva una línea para el contador, que aparece al 80 %.
 */
/**
 * Borrador de formulario (A1, 07/12): los campos de texto avisan cuando se escribe algo, para que la pantalla
 * pregunte antes de descartarlo al salir. Fuera de un formulario (p. ej. el buscador) no hay contexto.
 */
export const DraftContext = createContext<(() => void) | null>(null);

/** Pregunta antes de perder lo escrito. Nativo: alerta del sistema; web: confirm del navegador. */
export function confirmDiscard(onDiscard: () => void) {
  const title = '¿Descartar lo escrito?';
  const message = 'Lo que escribiste en este formulario se perderá.';
  if (Platform.OS === 'web') { if (window.confirm(`${title}
${message}`)) onDiscard(); return; }
  Alert.alert(title, message, [{ text: 'Seguir editando', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: onDiscard }]);
}

/**
 * Al enfocar un campo en el teléfono, ScreenFrame lo sube arriba de la pantalla con su título a la vista
 * (14/12): el teclado nunca tapa esa zona. En Android `automaticallyAdjustKeyboardInsets` no hace nada.
 */
export type FieldNode = ComponentRef<typeof View>;
export const RevealField = createContext<((field: FieldNode | null) => void) | null>(null);

/** ref para el contenedor del campo (título incluido) y la función que se llama al enfocarlo. */
export function useRevealOnFocus() {
  const reveal = use(RevealField);
  const ref = useRef<FieldNode>(null);
  return { ref, reveal: () => reveal?.(ref.current) };
}

export function Input({ label, hint, money, ...props }: ComponentProps<typeof TextInput> & { label: string; hint?: string; money?: boolean }) {
  const colors = useFinanceColors();
  const field = useRevealOnFocus();
  const markDraft = use(DraftContext);
  const change = (text: string) => { markDraft?.(); props.onChangeText?.(money ? maskMoney(text) : text); };
  const id = useId();
  const [focused, setFocused] = useState(false);
  const max = props.maxLength;
  const length = props.value?.length ?? 0;
  const counter = !!props.multiline && !!max;
  return <View ref={field.ref} style={ui.field}>
    <Text nativeID={id} style={[Typography.secondary, { color: colors.text }]}>{label}</Text>
    <TextInput {...props} {...(money ? { keyboardType: 'decimal-pad' as const, inputMode: 'decimal' as const } : null)} onChangeText={change}
      accessibilityLabel={label} accessibilityLabelledBy={id}
      placeholderTextColor={colors.textSecondary} selectionColor={colors.accent}
      onFocus={(event) => { setFocused(true); field.reveal(); props.onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
      style={[ui.input, props.multiline && ui.multiline, {
        color: colors.text, borderColor: focused ? colors.accent : colors.border, borderWidth: focused ? Border.selected : Border.regular,
        backgroundColor: colors.background,
      }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), props.style]} />
    {!!hint && <Copy variant="label" tone="textSecondary">{hint}</Copy>}
    {counter && <Text style={[Typography.label, { color: length >= max! ? colors.danger : colors.textSecondary, textAlign: 'right' }]}
      accessibilityLiveRegion="polite">{length >= max! * 0.8 ? `${length} de ${max}` : ' '}</Text>}
  </View>;
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const scheme = useColorScheme();
  const colors = useFinanceColors();
  // En web el Switch de @expo/ui no expone accesibilidad: se usa el de React Native con su etiqueta.
  if (Platform.OS === 'web') return <View style={[ui.row, { minHeight: ControlSize.touch, justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
    <Text style={[Typography.body, { color: colors.text, flexShrink: 1 }]}>{label}</Text>
    <NativeSwitch accessibilityLabel={label} value={value} onValueChange={onChange}
      trackColor={{ false: colors.border, true: colors.accent }} />
  </View>;
  return <Host matchContents colorScheme={scheme} seedColor={colors.accent} style={{ minHeight: ControlSize.touch, width: '100%' }}>
    <Switch label={label} value={value} onValueChange={onChange} />
  </Host>;
}

/**
 * Área de toque extra (revisión 07/12): enlaces de 32 px y controles de 44 px llegan a unos 48 al tocar
 * (guía de Android) sin cambiar lo que se ve ni mover nada.
 */
export const TouchSlop = {
  link: { top: 8, bottom: 8, left: 4, right: 4 },
  control: { top: 2, bottom: 2, left: 2, right: 2 },
} as const;

export const ui = StyleSheet.create({
  surface: { padding: Space.md, gap: Space.sm, borderRadius: Radius.surface, borderWidth: Border.regular, minWidth: 0 },
  field: { gap: Space.xxs, minWidth: 0 },
  input: { ...Typography.body, minHeight: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, paddingHorizontal: Space.sm, paddingVertical: Space.xs },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  button: { minHeight: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, justifyContent: 'center', alignItems: 'center', paddingVertical: Space.xs, paddingHorizontal: Space.md },
  // Con icono: menos relleno lateral (cabe «Gasto compartido» en media fila) y misma altura que su vecino de fila.
  buttonIcon: { flexGrow: 1, paddingHorizontal: Space.xxs },
  buttonCompact: { minHeight: 44, paddingHorizontal: Space.sm, alignSelf: 'flex-start' },
  chip: { minHeight: 44, borderWidth: Border.regular, borderRadius: Radius.capsule, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Space.sm },
  cell: { flex: 1, minWidth: 0 },
  // Las celdas de una fila tienen la misma altura aunque un texto ocupe dos líneas.
  cellFill: { alignItems: 'stretch', justifyContent: 'center' },
  link: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: Space.xxs, borderRadius: Radius.small },
  // Filas de lista (auditoría unslop 06/12): solo una línea fina entre filas, sin esquinas: no son cajas dentro de la tarjeta.
  listRow: { borderTopWidth: Border.regular, paddingVertical: Space.sm, paddingHorizontal: Space.xs, flexWrap: 'nowrap' },
  badge: { borderWidth: Border.regular, borderRadius: Radius.capsule, paddingHorizontal: Space.xs, paddingVertical: Space.hair, alignSelf: 'flex-start' },
  bubble: { position: 'absolute', borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.xs,
    boxShadow: '0px 4px 16px rgba(0, 0, 0, 0.25)' },
  // Por encima del botón flotante de registrar (56 + márgenes) y de la barra de pestañas nativa.
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: FloatingBottom + 56 + Space.sm, alignItems: 'center', paddingHorizontal: Space.md },
  toast: { borderRadius: Radius.control, paddingVertical: Space.xs, paddingHorizontal: Space.md, maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: Space.md },
  toastAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Space.xs, borderRadius: Radius.small },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: Radius.surface, borderTopRightRadius: Radius.surface,
    borderWidth: Border.regular, padding: Space.md, gap: Space.sm, maxWidth: 640, marginHorizontal: 'auto' },
  fab: { position: 'absolute', right: Space.md, bottom: Space.md, minHeight: 56, borderRadius: Radius.capsule, paddingHorizontal: Space.lg,
    flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  error: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.xs },
  iconLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.xxs, maxWidth: '100%' },
  column: { gap: Space.md, minWidth: 0 },
  grow: { flex: 1, minWidth: 0 },
  separator: { borderTopWidth: Border.regular, paddingTop: Space.sm, gap: Space.xs },
  receipt: { borderWidth: Border.regular, borderStyle: 'dashed', borderRadius: Radius.small, padding: Space.sm, gap: Space.xs },
  receiptLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.sm },
});
