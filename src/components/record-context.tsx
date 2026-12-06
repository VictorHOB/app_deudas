import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useFinanceSession } from '@/contexts/finance-session';
import { personTotals, sourceBalance } from '@/domain/finance';
import { formatMoney } from '@/domain/format';
import { Space, Typography } from '@/constants/visual-tokens';
import { Badge, ButtonGrid, Copy, Inactive, ui, useFinanceColors } from './finance-ui';
import { Icon, type IconName } from './icon';
import { InteractivePressable } from './interactive-pressable';

/**
 * Qué se puede registrar según dónde estás. La ficha (fuente o persona) y el formulario usan los mismos
 * bloques en el mismo orden, para que el botón que tocaste quede en el mismo sitio al entrar al formulario.
 */
export type Intent = 'income' | 'expense' | 'balance' | 'transfer' | 'debt' | 'collect' | 'pay' | 'shared';
/** money = Inicio, Movimientos o una fuente (solo dinero); person = con una persona (deudas). */
export type Scope = 'money' | 'person';

export const intentIcons: Record<Intent, IconName> = {
  income: 'income', expense: 'expense', balance: 'balance', transfer: 'transfer',
  debt: 'debt', collect: 'collect', pay: 'pay', shared: 'shared',
};

export const intentLabels: Record<Intent, string> = {
  income: 'Entrada', expense: 'Salida', balance: 'Actualizar saldo', transfer: 'Transferir',
  debt: 'Nueva deuda', collect: 'Cobro', pay: 'Pago', shared: 'Gasto compartido',
};

/**
 * Orden fijo, en filas de dos: Entrada | Salida / Actualizar saldo | Transferir ·
 * Nueva deuda | Gasto compartido (crean deudas) / Cobro | Pago (las cierran, lado a lado; me deben → debo, como «Me debe» a la izquierda).
 * La ficha de persona usa este mismo arreglo; «Cruzar cuentas» va debajo, a lo ancho, solo en la ficha.
 */
export function intentsFor(scope: Scope): Intent[] {
  return scope === 'money' ? ['income', 'expense', 'balance', 'transfer'] : ['debt', 'shared', 'collect', 'pay'];
}

/**
 * «Transferir» siempre está en su sitio (opción A, 04/12): con una sola fuente se ve atenuado y explica qué falta,
 * como «Cruzar cuentas». Así no queda un hueco y nada se mueve al crear la segunda fuente.
 */
export const intentUnavailable = (intent: Intent, sourceCount: number) => intent === 'transfer' && sourceCount < 2;
export const intentLabel = (intent: Intent, sourceCount: number) =>
  intentUnavailable(intent, sourceCount) ? 'Transferir · con 2 fuentes' : intentLabels[intent];

export function Metric({ label, amount, tone = 'text' }: { label: string; amount: number; tone?: 'text' | 'income' | 'expense' | 'textSecondary' }) {
  return <View style={{ flexGrow: 1, gap: Space.xxs }}><Copy variant="label" tone="textSecondary">{label}</Copy><Copy variant="result" tone={amount === 0 ? 'textSecondary' : tone}>{formatMoney(amount)}</Copy></View>;
}

export function Balances({ receivable, payable }: { receivable: number; payable: number }) {
  if (receivable === 0 && payable === 0) return <Badge label="Al día" tone="income" />;
  return <View style={ui.row}>
    {receivable > 0 && <Metric label="Me debe" amount={receivable} tone="income" />}
    {payable > 0 && <Metric label="Le debo" amount={payable} tone="expense" />}
  </View>;
}

/** Cabecera de una fuente: SALDO y su importe. Debajo van sus botones (ficha) o sus opciones (formulario). */
export function SourceCard({ sourceId, children }: { sourceId: string; children: ReactNode }) {
  const { state } = useFinanceSession();
  const balance = sourceBalance(state, sourceId);
  return <>
    <Copy variant="label" tone="textSecondary">Saldo</Copy>
    <Copy variant="amount" tone={balance < 0 ? 'expense' : 'text'}>{formatMoney(balance)}</Copy>
    {children}
  </>;
}

/** Cabecera de una persona: lo que me debe y lo que le debo. Debajo, sus botones u opciones. */
export function PersonCard({ personId, children }: { personId: string; children: ReactNode }) {
  const { state } = useFinanceSession();
  const totals = personTotals(state, personId);
  return <>
    <Balances receivable={totals.receivable} payable={totals.payable} />
    {totals.receivable > 0 && totals.payable > 0 && <Copy variant="secondary">Balance: {formatMoney(totals.receivable - totals.payable)}</Copy>}
    {children}
  </>;
}

/**
 * Opción de registro: mismo tamaño que un botón de acción; la elegida lleva fondo suave y borde de acento.
 * Con icono no se antepone «✓» (movería el texto): el icono ocupa siempre el mismo hueco.
 */
export function ModeButton({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
    accessibilityState={{ selected }} onPress={onPress} hoverBackground={selected ? undefined : colors.hover}
    style={[ui.button, { flexGrow: 1, paddingHorizontal: Space.xxs, backgroundColor: selected ? colors.backgroundSelected : 'transparent', borderColor: selected ? colors.accent : colors.border }]}>
    <View style={ui.iconLabel}>
      {!!icon && <Icon name={icon} color={selected ? colors.accent : colors.text} />}
      <Text style={[Typography.secondary, { color: selected ? colors.accent : colors.text, fontWeight: selected ? '600' : '400', textAlign: 'center', flexShrink: 1 }]}>{selected && !icon ? '✓ ' : ''}{label}</Text>
    </View>
  </InteractivePressable>;
}

export function IntentGrid({ intents, value, onChange, sourceCount }: { intents: Intent[]; value: Intent; onChange: (intent: Intent) => void; sourceCount: number }) {
  if (intents.length < 2) return null;
  return <ButtonGrid columns={2}>
    {intents.map(intent => <Inactive key={intent} when={intentUnavailable(intent, sourceCount)}>
      <ModeButton icon={intentIcons[intent]} label={intentLabel(intent, sourceCount)} selected={value === intent} onPress={() => onChange(intent)} />
    </Inactive>)}
  </ButtonGrid>;
}
