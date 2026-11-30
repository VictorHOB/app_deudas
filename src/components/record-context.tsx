import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useFinanceSession } from '@/contexts/finance-session';
import { personTotals, sourceBalance } from '@/domain/finance';
import { formatMoney } from '@/domain/format';
import { Space, Typography } from '@/constants/visual-tokens';
import { Badge, ButtonGrid, Copy, ui, useFinanceColors } from './finance-ui';
import { InteractivePressable } from './interactive-pressable';

/**
 * Qué se puede registrar según dónde estás. La ficha (fuente o persona) y el formulario usan los mismos
 * bloques en el mismo orden, para que el botón que tocaste quede en el mismo sitio al entrar al formulario.
 */
export type Intent = 'income' | 'expense' | 'balance' | 'transfer' | 'debt' | 'collect' | 'pay' | 'shared';
/** money = Inicio, Movimientos o una fuente (solo dinero); person = con una persona (deudas). */
export type Scope = 'money' | 'person';

export const intentLabels: Record<Intent, string> = {
  income: 'Entrada', expense: 'Salida', balance: 'Actualizar saldo', transfer: 'Transferir',
  debt: 'Nueva deuda', collect: 'Cobro', pay: 'Pago', shared: 'Gasto compartido',
};

/** Orden fijo: Entrada | Salida / Actualizar saldo | Transferir · Nueva deuda | Cobro / Pago | Gasto compartido. */
export function intentsFor(scope: Scope, sourceCount: number): Intent[] {
  return scope === 'money' ? ['income', 'expense', 'balance', ...(sourceCount > 1 ? ['transfer' as const] : [])] : ['debt', 'collect', 'pay', 'shared'];
}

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
    <Copy variant="label" tone="textSecondary">SALDO</Copy>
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

/** Opción de registro: mismo tamaño que un botón de acción; la elegida lleva ✓ y fondo suave. */
export function ModeButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
    accessibilityState={{ selected }} onPress={onPress} hoverBackground={selected ? undefined : colors.hover}
    style={[ui.button, { paddingHorizontal: Space.xs, backgroundColor: selected ? colors.backgroundSelected : 'transparent', borderColor: selected ? colors.accent : colors.border }]}>
    <Text style={[Typography.secondary, { color: selected ? colors.accent : colors.text, fontWeight: selected ? '600' : '400', textAlign: 'center' }]}>{selected ? '✓ ' : ''}{label}</Text>
  </InteractivePressable>;
}

export function IntentGrid({ intents, value, onChange }: { intents: Intent[]; value: Intent; onChange: (intent: Intent) => void }) {
  if (intents.length < 2) return null;
  return <ButtonGrid columns={2}>
    {intents.map(intent => <ModeButton key={intent} label={intentLabels[intent]} selected={value === intent} onPress={() => onChange(intent)} />)}
  </ButtonGrid>;
}
