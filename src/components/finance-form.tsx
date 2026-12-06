import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFinanceSession, sessionId } from '@/contexts/finance-session';
import { allocateInOrder, debtTotals, financeTotals, isAdjustment, MAIN_SOURCE_ID, openDebtsFor, parseMoney, sourceBalance, suggestAllocation, transferParts, type Direction, type FinanceAction, type Origin } from '@/domain/finance';
import { formatMoney, today } from '@/domain/format';
import { FieldLimits } from '@/domain/limits';
import { Border, Radius, Space, surfaceBorder } from '@/constants/visual-tokens';
import { ActionButton, ButtonGrid, Chip, Copy, ErrorText, Help, Inactive, Input, LinkButton, Select, StableNote, Surface, Toggle, ui, useFinanceColors } from './finance-ui';
import { DateField } from './date-field';
import { BalanceForm, SharedExpenseForm, SourcePicker, TransferForm } from './finance-forms-extra';
import type { IconName } from './icon';
import { IntentGrid, intentIcons, intentsFor, PersonCard, SourceCard, type Intent, type Scope } from './record-context';

export type FormTarget = {
  kind: 'person' | 'editPerson' | 'record' | 'income' | 'expense' | 'debt' | 'payment-in' | 'payment-out' | 'shared' | 'settle' | 'increase' | 'forgive' | 'correct' | 'reopen' | 'offset' | 'editDebt' | 'editMoney'
    | 'source' | 'editSource' | 'balance' | 'transfer';
  personId?: string; debtId?: string; operationId?: string; sourceId?: string;
};
type RecordType = 'money' | 'debt' | 'payment' | 'shared';
const recordKinds: FormTarget['kind'][] = ['record', 'income', 'expense', 'balance', 'transfer', 'debt', 'payment-in', 'payment-out', 'shared'];
const moneyKinds: FormTarget['kind'][] = ['record', 'income', 'expense', 'balance', 'transfer'];
const intentOf = (kind: FormTarget['kind']): Intent => kind === 'income' ? 'income' : kind === 'balance' ? 'balance' : kind === 'transfer' ? 'transfer'
  : kind === 'debt' ? 'debt' : kind === 'payment-in' ? 'collect' : kind === 'payment-out' ? 'pay' : kind === 'shared' ? 'shared' : 'expense';
const scopeOf = (kind: FormTarget['kind']): Scope => moneyKinds.includes(kind) ? 'money' : 'person';
/** ¿Se movió dinero al crear la deuda? loan = presté / me prestaron; none = ya existía o a crédito; settled = ya saldada antes. */


const centsOrZero = (value: string) => { try { return parseMoney(value); } catch { return 0; } };
const asInput = (cents: number) => (cents ? String(cents / 100).replace('.', ',') : '');

/**
 * Formulario de registro. Desde Inicio, Movimientos o una fuente solo ofrece dinero (Entrada, Salida, Actualizar
 * saldo, Transferir); desde Personas o una persona, deudas (Nueva deuda, Cobro, Pago, Gasto compartido).
 * El título de la pantalla sigue a la opción elegida (onTitle).
 */
export function FinanceForm({ target, onCancel, onSaved, onTitle }: { target: FormTarget; onCancel: () => void; onSaved: (message: string, createdPersonId?: string, undoCommand?: string) => void; onTitle?: (title: string, icon: IconName) => void }) {
  const { state, commit } = useFinanceSession();
  const colors = useFinanceColors();
  const isRecord = recordKinds.includes(target.kind);
  const debt = state.debts.find(item => item.id === target.debtId);
  const totals = debt ? debtTotals(state, debt.id) : undefined;
  const opening = state.operations.find(op => op.debtId === debt?.id && op.kind === 'opening');

  // Qué se registra (una sola fila de opciones) y en qué ámbito: dinero (Inicio, fuente) o con una persona.
  const [intent, setIntent] = useState<Intent>(intentOf(target.kind));
  const [scope, setScope] = useState<Scope>(scopeOf(target.kind));
  const fixedSource = scope === 'money' && !!target.sourceId && state.sources.some(item => item.id === target.sourceId) ? target.sourceId : undefined;
  const fixedPerson = scope === 'person' && !!target.personId && state.people.some(item => item.id === target.personId) ? target.personId : undefined;
  const type: RecordType = intent === 'income' || intent === 'expense' ? 'money' : intent === 'debt' ? 'debt' : intent === 'shared' ? 'shared' : 'payment';
  const moneyKind = intent === 'income' ? 'income' : 'expense';
  // Cobro o pago: ¿entró o salió dinero ahora? No = en especie (un objeto, un favor) o un pago histórico ya incluido en mi saldo.
  // En Mi dinero, No = histórico: queda anotado en la fuente sin cambiar su saldo.
  const [withCash, setWithCash] = useState(true);
  const [source, setSource] = useState(fixedSource ?? MAIN_SOURCE_ID);
  const [debtSide, setDebtSide] = useState<Direction>('receivable');
  const direction: Direction = intent === 'collect' ? 'receivable' : intent === 'pay' ? 'payable' : debtSide;
  // Nueva deuda, dos preguntas independientes: ¿salió/entró dinero al crearla? y ¿ya se pagó? (el pago, siempre con dinero).
  const [moneyOut, setMoneyOut] = useState(false);
  const [paid, setPaid] = useState(false);
  const [paidOn, setPaidOn] = useState('');
  const [personId, setPersonId] = useState(target.personId ?? '');
  const [newPerson, setNewPerson] = useState(false);
  const editing = target.kind === 'editPerson' ? state.people.find(person => person.id === target.personId) : undefined;
  const [name, setName] = useState(editing?.name ?? '');
  const [title, setTitle] = useState(target.kind === 'settle' ? (debt?.direction === 'receivable' ? 'Abono recibido' : 'Pago parcial')
    : target.kind === 'increase' || target.kind === 'reopen' ? 'Ampliación de deuda' : target.kind === 'forgive' ? 'Deuda perdonada' : target.kind === 'correct' ? 'Corrección del importe' : '');
  const [titleEdited, setTitleEdited] = useState(false);
  const [detail, setDetail] = useState(editing?.detail ?? '');
  // El detalle es opcional en la mayoría de registros: queda plegado hasta que se pide.
  const detailRequired = target.kind === 'increase' || target.kind === 'reopen' || target.kind === 'forgive' || target.kind === 'correct';
  const [showDetail, setShowDetail] = useState(detailRequired);
  const [amount, setAmount] = useState(target.kind === 'correct' && opening ? asInput(opening.amount) : '');
  const [date, setDate] = useState(today);
  const [due, setDue] = useState('');
  const [origin, setOrigin] = useState<Origin>('previous');
  const [mandatory, setMandatory] = useState(false);
  // Reparto del pago: importes por deuda; manual = el usuario editó alguno.
  const [split, setSplit] = useState<Record<string, string>>({});
  const [manualSplit, setManualSplit] = useState(false);
  // Orden elegido tocando las deudas: se saldan en ese orden; la última recibe lo que sobra.
  const [order, setOrder] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const commandRef = useRef<string | null>(null);
  const done = useRef(false);

  const cents = centsOrZero(amount);
  const payablePeople = (dir: Direction) => state.people.filter(person => openDebtsFor(state, person.id, dir).length > 0);
  const paymentDebts = type === 'payment' && personId ? openDebtsFor(state, personId, direction) : [];
  const owed = paymentDebts.reduce((sum, item) => sum + debtTotals(state, item.id).pending, 0);
  const suggestion = type === 'payment' && personId ? suggestAllocation(state, personId, direction, cents, `${titleEdited ? title : ''} ${detail}`) : { allocations: [], leftover: 0 };
  const ordered = order.length ? allocateInOrder(state, order.filter(id => paymentDebts.some(item => item.id === id)), cents).allocations : null;
  const allocation = paymentDebts.map(item => ({ debtId: item.id, amount: manualSplit ? centsOrZero(split[item.id] ?? '')
    : (ordered ?? suggestion.allocations).find(entry => entry.debtId === item.id)?.amount ?? 0 }));
  const allocated = allocation.reduce((sum, item) => sum + item.amount, 0);
  const personName = state.people.find(person => person.id === personId)?.name ?? '';
  const defaultTitle = type === 'payment' && personName ? `${direction === 'receivable' ? 'Cobro' : 'Pago'}${withCash ? '' : ' sin dinero'} · ${personName}` : '';
  // En una deuda concreta, el título por defecto también indica si no se movió dinero.
  const settleTitle = debt ? (debt.direction === 'receivable' ? withCash ? 'Abono recibido' : 'Cobro sin dinero' : withCash ? 'Pago parcial' : 'Pago sin dinero') : '';
  const effectiveTitle = isRecord && type === 'payment' && !titleEdited ? defaultTitle : target.kind === 'settle' && !titleEdited ? settleTitle : title;

  function chooseIntent(next: Intent) {
    setIntent(next); setError(''); setManualSplit(false); setOrder([]);
    // «No» de una opción no se arrastra a otra (histórico ≠ en especie).
    setWithCash(true);
    // Cobro o pago: la persona elegida debe tener deudas abiertas en ese sentido.
    const nextDirection: Direction | null = next === 'collect' ? 'receivable' : next === 'pay' ? 'payable' : null;
    if (!fixedPerson && nextDirection && personId && openDebtsFor(state, personId, nextDirection).length === 0) setPersonId('');
  }
  // Inicio → «¿Es con una persona?»: pasa a las opciones de deudas conservando título, importe y fecha.
  function chooseScope(next: Scope) {
    setScope(next); chooseIntent(next === 'person' ? 'debt' : 'expense');
  }

  const sourceName = state.sources.find(item => item.id === source)?.name ?? '';
  const screenTitle = intent === 'income' ? `Entrada · ${sourceName}` : intent === 'expense' ? `Salida · ${sourceName}` : intent === 'balance' ? 'Actualizar saldo'
    : intent === 'transfer' ? 'Transferir' : intent === 'shared' ? 'Gasto compartido'
    : intent === 'debt' ? (personName && !newPerson ? `Nueva deuda con ${personName}` : 'Nueva deuda')
    : intent === 'collect' ? (personName ? `Cobro de ${personName}` : 'Cobro') : (personName ? `Pago a ${personName}` : 'Pago');
  // El icono del título es el de la opción elegida (el mismo de su botón).
  useEffect(() => { if (isRecord) onTitle?.(screenTitle, intentIcons[intent]); }, [isRecord, onTitle, screenTitle, intent]);

  async function submit() {
    if (done.current || submitting.current) return;
    submitting.current = true; setSaving(true); setError('');
    commandRef.current ??= sessionId();
    const id = commandRef.current;
    try {
      let action: FinanceAction;
      let message = 'Guardado.';
      if (target.kind === 'person') { action = { type: 'person', id, name, detail }; message = 'Persona guardada.'; }
      else if (target.kind === 'editPerson') {
        if (!editing) throw new Error('No se encuentra la persona.');
        action = { type: 'editPerson', id, personId: editing.id, name, detail }; message = 'Persona actualizada.';
      }
      else if (isRecord && type === 'payment') {
        if (!personId) throw new Error('Elige la persona.');
        if (cents <= 0) throw new Error('Escribe el importe recibido o pagado.');
        if (cents > owed) throw new Error(`El importe supera todo lo que ${direction === 'receivable' ? 'me debe' : 'le debo'} (${formatMoney(owed)}).`);
        if (allocated !== cents) throw new Error(`El reparto suma ${formatMoney(allocated)} y el importe es ${formatMoney(cents)}. Ajusta los importes.`);
        action = { type: 'payment', id, personId, direction, title: effectiveTitle, detail, allocations: allocation.filter(item => item.amount > 0),
          effectiveDate: date, recordedAt: new Date().toISOString(), withCash, sourceId: source };
        message = direction === 'receivable' ? 'Cobro guardado.' : 'Pago guardado.';
      } else {
        const value = parseMoney(amount);
        const stamp = { id, effectiveDate: date, recordedAt: new Date().toISOString(), amount: value, title: effectiveTitle, detail, sourceId: source };
        if (isRecord && type === 'money') action = { ...stamp, type: 'record', kind: moneyKind, origin: 'previous', mandatory: false, withCash };
        else if (isRecord) action = { ...stamp, type: 'record', kind: direction,
          personId: newPerson ? undefined : personId || undefined, newPerson: newPerson ? { name, detail: '' } : undefined,
          origin: moneyOut ? 'money' : 'previous', closure: paid ? 'cash' : undefined, closedOn: paid ? paidOn || date : undefined,
          mandatory: direction === 'payable' && !paid && mandatory, dueDate: paid ? undefined : due || undefined };
        else {
          if (!debt) throw new Error('No se encuentra la deuda.');
          action = { ...stamp, type: 'operate', debtId: debt.id, kind: target.kind === 'reopen' ? 'increase' : target.kind as 'settle' | 'increase' | 'forgive' | 'correct',
            origin, reopen: target.kind === 'reopen', withCash: target.kind === 'settle' ? withCash : undefined };
        }
      }
      const failure = await commit(action);
      if (failure) { setError(failure); return; }
      done.current = true;
      const undoable = action.type === 'record' || action.type === 'payment' || (action.type === 'operate' && action.kind !== 'correct');
      onSaved(message, action.type === 'person' ? `person-${action.id}` : action.type === 'record' && action.newPerson ? `person-${action.id}` : undefined,
        undoable ? action.id : undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Revisa los datos.');
    } finally {
      submitting.current = false; setSaving(false);
    }
  }

  // Vista previa del efecto.
  const effectDirection = debt?.direction ?? direction;
  const cash = isRecord
    ? type === 'money' ? (!withCash ? 0 : moneyKind === 'expense' ? -cents : cents)
      : type === 'payment' ? (!withCash ? 0 : direction === 'receivable' ? allocated : -allocated)
      : (moneyOut ? (direction === 'receivable' ? -cents : cents) : 0) + (paid ? (direction === 'receivable' ? cents : -cents) : 0)
    : target.kind === 'settle' ? (!withCash ? 0 : effectDirection === 'receivable' ? cents : -cents)
    : (target.kind === 'increase' || target.kind === 'reopen') && origin === 'money' ? (effectDirection === 'receivable' ? -cents : cents)
    : target.kind === 'correct' && opening?.origin === 'money' ? (effectDirection === 'receivable' ? -1 : 1) * (cents - opening.amount) : 0;
  const after = totals ? target.kind === 'settle' || target.kind === 'forgive' ? totals.pending - cents
    : target.kind === 'correct' ? totals.pending + cents - (opening?.amount ?? 0) : totals.pending + cents : null;
  const expanding = target.kind === 'increase' || target.kind === 'reopen';
  // Sugerencias de título: gastos o ingresos anteriores, sin transferencias ni actualizaciones de saldo.
  const hints = isRecord && type === 'money' ? [...new Set(state.operations.filter(op => op.kind === moneyKind && !op.voided && transferParts(state, op).length === 0
    && !isAdjustment(op)).map(op => op.title))].slice(0, 3)
    : isRecord && type === 'debt' ? [...new Set(state.debts.map(item => item.title))].slice(0, 3) : [];

  // Cabecera: la de la ficha de donde vienes (fuente o persona) con las opciones donde estaban sus botones.
  const grid = <IntentGrid intents={intentsFor(scope)} value={intent} onChange={chooseIntent} sourceCount={state.sources.length} />;
  const header = fixedSource ? <SourceCard sourceId={fixedSource}>{grid}</SourceCard> : fixedPerson ? <PersonCard personId={fixedPerson}>{grid}</PersonCard> : grid;
  const fromHome = scopeOf(target.kind) === 'money' && !target.sourceId;
  const scopeLink = fromHome && <LinkButton label={scope === 'money' ? '¿Es con una persona? Deuda · Cobro · Pago · Gasto compartido →' : '← Solo Mi dinero: entrada o salida'}
    onPress={() => chooseScope(scope === 'money' ? 'person' : 'money')} />;
  const keptTitle = titleEdited ? title : '';
  if (isRecord && intent === 'shared') return <SharedExpenseForm header={header} footer={scopeLink} initialPersonId={fixedPerson} initialTitle={keptTitle} initialAmount={amount} onCancel={onCancel} onSaved={onSaved} />;
  if (isRecord && intent === 'transfer') return <TransferForm header={header} sourceId={source} initialAmount={amount} initialTitle={keptTitle} onCancel={onCancel} onSaved={onSaved} />;
  if (isRecord && intent === 'balance') return <BalanceForm header={header} sourceId={source} fixed={!!fixedSource} onCancel={onCancel} onSaved={onSaved} />;

  const noDebts = isRecord && type === 'payment' && (fixedPerson ? openDebtsFor(state, fixedPerson, direction).length === 0 : payablePeople(direction).length === 0);
  if (noDebts) return <Surface>
    {header}
    <Copy tone="textSecondary">{fixedPerson ? (direction === 'receivable' ? `${personName} no me debe nada.` : `No le debo nada a ${personName}.`)
      : direction === 'receivable' ? 'Nadie me debe nada.' : 'No le debo nada a nadie.'}</Copy>
    <LinkButton label="Registrar una deuda nueva →" onPress={() => chooseIntent('debt')} />
    {scopeLink}
    <ActionButton label="Volver" onPress={onCancel} />
  </Surface>;

  return <Surface>
    {!!debt && <View style={[styles.context, { borderColor: surfaceBorder(colors) }]}>
      <Copy variant="cardTitle">{debt.title}</Copy>
      <Copy variant="secondary" tone="textSecondary">{state.people.find(person => person.id === debt.personId)?.name ?? 'Sin persona'} · Falta {formatMoney(totals!.pending)}</Copy>
    </View>}

    {target.kind === 'person' || target.kind === 'editPerson' ? <>
      <Input label="Nombre de la persona o empresa" value={name} onChangeText={setName} autoCapitalize="words" maxLength={FieldLimits.personName} />
      <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline maxLength={FieldLimits.personDetail} placeholder="Una referencia para reconocerla" />
      <Help>Puedes tener dos personas con el mismo nombre: cada una conserva su propio historial.</Help>
    </> : <>
      {isRecord && <>
        {header}
        {type === 'debt' && <>
          <Copy variant="label" tone="textSecondary">¿Quién debe?</Copy>
          <ButtonGrid columns={2}>
            <Chip label="Me debe" selected={debtSide === 'receivable'} onPress={() => setDebtSide('receivable')} />
            <Chip label="Le debo" selected={debtSide === 'payable'} onPress={() => setDebtSide('payable')} />
          </ButtonGrid>
        </>}
        {type === 'payment' && !fixedPerson && <Select label="Persona" value={payablePeople(direction).some(person => person.id === personId) ? personId : ''} onChange={value => { setPersonId(value); setManualSplit(false); setOrder([]); }}
          options={[{ value: '', label: 'Elige una persona' }, ...payablePeople(direction).map(person => ({ value: person.id, label: person.name }))]} />}
        {type === 'debt' && !fixedPerson && <>
          {newPerson ? <Input label="Nombre de la nueva persona" value={name} onChangeText={setName} autoCapitalize="words" maxLength={FieldLimits.personName} />
            : <Select label="Persona" value={personId} onChange={setPersonId}
              options={[{ value: '', label: 'Sin persona' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />}
          <LinkButton label={newPerson ? 'Elegir una persona existente' : '+ Crear persona nueva aquí'} onPress={() => { setNewPerson(value => !value); setName(''); }} />
        </>}
      </>}

      <Input label={target.kind === 'correct' ? 'Importe correcto (USD)' : type === 'payment' && isRecord ? (direction === 'receivable' ? 'Importe recibido (USD)' : 'Importe pagado (USD)') : 'Importe (USD)'}
        value={amount} onChangeText={value => { setAmount(value); setManualSplit(false); }} money placeholder="0,00" hint="Ejemplo: 25 o 25,50" />
      {target.kind === 'settle' && <LinkButton icon={debt?.direction === 'payable' ? 'pay' : 'collect'} label={`Todo lo que falta: ${formatMoney(totals!.pending)}`} onPress={() => setAmount(asInput(totals!.pending))} />}
      {isRecord && type === 'payment' && owed > 0 && <LinkButton icon={direction === 'receivable' ? 'collect' : 'pay'} label={`Todo lo que ${direction === 'receivable' ? 'me debe' : 'le debo'}: ${formatMoney(owed)}`} onPress={() => { setAmount(asInput(owed)); setManualSplit(false); }} />}
      <Input label={target.kind === 'correct' ? 'Motivo corto de la corrección' : 'Título'} value={effectiveTitle}
        onChangeText={value => { setTitle(value); setTitleEdited(true); }} maxLength={FieldLimits.title} placeholder="Un nombre breve para reconocerlo" />
      {/* Sugerencias de título: el espacio queda reservado aunque no haya, para que al cambiar Entrada/Salida nada salte. */}
      {isRecord && (type === 'money' || type === 'debt') && <View style={[ui.row, { minHeight: 32 }]}>{hints.map(hint => <LinkButton key={hint} label={hint} onPress={() => { setTitle(hint); setTitleEdited(true); }} />)}</View>}

      {/* Sin caja propia (auditoría unslop 06/12): una línea fina la separa de lo de arriba. */}
      {isRecord && type === 'payment' && paymentDebts.length > 0 && <View style={[styles.section, { borderTopColor: surfaceBorder(colors) }]}>
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          <Copy variant="label" tone="textSecondary">Cómo se reparte entre sus deudas</Copy>
          {(manualSplit || order.length > 0) && <LinkButton label="Repartir automáticamente" onPress={() => { setManualSplit(false); setOrder([]); }} />}
        </View>
        <Copy variant="label" tone="textSecondary">Toca las deudas en el orden en que se saldan (opcional):</Copy>
        <ButtonGrid columns={2}>{paymentDebts.map(item => {
          const position = order.indexOf(item.id);
          return <Chip key={item.id} label={`${position >= 0 ? `${position + 1}º · ` : ''}${item.title}`} selected={position >= 0}
            onPress={() => { setManualSplit(false); setOrder(list => position >= 0 ? list.filter(id => id !== item.id) : [...list, item.id]); }} />;
        })}</ButtonGrid>
        {paymentDebts.map(item => {
          const pending = debtTotals(state, item.id).pending;
          const value = allocation.find(entry => entry.debtId === item.id)?.amount ?? 0;
          return <View key={item.id} style={[ui.row, { flexWrap: 'nowrap', alignItems: 'flex-end' }]}>
            <View style={ui.grow}><Copy variant="secondary">{item.title}</Copy><Copy variant="label" tone="textSecondary">Falta {formatMoney(pending)}{value === pending && value > 0 ? ' · quedará saldada' : ''}</Copy></View>
            <View style={{ width: 120 }}><Input label={`Para ${item.title}`} value={manualSplit ? split[item.id] ?? '' : asInput(value)} money placeholder="0"
              onChangeText={text => { setSplit({ ...Object.fromEntries(allocation.map(entry => [entry.debtId, asInput(entry.amount)])), [item.id]: text }); setManualSplit(true); }} /></View>
          </View>;
        })}
        <Copy variant="secondary" tone={allocated === cents ? 'textSecondary' : 'danger'}>Repartido {formatMoney(allocated)} de {formatMoney(cents)}{manualSplit ? '' : order.length ? ' · en el orden que elegiste' : ' · primero la deuda que nombres en el título o detalle, luego las más antiguas'}</Copy>
      </View>}

      {(target.kind === 'settle' || (isRecord && type === 'payment')) && <>
        <Copy variant="label" tone="textSecondary">{(debt?.direction ?? direction) === 'receivable' ? '¿Entró a mi dinero?' : '¿Salió de mi dinero?'}</Copy>
        <ButtonGrid columns={2}>
          <Chip label={(debt?.direction ?? direction) === 'receivable' ? 'Sí, me pagó' : 'Sí, le pagué'} selected={withCash} onPress={() => setWithCash(true)} />
          <Chip label="No · en especie o histórico" selected={!withCash} onPress={() => setWithCash(false)} />
        </ButtonGrid>
        <StableNote index={withCash ? 0 : 1} texts={['La deuda baja y el dinero cuenta en Mi dinero.',
          'La deuda baja sin tocar Mi dinero. Por ejemplo: me pagó con un objeto o un favor, o es un pago antiguo que ya estaba incluido en mi saldo. Anota qué fue en el detalle.']} />
      </>}
      {isRecord && type === 'money' && <>
        <Copy variant="label" tone="textSecondary">{moneyKind === 'income' ? '¿Entró a mi dinero?' : '¿Salió de mi dinero?'}</Copy>
        <ButtonGrid columns={2}>
          <Chip label="Sí" selected={withCash} onPress={() => setWithCash(true)} />
          <Chip label="No · histórico" selected={!withCash} onPress={() => setWithCash(false)} />
        </ButtonGrid>
        <StableNote index={withCash ? 0 : 1} texts={[`La ${moneyKind === 'income' ? 'entrada suma a' : 'salida resta de'} la fuente y de Mi dinero.`,
          'Queda anotado en el historial sin cambiar el saldo. Sirve para copiar movimientos de mi banco que ya están incluidos en el saldo actual.']} />
      </>}
      {!fixedSource && ((isRecord && type === 'money') || target.kind === 'settle' || (isRecord && type === 'payment')
        || (expanding && origin === 'money'))
        && <SourcePicker label={cash > 0 ? 'Entra en' : cash < 0 ? 'Sale de' : 'Fuente'} value={source} onChange={setSource} />}
      {target.kind !== 'correct' && <DateField label="Fecha" value={date} onChange={setDate} />}
      {showDetail
        ? <Input label={detailRequired ? 'Detalle · Explica el motivo' : 'Detalle (opcional)'} value={detail} onChangeText={setDetail} multiline maxLength={FieldLimits.detail} placeholder="Información adicional" />
        : <LinkButton icon="add" label="Añadir detalle" onPress={() => setShowDetail(true)} />}

      {isRecord && type === 'debt' && (() => {
        const receivable = direction === 'receivable';
        const who = (newPerson ? name.trim() : personName) || 'la persona';
        const Who = who.charAt(0).toUpperCase() + who.slice(1);
        const a = formatMoney(cents);
        const now = financeTotals(state).current;
        const meDebe = [
          `Sale ${a} de Mi dinero (${formatMoney(now)} → ${formatMoney(now - cents)}). ${Who} me debe ${a}.`,
          `Sale ${a} y vuelve a entrar: Mi dinero queda en ${formatMoney(now)}. La deuda queda saldada.`,
          `Mi dinero no cambia (${formatMoney(now)}). ${Who} me debe ${a}; cuando me pague, entrará a Mi dinero.`,
          `Entran ${a} a Mi dinero (${formatMoney(now)} → ${formatMoney(now + cents)}) y la deuda queda saldada. Si ese dinero ya estaba en mi saldo, elijo «Sí, presté».`,
        ];
        const leDebo = [
          `Entran ${a} a Mi dinero (${formatMoney(now)} → ${formatMoney(now + cents)}). Le debo ${a} a ${who}.`,
          `Entran ${a} y vuelven a salir: Mi dinero queda en ${formatMoney(now)}. La deuda queda saldada.`,
          `Mi dinero no cambia (${formatMoney(now)}). Le debo ${a} a ${who}; cuando le pague, saldrá de Mi dinero.`,
          `Salen ${a} de Mi dinero (${formatMoney(now)} → ${formatMoney(now - cents)}) y la deuda queda saldada. Si ese dinero ya había salido de mi saldo, elijo «Sí, me prestaron».`,
        ];
        return <>
          <Copy variant="label" tone="textSecondary">{receivable ? '¿Salió de mi dinero?' : '¿Entró a mi dinero?'}</Copy>
          <ButtonGrid columns={2}>
            <Chip label={receivable ? 'Sí, presté' : 'Sí, me prestaron'} selected={moneyOut} onPress={() => setMoneyOut(true)} />
            <Chip label={receivable ? 'No, ya me debía' : 'No, ya le debía'} selected={!moneyOut} onPress={() => setMoneyOut(false)} />
          </ButtonGrid>
          <Copy variant="label" tone="textSecondary">{receivable ? '¿Ya me pagó?' : '¿Ya le pagué?'}</Copy>
          <ButtonGrid columns={2}>
            <Chip label="Todavía no" selected={!paid} onPress={() => setPaid(false)} />
            <Chip label={receivable ? 'Sí, ya me pagó' : 'Sí, ya le pagué'} selected={paid} onPress={() => setPaid(true)} />
          </ButtonGrid>
          {/* Se reservan las 8 notas (los dos sentidos) para que cambiar Me debe / Le debo tampoco mueva nada. */}
          <StableNote index={(receivable ? 0 : 4) + (moneyOut ? 0 : 2) + (paid ? 1 : 0)} texts={[...meDebe, ...leDebo]} />
          {/* La fuente, la fecha del pago, «Pago obligatorio» y «Vence» siempre ocupan su sitio: se atenúan cuando no aplican. */}
          {!fixedSource && <Inactive when={!moneyOut && !paid}>
            <SourcePicker label={moneyOut && paid ? 'Fuente (sale y vuelve)' : cash > 0 ? 'Entra en' : cash < 0 ? 'Sale de' : 'Fuente · no se usa'} value={source} onChange={setSource} />
          </Inactive>}
          <Inactive when={!paid}><DateField label="Fecha del pago" value={paidOn || date} onChange={setPaidOn} /></Inactive>
          <Inactive when={paid || receivable}>
            <Toggle label={receivable ? 'Pago obligatorio · solo en lo que debo' : 'Pago obligatorio'} value={mandatory && !paid && !receivable} onChange={setMandatory} />
          </Inactive>
          <Inactive when={paid}>
            <DateField label={paid ? 'Vence · no aplica: ya está pagada' : 'Vence (opcional)'} value={paid ? '' : due} onChange={setDue} optional />
          </Inactive>
        </>;
      })()}
      {expanding && <>
        <Copy variant="label" tone="textSecondary">{debt?.direction === 'receivable' ? '¿Salió de mi dinero?' : '¿Entró a mi dinero?'}</Copy>
        <ButtonGrid columns={2}>
          <Chip label={debt?.direction === 'receivable' ? 'Sí, presté más' : 'Sí, me prestaron más'} selected={origin === 'money'} onPress={() => setOrigin('money')} />
          <Chip label="No · cargo o a crédito" selected={origin !== 'money'} onPress={() => setOrigin('previous')} />
        </ButtonGrid>
        <StableNote index={origin === 'money' ? 0 : 1} texts={['El dinero se mueve ahora y la deuda aumenta.', 'Solo aumenta la deuda (por ejemplo, un cargo o algo a crédito). Mi dinero no cambia.']} />
      </>}

      {/* Siempre visible: aparece desde el principio y no empuja los botones al escribir el importe. */}
      <View style={[styles.preview, { borderColor: surfaceBorder(colors), backgroundColor: colors.background }]}>
        <Copy variant="label" tone="textSecondary">Así queda</Copy>
        <Copy tone={cash > 0 ? 'income' : cash < 0 ? 'expense' : 'textSecondary'}>Mi dinero: {cash === 0 ? 'sin cambio' : `${cash > 0 ? '+' : '−'}${formatMoney(Math.abs(cash))}`} → {formatMoney(financeTotals(state).current + cash)}</Copy>
        {isRecord && type === 'debt' && <Copy tone="textSecondary">{paid ? (moneyOut ? 'Queda saldada: salió y volvió.' : 'La deuda queda saldada.') : `Queda pendiente: ${formatMoney(cents)}.`}</Copy>}
        {state.sources.length > 1 && (type === 'money' || type === 'payment' || type === 'debt' || target.kind === 'settle') && <Copy tone="textSecondary">{sourceName}: {cash === 0 ? 'sin cambio' : `${formatMoney(sourceBalance(state, source))} → ${formatMoney(sourceBalance(state, source) + cash)}`}</Copy>}
        {after !== null && <Copy tone={after < 0 ? 'danger' : 'text'}>{after < 0 ? `Supera lo que falta (${formatMoney(totals?.pending ?? 0)}). No se puede guardar.` : `Falta en la deuda: ${formatMoney(after)}${after === 0 ? ' · Saldada' : ''}`}</Copy>}
        {isRecord && type === 'payment' && cents > owed && owed > 0 && <Copy tone="danger">Supera todo lo adeudado ({formatMoney(owed)}). No se puede guardar.</Copy>}
      </View>
      {isRecord && scopeLink}
    </>}
    {!!error && <ErrorText>{error}</ErrorText>}
    <ButtonGrid columns={2}>
      <ActionButton label="Cancelar" disabled={saving} onPress={onCancel} />
      <ActionButton label={saving ? 'Guardando…' : target.kind === 'person' ? 'Guardar persona' : target.kind === 'editPerson' ? 'Guardar cambios' : 'Guardar'} primary disabled={saving} onPress={() => void submit()} />
    </ButtonGrid>
  </Surface>;
}

const styles = {
  context: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.hair },
  preview: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.xs },
  section: { borderTopWidth: Border.regular, paddingTop: Space.sm, gap: Space.xs },
} as const;
