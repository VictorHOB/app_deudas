import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { sessionId, useFinanceSession } from '@/contexts/finance-session';
import { allocateInOrder, debtTotals, financeTotals, MAIN_SOURCE_ID, openDebtsFor, parseMoney, personTotals, sourceBalance, sourceNameTaken, sourceOf, type Direction, type FinanceAction } from '@/domain/finance';
import { formatMoney, today } from '@/domain/format';
import { FieldLimits } from '@/domain/limits';
import { Border, Radius, Space, surfaceBorder } from '@/constants/visual-tokens';
import { ActionButton, ButtonGrid, Chip, Copy, ErrorText, Help, Input, LinkButton, Receipt, ReceiptLine, Select, StableNote, Surface, ui, useFinanceColors } from './finance-ui';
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

/** «Así queda» con la firma de recibo (igual que en el formulario principal). */
function Preview({ children }: { children: ReactNode }) {
  return <Receipt title="Así queda">{children}</Receipt>;
}

function DetailField({ value, onChange, label = 'Detalle (opcional)' }: { value: string; onChange: (value: string) => void; label?: string }) {
  const [open, setOpen] = useState(!!value);
  return open ? <Input label={label} value={value} onChangeText={onChange} multiline maxLength={FieldLimits.detail} placeholder="Información adicional" />
    : <LinkButton label={`+ Añadir ${label.toLowerCase().replace(' (opcional)', '')}`} onPress={() => setOpen(true)} />;
}

// ───────────── Gasto compartido ─────────────
type Row = { key: number; personId: string; amount: string };

/**
 * Un gasto repartido entre quienes tienen parte en él. Se escribe el total y la parte de cada uno; «Yo» va
 * siempre primero (mi parte puede ser 0). Solo se guarda cuando las partes cubren exactamente el total.
 */
export function SharedExpenseForm({ header, footer, initialPersonId, initialTitle = '', initialAmount = '', onCancel, onSaved }: { header: ReactNode; footer?: ReactNode; initialPersonId?: string; initialTitle?: string; initialAmount?: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const { run, error, saving } = useSubmit(onSaved);
  const [title, setTitle] = useState(initialTitle);
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const [total, setTotal] = useState(initialAmount);
  const [mine, setMine] = useState('');
  const [payer, setPayer] = useState<'me' | 'other'>('me');
  const [payerId, setPayerId] = useState('');
  const [withCash, setWithCash] = useState(true);
  const [source, setSource] = useState(MAIN_SOURCE_ID);
  const nextKey = useRef(2);
  const [rows, setRows] = useState<Row[]>([{ key: 1, personId: initialPersonId ?? '', amount: '' }]);

  const myShare = centsOrZero(mine);
  const parts = rows.map(row => ({ ...row, cents: centsOrZero(row.amount) }));
  const othersSum = parts.reduce((sum, row) => sum + row.cents, 0);
  const totalCents = centsOrZero(total);
  const remaining = totalCents - myShare - othersSum;
  const payerName = state.people.find(person => person.id === payerId)?.name ?? '';
  const payerShare = payer === 'other' ? parts.find(row => row.personId === payerId)?.cents ?? 0 : 0;
  const owedToMe = othersSum - payerShare;
  const debtors = parts.filter(row => row.personId && row.cents && row.personId !== (payer === 'other' ? payerId : '')).length;
  const moves = payer === 'me' && withCash;
  const update = (key: number, patch: Partial<Row>) => setRows(list => list.map(row => row.key === key ? { ...row, ...patch } : row));

  function save() {
    void run(id => {
      if (payer === 'other' && !payerId) throw new Error('Elige la persona que pagó.');
      // Una fila vacía (sin persona ni importe) se ignora.
      const filled = parts.filter(row => row.personId || row.cents);
      if (filled.some(row => !row.personId)) throw new Error('Elige la persona de cada parte.');
      if (filled.some(row => !row.cents)) throw new Error('Escribe la parte de cada persona, o quítala del reparto.');
      if (!filled.length) throw new Error('Añade al menos una persona con su parte: si no, no es un gasto compartido.');
      if (!totalCents) throw new Error('Escribe el total del gasto.');
      if (remaining > 0) throw new Error(`Falta repartir ${formatMoney(remaining)}: las partes deben cubrir todo el gasto.`);
      if (remaining < 0) throw new Error(`Las partes superan el total en ${formatMoney(-remaining)}.`);
      return { type: 'shared', id, title, detail, effectiveDate: date, recordedAt: new Date().toISOString(),
        payer: payer === 'me' ? 'me' : payerId, sourceId: payer === 'me' ? source : undefined, myShare, withCash: payer === 'me' ? withCash : undefined,
        shares: filled.map(row => ({ personId: row.personId, amount: row.cents })) };
    }, 'Gasto compartido guardado.', true);
  }

  return <Surface>
    {header}
    <Input label="Total del gasto (USD)" value={total} onChangeText={setTotal} money placeholder="0,00" />
    <Input label="Título" value={title} onChangeText={setTitle} maxLength={FieldLimits.title} placeholder="Ej.: Cena de cumpleaños" />

    <Copy variant="label" tone="textSecondary">¿Quién pagó?</Copy>
    <ButtonGrid columns={2}>
      <Chip label="Yo" selected={payer === 'me'} onPress={() => setPayer('me')} />
      <Chip label="Otra persona" selected={payer === 'other'} onPress={() => setPayer('other')} />
    </ButtonGrid>
    {payer === 'other' && <>
      <Select label="Persona que pagó" value={payerId} onChange={setPayerId}
        options={[{ value: '', label: 'Elige quién pagó' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />
      <Copy variant="secondary" tone="textSecondary">También si usé su tarjeta o su dinero: le quedaré debiendo a esa persona y Mi dinero no cambia.</Copy>
    </>}

    <View style={[styles.section, { borderTopColor: surfaceBorder(colors) }]}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Copy variant="label" tone="textSecondary">Reparto</Copy>
        <Help>Reparte el total entre los que tienen parte en el gasto, incluida la mía: se guarda cuando las partes suman el total. Si no tengo parte (solo pagué y luego me devuelven), dejo mi parte en 0. Ejemplo: una cena de $60 donde Ana, Luis y yo ponemos $20 cada uno.</Help>
      </View>
      <View style={[ui.row, { flexWrap: 'nowrap', alignItems: 'flex-end' }]}>
        <View style={[ui.grow, { paddingBottom: Space.sm }]}><Copy variant="cardTitle">Yo</Copy></View>
        <View style={{ width: 110 }}><Input label="Mi parte" value={mine} onChangeText={setMine} money placeholder="0" /></View>
        <View style={styles.removeSlot} />
      </View>
      {rows.map(row => {
        const taken = new Set(rows.filter(other => other.key !== row.key).map(other => other.personId));
        return <View key={row.key} style={[ui.row, { flexWrap: 'nowrap', alignItems: 'flex-end' }]}>
          <View style={ui.grow}><Select label="Persona" value={row.personId} onChange={value => update(row.key, { personId: value })}
            options={[{ value: '', label: 'Elige una persona' }, ...state.people.filter(person => !taken.has(person.id)).map(person => ({ value: person.id, label: person.name }))]} /></View>
          <View style={{ width: 110 }}><Input label="Su parte" value={row.amount} onChangeText={text => update(row.key, { amount: text })} money placeholder="0" /></View>
          <View style={styles.removeSlot}>{rows.length > 1 && <LinkButton label="✕" accessibilityLabel={`Quitar ${state.people.find(person => person.id === row.personId)?.name ?? 'esta fila'} del reparto`}
            onPress={() => setRows(list => list.filter(item => item.key !== row.key))} />}</View>
        </View>;
      })}
      <LinkButton icon="personAdd" label="Añadir persona" onPress={() => setRows(list => [...list, { key: nextKey.current++, personId: '', amount: '' }])} />
      {/* Una sola fila de altura fija: al escribir las partes, nada de lo de abajo cambia de sitio. */}
      <View style={styles.statusRow}>
        <View style={ui.grow}><Copy variant="secondary" tone={!totalCents ? 'textSecondary' : remaining === 0 ? 'income' : 'danger'}>
          {!totalCents ? 'Escribe el total para repartirlo.' : remaining === 0 ? `✓ Repartido todo el gasto (${formatMoney(totalCents)})`
            : remaining > 0 ? `Falta repartir ${formatMoney(remaining)}` : `Las partes superan el total en ${formatMoney(-remaining)}`}</Copy></View>
        {totalCents > 0 && remaining > 0 && <LinkButton label="Ponerlo en mi parte" onPress={() => setMine(asInput(myShare + remaining))} />}
      </View>
    </View>

    {payer === 'me' && <>
      <Copy variant="label" tone="textSecondary">¿Salió de mi dinero?</Copy>
      <ButtonGrid columns={2}>
        <Chip label="Sí, lo pagué" selected={withCash} onPress={() => setWithCash(true)} />
        <Chip label="No · en especie o histórico" selected={!withCash} onPress={() => setWithCash(false)} />
      </ButtonGrid>
      <StableNote index={withCash ? 0 : 1} texts={['El total sale de Mi dinero; lo que me deben queda pendiente.',
        'Mi dinero no cambia: por ejemplo, lo pagué hace tiempo y ya está descontado de mi saldo. Lo que me deben queda pendiente igual.']} />
      <SourcePicker label={withCash ? 'Sale de' : 'Fuente'} value={source} onChange={setSource} />
    </>}

    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />

    {<Preview>
      {moves
        ? <ReceiptLine label="Mi dinero" tone="expense" value={`−${formatMoney(totalCents)} → ${formatMoney(financeTotals(state).current - totalCents)}`} />
        : <ReceiptLine label="Mi dinero" tone="textSecondary" value="sin cambio" />}
      {payer === 'other' && !!payerName && <ReceiptLine label={`Le deberé a ${payerName}`} value={formatMoney(totalCents - payerShare)} />}
      <Copy>Me deberán: {formatMoney(owedToMe)}{owedToMe > 0 ? ` (${debtors} ${debtors === 1 ? 'persona' : 'personas'})` : ''}</Copy>
      {payer === 'me'
        ? <StableNote tone="textSecondary" index={withCash ? 0 : 1} texts={[`Mi parte (${formatMoney(myShare)}) queda como gasto mío.`, `Mi parte (${formatMoney(myShare)}) queda anotada como gasto histórico.`]} />
        : <Copy variant="secondary" tone="textSecondary">Mi parte ({formatMoney(myShare)}) va incluida en lo que le debo a {payerName || 'quien pagó'}.</Copy>}
    </Preview>}
    {footer}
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
 * Cruza lo que una persona me debe con lo que le debo, sin mover dinero.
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
    <Copy>Para cruzar cuentas, {person.name} tiene que deberme algo y yo deberle algo. Ahora mismo solo hay deudas en un sentido.</Copy>
    <ActionButton label="Volver" onPress={onCancel} />
  </Surface>;

  return <Surface>
    <View style={[ui.row, { justifyContent: 'space-between' }]}>
      <Copy variant="secondary">{person.name} me debe {formatMoney(totals.receivable)} y yo le debo {formatMoney(totals.payable)}.</Copy>
      <Help>Descuenta lo que me debe de lo que le debo, sin mover dinero. Ejemplo: si Ana me debe $20 y yo le debo $5, al cruzar cuentas mi deuda queda saldada y Ana pasa a deberme $15. Toca las deudas en el orden en que quieres saldarlas (1º, 2º…): las primeras se saldan completas y la última recibe lo que sobra. Toca otra vez una deuda para quitarla.</Help>
    </View>
    <View style={[styles.section, { borderTopColor: surfaceBorder(colors) }]}>
      <OrderPicker label="Le debo" direction="payable" personId={personId} order={payableOrder} onChange={setPayableOrder} allocated={allocated} />
    </View>
    <View style={[styles.section, { borderTopColor: surfaceBorder(colors) }]}>
      <OrderPicker label="Me debe" direction="receivable" personId={personId} order={receivableOrder} onChange={setReceivableOrder} allocated={allocated} />
    </View>
    <Copy variant="cardTitle">Se cruza: {formatMoney(amount)}</Copy>
    <Input label="Título" value={title} onChangeText={setTitle} maxLength={FieldLimits.title} />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />
    {amount > 0 && <Preview>
      <ReceiptLine label="Mi dinero" tone="textSecondary" value="sin cambio" />
      <ReceiptLine label="Me deberá" value={formatMoney(totals.receivable - amount)} />
      <ReceiptLine label="Le deberé" value={formatMoney(totals.payable - amount)} />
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
    <Input label="Nombre de la fuente" value={name} onChangeText={setName} autoCapitalize="words" maxLength={FieldLimits.sourceName} placeholder="Ej.: Banco, Efectivo, Caja chica" />
    {taken && <Copy variant="secondary" tone="danger">Ya hay una fuente con ese nombre.</Copy>}
    <Help>Una fuente es un lugar donde tienes dinero: una cuenta de banco, la cartera o una caja chica. Mi dinero es la suma de todas. Ejemplo: Banco $300 y Efectivo $50 dan Mi dinero $350.</Help>
    {editing?.main && <Copy variant="secondary" tone="textSecondary">Es la fuente principal: se le puede cambiar el nombre, pero no eliminarla.</Copy>}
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
export function BalanceForm({ header, sourceId, fixed = false, onCancel, onSaved }: { header?: ReactNode; sourceId?: string; fixed?: boolean; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const [source, setSource] = useState(sourceId && state.sources.some(item => item.id === sourceId) ? sourceId : MAIN_SOURCE_ID);
  const [real, setReal] = useState('');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const current = sourceBalance(state, source);
  const name = state.sources.find(item => item.id === source)?.name ?? '';
  // El saldo real puede ser 0 («0», «0,00»): se lee aparte de los importes, que deben ser mayores que cero.
  const target = (() => { try { return parseMoney(real, true); } catch { return null; } })();
  const typed = target !== null;
  const diff = target !== null ? target - current : 0;
  return <Surface>
    {header}
    {!fixed && <SourcePicker value={source} onChange={setSource} />}
    <Copy variant="secondary">Según la app, {name} tiene {formatMoney(current)}. Escribe el saldo real (lo que dice tu banco o lo que cuentas en efectivo). La diferencia se registra sola, así no tienes que anotar cada gasto pequeño.</Copy>
    <Copy variant="secondary" tone="accent">Consejo: primero corrige o anula los registros equivocados y actualiza al final. Si actualizas antes, esa corrección se contaría dos veces.</Copy>
    <Input label="Saldo real (USD)" value={real} onChangeText={setReal} money placeholder="0,00" />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />
    <Preview>
      <Copy tone={typed && diff === 0 ? 'textSecondary' : 'text'}>{!typed ? 'Escribe el saldo real para ver la diferencia.' : diff === 0 ? 'Coincide: no hay nada que actualizar.' : `Actualización de saldo a ${formatMoney(target ?? 0)}`}</Copy>
      <Copy tone={!typed || diff === 0 ? 'textSecondary' : diff > 0 ? 'income' : 'expense'}>{typed && diff !== 0 ? `${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff))} · ` : ''}{name}: {formatMoney(current)} → {target !== null ? formatMoney(target) : '…'}</Copy>
    </Preview>
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (real.trim() === '') throw new Error('Escribe el saldo real.');
      const balance = parseMoney(real, true);
      if (diff === 0) throw new Error('Coincide con el saldo de la app: no hay nada que actualizar.');
      return { type: 'balance', id, sourceId: source, balance, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Saldo actualizado.', true)} />
  </Surface>;
}

/** Transferir entre fuentes: sale de una y entra en otra. Mi dinero no cambia. */
export function TransferForm({ header, sourceId, initialAmount = '', initialTitle = '', onCancel, onSaved }: { header?: ReactNode; sourceId?: string; initialAmount?: string; initialTitle?: string; onCancel: () => void; onSaved: Saved }) {
  const { state } = useFinanceSession();
  const { run, error, saving } = useSubmit(onSaved);
  const [from, setFrom] = useState(sourceId && state.sources.some(item => item.id === sourceId) ? sourceId : MAIN_SOURCE_ID);
  const [to, setTo] = useState(() => state.sources.find(item => item.id !== from)?.id ?? '');
  const [amount, setAmount] = useState(initialAmount);
  const [title, setTitle] = useState(initialTitle);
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
    {header}
    <SourcePicker label="Sale de" value={from} onChange={value => { setFrom(value); if (value === to) setTo(state.sources.find(item => item.id !== value)?.id ?? ''); }} />
    <SourcePicker label="Entra en" value={to} onChange={setTo} exclude={from} />
    <Input label="Importe (USD)" value={amount} onChangeText={setAmount} money placeholder="0,00" />
    <Input label="Título" value={shownTitle} onChangeText={setTitle} maxLength={FieldLimits.title} />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <DetailField value={detail} onChange={setDetail} />
    {!!to && <Preview>
      <ReceiptLine label={nameOf(from)} tone="expense" value={`${formatMoney(sourceBalance(state, from))} → ${formatMoney(sourceBalance(state, from) - cents)}`} />
      <ReceiptLine label={nameOf(to)} tone="income" value={`${formatMoney(sourceBalance(state, to))} → ${formatMoney(sourceBalance(state, to) + cents)}`} />
      <ReceiptLine label="Mi dinero" tone="textSecondary" value="sin cambio" />
    </Preview>}
    <Footer saving={saving} error={error} onCancel={onCancel} onSave={() => void run(id => {
      if (!to) throw new Error('Elige a qué fuente entra.');
      return { type: 'transfer', id, fromSourceId: from, toSourceId: to, amount: parseMoney(amount), title: shownTitle, detail, effectiveDate: date, recordedAt: new Date().toISOString() };
    }, 'Transferencia guardada.', true)} />
  </Surface>;
}

// ───────────── Editar movimiento de Mi dinero ─────────────
const moneyNames = { initial: 'el saldo inicial', income: 'una entrada', expense: 'una salida' } as const;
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
    <Copy variant="secondary" tone="textSecondary">Editando {moneyNames[op.kind]}{op.cash === 0 ? ' histórica (no cambia el saldo)' : ''}.</Copy>
    <Input label="Título" value={title} onChangeText={setTitle} maxLength={FieldLimits.title} />
    <Input label="Importe (USD)" value={amount} onChangeText={setAmount} money placeholder="0,00" />
    <DateField label="Fecha" value={date} onChange={setDate} />
    <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline maxLength={FieldLimits.detail} placeholder="Información adicional" />
    <DetailField value={reason} onChange={setReason} label="Motivo del cambio (opcional)" />
    {cents > 0 && cents !== op.amount && delta !== 0 && <Preview>
      <ReceiptLine label="Mi dinero" tone={delta > 0 ? 'income' : 'expense'} value={`${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta))} → ${formatMoney(financeTotals(state).current + delta)}`} />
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
    <Input label="Título" value={title} onChangeText={setTitle} maxLength={FieldLimits.title} />
    <Input label="Importe inicial (USD)" value={amount} onChangeText={setAmount} money placeholder="0,00"
      hint={totals.closed > 0 ? `Ya ${receivable ? 'cobrado' : 'pagado'} o perdonado: ${formatMoney(totals.closed)}. No puede quedar por debajo.` : undefined} />
    <DateField label="Fecha en que empezó" value={date} onChange={setDate} />
    <DateField label="Vence (opcional)" value={due} onChange={setDue} optional />
    <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline maxLength={FieldLimits.detail} placeholder="Información adicional" />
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
  removeSlot: { width: 40, alignItems: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  box: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.xs },
  section: { borderTopWidth: Border.regular, paddingTop: Space.sm, gap: Space.xs },
} as const;
