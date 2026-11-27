import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { sessionId, useFinanceSession } from '@/contexts/finance-session';
import { debtTotals, financeTotals, offsetPlan, parseMoney, personTotals, type FinanceAction } from '@/domain/finance';
import { formatMoney, today } from '@/domain/format';
import { Border, Radius, Space, surfaceBorder } from '@/constants/visual-tokens';
import { ActionButton, ButtonGrid, Chip, Copy, ErrorText, Help, Input, LinkButton, Select, Surface, ui, useFinanceColors } from './finance-ui';
import { DateField } from './date-field';

type Saved = (message: string, createdPersonId?: string, undoCommand?: string) => void;
const centsOrZero = (value: string) => { try { return parseMoney(value); } catch { return 0; } };
const asInput = (cents: number) => (cents ? String(cents / 100).replace('.', ',') : '');
const errorText = (failure: unknown) => (failure instanceof Error ? failure.message : 'Revisa los datos.');

/** Envío con un solo ID por intento: un reintento tras un fallo no duplica el registro. */
function useSubmit(onSaved: Saved) {
  const { commit } = useFinanceSession();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const intent = useRef<string | null>(null);
  const busy = useRef(false);
  const done = useRef(false);
  async function run(build: (id: string) => FinanceAction, message: string, undoable: boolean) {
    if (busy.current || done.current) return;
    busy.current = true; setSaving(true); setError('');
    intent.current ??= sessionId();
    try {
      const action = build(intent.current);
      const failure = await commit(action);
      if (failure) { setError(failure); return; }
      done.current = true;
      onSaved(message, undefined, undoable ? action.id : undefined);
    } catch (failure) { setError(errorText(failure)); }
    finally { busy.current = false; setSaving(false); }
  }
  return { run, error, setError, saving };
}

function Footer({ saving, error, onCancel, onSave }: { saving: boolean; error: string; onCancel: () => void; onSave: () => void }) {
  return <>
    {!!error && <ErrorText>{error}</ErrorText>}
    <ButtonGrid columns={2}>
      <ActionButton label="Cancelar" disabled={saving} onPress={onCancel} />
      <ActionButton label={saving ? 'Guardando…' : 'Guardar'} primary disabled={saving} onPress={onSave} />
    </ButtonGrid>
  </>;
}

function Preview({ children }: { children: ReactNode }) {
  const colors = useFinanceColors();
  return <View style={[styles.box, { borderColor: surfaceBorder(colors), backgroundColor: colors.background }]}>
    <Copy variant="label" tone="textSecondary">AL GUARDAR</Copy>{children}
  </View>;
}

function DetailField({ value, onChange, label = 'Detalle (opcional)' }: { value: string; onChange: (value: string) => void; label?: string }) {
  const [open, setOpen] = useState(!!value);
  return open ? <Input label={label} value={value} onChangeText={onChange} multiline placeholder="Información adicional" />
    : <LinkButton label={`+ Añadir ${label.toLowerCase().replace(' (opcional)', '')}`} onPress={() => setOpen(true)} />;
}

// ───────────── Gasto compartido ─────────────
type Row = { key: number; personId: string; amount: string };

/**
 * Un total repartido entre varias personas, contándote a ti.
 * Tu parte es lo que sobra del total tras las partes de los demás.
 */
export function SharedExpenseForm({ header, initialPersonId, onCancel, onSaved }: { header: ReactNode; initialPersonId?: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const { run, error, saving } = useSubmit(onSaved);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const [total, setTotal] = useState('');
  const [payer, setPayer] = useState<'me' | 'other'>('me');
  const [payerId, setPayerId] = useState('');
  const nextKey = useRef(2);
  const [rows, setRows] = useState<Row[]>([{ key: 1, personId: initialPersonId ?? '', amount: '' }]);

  const totalCents = centsOrZero(total);
  const parts = rows.map(row => ({ ...row, cents: centsOrZero(row.amount) }));
  const othersSum = parts.reduce((sum, row) => sum + row.cents, 0);
  const myShare = totalCents - othersSum;
  const payerName = state.people.find(person => person.id === payerId)?.name ?? '';
  const payerShare = payer === 'other' ? parts.find(row => row.personId === payerId)?.cents ?? 0 : 0;
  const owedToMe = othersSum - payerShare;
  const update = (key: number, patch: Partial<Row>) => setRows(list => list.map(row => row.key === key ? { ...row, ...patch } : row));

  function save() {
    void run(id => {
      if (!totalCents) throw new Error('Escribe el total del gasto.');
      if (payer === 'other' && !payerId) throw new Error('Elige quién pagó.');
      if (parts.some(row => !row.personId && row.cents)) throw new Error('Elige la persona de cada parte.');
      const used = parts.filter(row => row.personId);
      if (!used.length) throw new Error('Añade al menos una persona con su parte.');
      if (used.some(row => !row.cents)) throw new Error('Escribe el importe de cada persona, o quítala del reparto.');
      if (myShare < 0) throw new Error(`Las partes suman ${formatMoney(othersSum)}, más que el total (${formatMoney(totalCents)}).`);
      return { type: 'shared', id, title, detail, effectiveDate: date, recordedAt: new Date().toISOString(),
        payer: payer === 'me' ? 'me' : payerId, myShare, shares: used.map(row => ({ personId: row.personId, amount: row.cents })) };
    }, 'Gasto compartido guardado.', true);
  }

  return <Surface>
    {header}
    <Input label="Título" value={title} onChangeText={setTitle} placeholder="Ej.: Pedido Temu noviembre" />
    <Input label="Total del gasto (USD)" value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="0,00" />

    <Copy variant="label" tone="textSecondary">¿QUIÉN PAGÓ?</Copy>
    <ButtonGrid columns={2}>
      <Chip label="Yo, ahora" selected={payer === 'me'} onPress={() => setPayer('me')} />
      <Chip label="Otra persona" selected={payer === 'other'} onPress={() => setPayer('other')} />
    </ButtonGrid>
    {payer === 'other' && <Select label="Pagó" value={payerId} onChange={setPayerId}
      options={[{ value: '', label: 'Elige quién pagó' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />}

    <View style={[styles.box, { borderColor: surfaceBorder(colors) }]}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Copy variant="label" tone="textSecondary">REPARTO</Copy>
        <Help>Escribe la parte de cada persona. Lo que sobra del total es tu parte. Si quien pagó también tiene parte, añádela: solo le deberás el resto.</Help>
      </View>
      {rows.map(row => {
        const taken = new Set(rows.filter(other => other.key !== row.key).map(other => other.personId));
        return <View key={row.key} style={[ui.row, { flexWrap: 'nowrap', alignItems: 'flex-end' }]}>
          <View style={ui.grow}><Select label="Persona" value={row.personId} onChange={value => update(row.key, { personId: value })}
            options={[{ value: '', label: 'Elige una persona' }, ...state.people.filter(person => !taken.has(person.id)).map(person => ({ value: person.id, label: person.name }))]} /></View>
          <View style={{ width: 110 }}><Input label="Su parte" value={row.amount} onChangeText={text => update(row.key, { amount: text })} keyboardType="decimal-pad" placeholder="0" /></View>
        </View>;
      })}
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <LinkButton label="+ Añadir persona" onPress={() => setRows(list => [...list, { key: nextKey.current++, personId: '', amount: '' }])} />
        {rows.length > 1 && <LinkButton label="Quitar la última" onPress={() => setRows(list => list.slice(0, -1))} />}
      </View>
      <Copy variant="secondary" tone={myShare < 0 ? 'danger' : 'text'}>Tu parte: {myShare < 0 ? `las partes superan el total en ${formatMoney(-myShare)}` : formatMoney(myShare)}</Copy>
    </View>

    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />

    {totalCents > 0 && myShare >= 0 && <Preview>
      {payer === 'me'
        ? <Copy tone="expense">Mi dinero: −{formatMoney(totalCents)} → {formatMoney(financeTotals(state).current - totalCents)}</Copy>
        : <Copy tone="textSecondary">Mi dinero: sin cambio</Copy>}
      {payer === 'other' && !!payerName && <Copy>Le deberás a {payerName}: {formatMoney(totalCents - payerShare)}</Copy>}
      <Copy>Te deberán: {formatMoney(owedToMe)}{owedToMe > 0 ? ` (${parts.filter(row => row.personId && row.cents && row.personId !== (payer === 'other' ? payerId : '')).length} personas)` : ''}</Copy>
      <Copy variant="secondary" tone="textSecondary">Tu parte ({formatMoney(myShare)}) {payer === 'me' ? 'queda como gasto tuyo.' : `va incluida en lo que le debes a ${payerName || 'quien pagó'}.`}</Copy>
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={save} />
  </Surface>;
}

// ───────────── Compensar ─────────────
/** Cruza lo que una persona te debe con lo que le debes, sin mover dinero. */
export function OffsetForm({ personId, onCancel, onSaved }: { personId: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const { run, error, saving } = useSubmit(onSaved);
  const person = state.people.find(item => item.id === personId);
  const totals = personTotals(state, personId);
  const limit = offsetPlan(state, personId, 0).max;
  const [amount, setAmount] = useState(asInput(limit));
  const [title, setTitle] = useState('Compensación');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const cents = centsOrZero(amount);
  const plan = offsetPlan(state, personId, cents);
  const titleOf = (debtId: string) => state.debts.find(debt => debt.id === debtId)?.title ?? 'Deuda';

  if (!person) return <Surface><Copy>No se encuentra la persona.</Copy></Surface>;
  if (limit === 0) return <Surface>
    <Copy>Para compensar, {person.name} tiene que deberte algo y tú deberle algo. Ahora mismo solo hay deudas en un sentido.</Copy>
    <ActionButton label="Volver" onPress={onCancel} />
  </Surface>;

  return <Surface>
    <Copy variant="secondary">{person.name} te debe {formatMoney(totals.receivable)} y tú le debes {formatMoney(totals.payable)}.</Copy>
    <Input label="Importe a compensar (USD)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
    <LinkButton label={`Todo lo posible: ${formatMoney(limit)}`} onPress={() => setAmount(asInput(limit))} />
    {cents > 0 && cents <= limit && <View style={[styles.box, { borderColor: surfaceBorder(colors) }]}>
      <Copy variant="label" tone="textSecondary">SE SALDA · PRIMERO LO MÁS ANTIGUO</Copy>
      {plan.payable.map(item => <Copy key={item.debtId} variant="secondary">Le debes · {titleOf(item.debtId)}: −{formatMoney(item.amount)}{item.amount === debtTotals(state, item.debtId).pending ? ' · saldada' : ''}</Copy>)}
      {plan.receivable.map(item => <Copy key={item.debtId} variant="secondary">Te debe · {titleOf(item.debtId)}: −{formatMoney(item.amount)}{item.amount === debtTotals(state, item.debtId).pending ? ' · saldada' : ''}</Copy>)}
    </View>}
    <Input label="Título" value={title} onChangeText={setTitle} />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} label="Detalle (opcional)" />
    {cents > 0 && <Preview>
      <Copy tone="textSecondary">Mi dinero: sin cambio</Copy>
      {cents > limit ? <Copy tone="danger">Como máximo puedes compensar {formatMoney(limit)}.</Copy> : <>
        <Copy>Te deberá: {formatMoney(totals.receivable - cents)}</Copy>
        <Copy>Le deberás: {formatMoney(totals.payable - cents)}</Copy>
      </>}
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (cents <= 0) throw new Error('Escribe el importe a compensar.');
      return { type: 'offset', id, personId, amount: cents, title, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Compensación guardada.', true)} />
  </Surface>;
}

// ───────────── Editar deuda ─────────────
/** Cambia el registro inicial de la deuda (importe, fecha, título, detalle, vencimiento). Queda constancia en su historial. */
export function EditDebtForm({ debtId, onCancel, onSaved }: { debtId: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const debt = state.debts.find(item => item.id === debtId);
  const opening = state.operations.find(op => op.debtId === debtId && op.kind === 'opening');
  const [title, setTitle] = useState(debt?.title ?? '');
  const [amount, setAmount] = useState(asInput(opening?.amount ?? 0));
  const [date, setDate] = useState(opening?.effectiveDate ?? today());
  const [due, setDue] = useState(debt?.dueDate ?? '');
  const [detail, setDetail] = useState(opening?.detail ?? '');
  const [reason, setReason] = useState('');
  if (!debt || !opening) return <Surface><Copy>No se encuentra la deuda.</Copy></Surface>;
  const totals = debtTotals(state, debt.id);
  const cents = centsOrZero(amount);
  const newTotal = totals.total - opening.amount + cents;
  const receivable = debt.direction === 'receivable';
  const cashDelta = opening.origin === 'money' ? (receivable ? -1 : 1) * (cents - opening.amount) : 0;

  return <Surface>
    <Input label="Título" value={title} onChangeText={setTitle} />
    <Input label="Importe inicial (USD)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00"
      hint={totals.closed > 0 ? `Ya ${receivable ? 'cobrado' : 'pagado'} o perdonado: ${formatMoney(totals.closed)}. No puede quedar por debajo.` : undefined} />
    <DateField label="Fecha en que empezó" value={date} onChange={setDate} />
    <DateField label="Vence (opcional)" value={due} onChange={setDue} optional />
    <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline placeholder="Información adicional" />
    <DetailField value={reason} onChange={setReason} label="Motivo del cambio (opcional)" />
    {cents > 0 && cents !== opening.amount && <Preview>
      <Copy>Total {formatMoney(totals.total)} → {formatMoney(newTotal)} · Falta {formatMoney(newTotal - totals.closed)}</Copy>
      <Copy tone={cashDelta > 0 ? 'income' : cashDelta < 0 ? 'expense' : 'textSecondary'}>Mi dinero: {cashDelta === 0 ? 'sin cambio' : `${cashDelta > 0 ? '+' : '−'}${formatMoney(Math.abs(cashDelta))} (al crearla se movió dinero)`}</Copy>
    </Preview>}
    <Copy variant="secondary" tone="textSecondary">El historial guarda lo que cambias (antes → después).</Copy>
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      return { type: 'editDebt', id, debtId: debt.id, title, detail, amount: parseMoney(amount), effectiveDate: date, dueDate: due || undefined, reason, recordedAt: new Date().toISOString() };
    }, 'Deuda actualizada.', false)} />
  </Surface>;
}

const styles = {
  box: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.xs },
} as const;
