import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { sessionId, useFinanceSession } from '@/contexts/finance-session';
import { allocateInOrder, debtTotals, financeTotals, MAIN_SOURCE_ID, openDebtsFor, parseMoney, personTotals, sourceBalance, sourceNameTaken, sourceOf, type Direction, type FinanceAction } from '@/domain/finance';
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
  const [source, setSource] = useState(MAIN_SOURCE_ID);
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
        payer: payer === 'me' ? 'me' : payerId, sourceId: payer === 'me' ? source : undefined, myShare, shares: used.map(row => ({ personId: row.personId, amount: row.cents })) };
    }, 'Gasto compartido guardado.', true);
  }

  return <Surface>
    {header}
    <Input label="Título" value={title} onChangeText={setTitle} placeholder="Ej.: Cena de cumpleaños" />
    <Input label="Total del gasto (USD)" value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="0,00" />

    <Copy variant="label" tone="textSecondary">¿QUIÉN PAGÓ?</Copy>
    <ButtonGrid columns={2}>
      <Chip label="Yo, ahora" selected={payer === 'me'} onPress={() => setPayer('me')} />
      <Chip label="Otra persona" selected={payer === 'other'} onPress={() => setPayer('other')} />
    </ButtonGrid>
    {payer === 'me' && <SourcePicker label="Sale de" value={source} onChange={setSource} />}
    {payer === 'other' && <Select label="Pagó" value={payerId} onChange={setPayerId}
      options={[{ value: '', label: 'Elige quién pagó' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />}

    <View style={[styles.box, { borderColor: surfaceBorder(colors) }]}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Copy variant="label" tone="textSecondary">REPARTO</Copy>
        <Help>Escribe la parte de cada persona; lo que sobra del total es tu parte. Ejemplo: una cena de $60 que pagaste tú, donde Ana pone $20 y Luis $20: tu parte son los $20 restantes y ellos quedan debiéndote. Si pagó otra persona y ella también comió, añádela con su parte: solo le deberás el resto.</Help>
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

// ───────────── Cruzar cuentas ─────────────
/** Lista de deudas que se tocan en orden: el número indica en qué orden se saldan. */
function OrderPicker({ label, direction, personId, order, onChange, allocated }: {
  label: string; direction: Direction; personId: string; order: string[]; onChange: (order: string[]) => void; allocated: Map<string, number>;
}) {
  const { state } = useFinanceSession();
  const debts = openDebtsFor(state, personId, direction);
  return <View style={{ gap: Space.xs }}>
    <Copy variant="label" tone="textSecondary">{label}</Copy>
    {debts.map(debt => {
      const position = order.indexOf(debt.id);
      const pending = debtTotals(state, debt.id).pending;
      const part = allocated.get(debt.id) ?? 0;
      return <View key={debt.id} style={{ gap: Space.hair }}>
        <Chip label={`${position >= 0 ? `${position + 1}º · ` : ''}${debt.title} · ${formatMoney(pending)}`} selected={position >= 0}
          onPress={() => onChange(position >= 0 ? order.filter(id => id !== debt.id) : [...order, debt.id])} />
        {position >= 0 && <Copy variant="label" tone={part === 0 ? 'danger' : 'textSecondary'}>
          {part === 0 ? 'No alcanza: no se toca' : part === pending ? `Se salda completa (−${formatMoney(part)})` : `−${formatMoney(part)} · queda ${formatMoney(pending - part)}`}</Copy>}
      </View>;
    })}
  </View>;
}

/**
 * Cruza lo que una persona te debe con lo que le debes, sin mover dinero.
 * Se compensa lo menor de las dos sumas elegidas; dentro de cada lado, en el orden en que tocas las deudas.
 */
export function OffsetForm({ personId, onCancel, onSaved }: { personId: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const { run, error, saving } = useSubmit(onSaved);
  const person = state.people.find(item => item.id === personId);
  const totals = personTotals(state, personId);
  const [receivableOrder, setReceivableOrder] = useState(() => openDebtsFor(state, personId, 'receivable').map(debt => debt.id));
  const [payableOrder, setPayableOrder] = useState(() => openDebtsFor(state, personId, 'payable').map(debt => debt.id));
  const [title, setTitle] = useState('Cruce de cuentas');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const sum = (ids: string[]) => ids.reduce((total, id) => total + debtTotals(state, id).pending, 0);
  const amount = Math.min(sum(receivableOrder), sum(payableOrder));
  const receivable = allocateInOrder(state, receivableOrder, amount).allocations;
  const payable = allocateInOrder(state, payableOrder, amount).allocations;
  const allocated = new Map([...receivable, ...payable].map(item => [item.debtId, item.amount]));

  if (!person) return <Surface><Copy>No se encuentra la persona.</Copy></Surface>;
  if (totals.receivable === 0 || totals.payable === 0) return <Surface>
    <Copy>Para cruzar cuentas, {person.name} tiene que deberte algo y tú deberle algo. Ahora mismo solo hay deudas en un sentido.</Copy>
    <ActionButton label="Volver" onPress={onCancel} />
  </Surface>;

  return <Surface>
    <View style={[ui.row, { justifyContent: 'space-between' }]}>
      <Copy variant="secondary">{person.name} te debe {formatMoney(totals.receivable)} y tú le debes {formatMoney(totals.payable)}.</Copy>
      <Help>Descuenta lo que te debe de lo que le debes, sin mover dinero. Ejemplo: si Ana te debe $20 y tú le debes $5, al cruzar cuentas tu deuda queda saldada y Ana pasa a deberte $15. Toca las deudas en el orden en que quieres saldarlas (1º, 2º…): las primeras se saldan completas y la última recibe lo que sobra. Toca otra vez una deuda para quitarla.</Help>
    </View>
    <View style={[styles.box, { borderColor: surfaceBorder(colors) }]}>
      <OrderPicker label="LE DEBES" direction="payable" personId={personId} order={payableOrder} onChange={setPayableOrder} allocated={allocated} />
    </View>
    <View style={[styles.box, { borderColor: surfaceBorder(colors) }]}>
      <OrderPicker label="TE DEBE" direction="receivable" personId={personId} order={receivableOrder} onChange={setReceivableOrder} allocated={allocated} />
    </View>
    <Copy variant="cardTitle">Se cruza: {formatMoney(amount)}</Copy>
    <Input label="Título" value={title} onChangeText={setTitle} />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />
    {amount > 0 && <Preview>
      <Copy tone="textSecondary">Mi dinero: sin cambio</Copy>
      <Copy>Te deberá: {formatMoney(totals.receivable - amount)}</Copy>
      <Copy>Le deberás: {formatMoney(totals.payable - amount)}</Copy>
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (amount <= 0) throw new Error('Elige al menos una deuda de cada lado.');
      return { type: 'offset', id, personId, receivable: receivable.filter(item => item.amount > 0), payable: payable.filter(item => item.amount > 0),
        title, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Cruce de cuentas guardado.', true)} />
  </Surface>;
}

// ───────────── Fuentes de financiamiento ─────────────
/** Selector de fuente. Con una sola fuente no se muestra: todo va a la principal. */
export function SourcePicker({ label = 'Fuente', value, onChange, exclude }: { label?: string; value: string; onChange: (value: string) => void; exclude?: string }) {
  const { state } = useFinanceSession();
  if (state.sources.length < 2) return null;
  return <Select label={label} value={value} onChange={onChange}
    options={state.sources.filter(source => source.id !== exclude).map(source => ({ value: source.id, label: `${source.name} · ${formatMoney(sourceBalance(state, source.id))}` }))} />;
}

/** Nueva fuente o cambio de nombre. Una fuente vacía (que no sea la principal) se puede eliminar aquí. */
export function SourceForm({ sourceId, onCancel, onSaved, onDeleted }: { sourceId?: string; onCancel: () => void; onSaved: Saved; onDeleted: (message: string) => void }) {
  const { state, commit } = useFinanceSession();
  const colors = useFinanceColors();
  const { run, error, setError, saving } = useSubmit(onSaved);
  const editing = state.sources.find(source => source.id === sourceId);
  const [name, setName] = useState(editing?.name ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const taken = !!name.trim() && sourceNameTaken(state, name, editing?.id);
  const removable = !!editing && !editing.main && !state.operations.some(op => sourceOf(op) === editing.id);
  if (sourceId && !editing) return <Surface><Copy>No se encuentra la fuente.</Copy></Surface>;
  return <Surface>
    <Input label="Nombre de la fuente" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Ej.: Banco, Efectivo, Caja chica" />
    {taken && <Copy variant="secondary" tone="danger">Ya tienes una fuente con ese nombre.</Copy>}
    <Help>Una fuente es un lugar donde tienes dinero: una cuenta de banco, la cartera o una caja chica. Mi dinero es la suma de todas. Ejemplo: Banco $300 y Efectivo $50 dan Mi dinero $350.</Help>
    {editing?.main && <Copy variant="secondary" tone="textSecondary">Es tu fuente principal: puedes cambiarle el nombre, pero no eliminarla.</Copy>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => editing
      ? { type: 'editSource', id, sourceId: editing.id, name }
      : { type: 'source', id, name, createdAt: new Date().toISOString() }, editing ? 'Fuente actualizada.' : 'Fuente creada.', false)} />
    {removable && (!confirmDelete
      ? <ActionButton label="Eliminar esta fuente" variant="danger" onPress={() => setConfirmDelete(true)} />
      : <View style={[styles.box, { borderColor: colors.danger }]}>
        <Copy>Se eliminará «{editing.name}». No tiene movimientos, así que ningún saldo cambia.</Copy>
        <ButtonGrid columns={2}>
          <ActionButton label="Cancelar" disabled={saving} onPress={() => setConfirmDelete(false)} />
          <ActionButton label="Eliminar" variant="dangerSolid" disabled={saving} onPress={async () => {
            const failure = await commit({ type: 'deleteSource', id: sessionId(), sourceId: editing.id });
            if (failure) { setError(failure); return; }
            onDeleted('Fuente eliminada.');
          }} />
        </ButtonGrid>
      </View>)}
  </Surface>;
}

/** Actualizar saldo: escribes cuánto hay de verdad en la fuente y la diferencia se registra sola. */
export function BalanceForm({ sourceId, onCancel, onSaved }: { sourceId?: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const [source, setSource] = useState(sourceId && state.sources.some(item => item.id === sourceId) ? sourceId : MAIN_SOURCE_ID);
  const [real, setReal] = useState('');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const current = sourceBalance(state, source);
  const name = state.sources.find(item => item.id === source)?.name ?? '';
  const target = real.trim() === '0' ? 0 : centsOrZero(real);
  const typed = real.trim() !== '' && (target > 0 || real.trim() === '0');
  const diff = typed ? target - current : 0;
  return <Surface>
    <SourcePicker value={source} onChange={setSource} />
    <Copy variant="secondary">Según la app, {name} tiene {formatMoney(current)}. Escribe el saldo real (lo que dice tu banco o lo que cuentas en efectivo). La diferencia se registra sola, así no tienes que anotar cada gasto pequeño.</Copy>
    <Copy variant="secondary" tone="accent">Consejo: primero corrige o anula los registros equivocados y actualiza al final. Si actualizas antes, esa corrección se contaría dos veces.</Copy>
    <Input label="Saldo real (USD)" value={real} onChangeText={setReal} keyboardType="decimal-pad" placeholder="0,00" />
    {typed && diff !== 0 && <>
      <DateField label="Fecha" value={date} onChange={setDate} />
      <DetailField value={detail} onChange={setDetail} />
    </>}
    {typed && <Preview>
      {diff === 0 ? <Copy tone="textSecondary">Coincide: no hay nada que actualizar.</Copy> : <>
        <Copy>Actualización de saldo a {formatMoney(target)}</Copy>
        <Copy tone={diff > 0 ? 'income' : 'expense'}>{diff > 0 ? '+' : '−'}{formatMoney(Math.abs(diff))} · {name}: {formatMoney(current)} → {formatMoney(target)}</Copy>
      </>}
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (!typed) throw new Error('Escribe el saldo real.');
      if (diff === 0) throw new Error('Coincide con el saldo de la app: no hay nada que actualizar.');
      return { type: 'balance', id, sourceId: source, balance: target, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Saldo actualizado.', true)} />
  </Surface>;
}

/** Transferir entre fuentes: sale de una y entra en otra. Mi dinero no cambia. */
export function TransferForm({ sourceId, onCancel, onSaved }: { sourceId?: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const [from, setFrom] = useState(sourceId && state.sources.some(item => item.id === sourceId) ? sourceId : MAIN_SOURCE_ID);
  const [to, setTo] = useState(() => state.sources.find(item => item.id !== from)?.id ?? '');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const nameOf = (id: string) => state.sources.find(item => item.id === id)?.name ?? '';
  const cents = centsOrZero(amount);
  const shownTitle = title || (to ? `Transferencia · ${nameOf(from)} → ${nameOf(to)}` : 'Transferencia');
  if (state.sources.length < 2) return <Surface>
    <Copy>Para transferir necesitas al menos dos fuentes. Crea otra desde Inicio → Fuentes.</Copy>
    <ActionButton label="Volver" onPress={onCancel} />
  </Surface>;
  return <Surface>
    <SourcePicker label="Sale de" value={from} onChange={value => { setFrom(value); if (value === to) setTo(state.sources.find(item => item.id !== value)?.id ?? ''); }} />
    <SourcePicker label="Entra en" value={to} onChange={setTo} exclude={from} />
    <Input label="Importe (USD)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
    <Input label="Título" value={shownTitle} onChangeText={setTitle} />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />
    {cents > 0 && !!to && <Preview>
      <Copy tone="expense">{nameOf(from)}: {formatMoney(sourceBalance(state, from))} → {formatMoney(sourceBalance(state, from) - cents)}</Copy>
      <Copy tone="income">{nameOf(to)}: {formatMoney(sourceBalance(state, to))} → {formatMoney(sourceBalance(state, to) + cents)}</Copy>
      <Copy tone="textSecondary">Mi dinero: sin cambio</Copy>
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (!to) throw new Error('Elige a qué fuente entra.');
      return { type: 'transfer', id, fromSourceId: from, toSourceId: to, amount: parseMoney(amount), title: shownTitle, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Transferencia guardada.', true)} />
  </Surface>;
}

// ───────────── Editar movimiento de Mi dinero ─────────────
const moneyNames = { initial: 'saldo inicial', income: 'ingreso', expense: 'gasto' } as const;
export function EditMoneyForm({ operationId, onCancel, onSaved }: { operationId: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const op = state.operations.find(item => item.id === operationId);
  const [title, setTitle] = useState(op?.title ?? '');
  const [amount, setAmount] = useState(asInput(op?.amount ?? 0));
  const [date, setDate] = useState(op?.effectiveDate ?? today());
  const [detail, setDetail] = useState(op?.detail ?? '');
  const [reason, setReason] = useState('');
  if (!op || !(op.kind === 'initial' || op.kind === 'income' || op.kind === 'expense')) return <Surface><Copy>Este movimiento no se puede editar aquí.</Copy></Surface>;
  const cents = centsOrZero(amount);
  const delta = op.cash === 0 ? 0 : (op.kind === 'expense' ? -1 : 1) * (cents - op.amount);
  return <Surface>
    <Copy variant="secondary" tone="textSecondary">Editando un {moneyNames[op.kind]}{op.cash === 0 ? ' histórico (no cambia el saldo)' : ''}.</Copy>
    <Input label="Título" value={title} onChangeText={setTitle} />
    <Input label="Importe (USD)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline placeholder="Información adicional" />
    <DetailField value={reason} onChange={setReason} label="Motivo del cambio (opcional)" />
    {cents > 0 && cents !== op.amount && delta !== 0 && <Preview>
      <Copy tone={delta > 0 ? 'income' : 'expense'}>Mi dinero: {delta > 0 ? '+' : '−'}{formatMoney(Math.abs(delta))} → {formatMoney(financeTotals(state).current + delta)}</Copy>
    </Preview>}
    <Copy variant="secondary" tone="textSecondary">El historial guarda lo que cambias (antes → después).</Copy>
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => ({ type: 'editMoney', id, operationId: op.id, title, detail,
      amount: parseMoney(amount), effectiveDate: date, reason, recordedAt: new Date().toISOString() }), 'Movimiento actualizado.', false)} />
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
