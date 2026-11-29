import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useFinanceSession, sessionId } from '@/contexts/finance-session';
import { allocateInOrder, debtTotals, financeTotals, MAIN_SOURCE_ID, openDebtsFor, parseMoney, suggestAllocation, transferParts, type Direction, type FinanceAction, type Origin } from '@/domain/finance';
import { formatMoney, today } from '@/domain/format';
import { Border, Radius, Space, surfaceBorder } from '@/constants/visual-tokens';
import { ActionButton, ButtonGrid, Chip, Copy, ErrorText, Help, Input, LinkButton, Select, Surface, Toggle, ui, useFinanceColors } from './finance-ui';
import { DateField } from './date-field';
import { SharedExpenseForm, SourcePicker } from './finance-forms-extra';

export type FormTarget = {
  kind: 'person' | 'editPerson' | 'record' | 'income' | 'expense' | 'debt' | 'payment-in' | 'payment-out' | 'shared' | 'settle' | 'increase' | 'forgive' | 'correct' | 'reopen' | 'offset' | 'editDebt' | 'editMoney'
    | 'source' | 'editSource' | 'balance' | 'transfer';
  personId?: string; debtId?: string; operationId?: string; sourceId?: string;
};
type RecordType = 'money' | 'debt' | 'payment' | 'shared';
type MoneyKind = 'income' | 'expense';
/** ¿Se movió dinero al crear la deuda? loan = presté / me prestaron; none = ya existía o a crédito; settled = ya saldada antes. */
type MoneyNow = 'loan' | 'none' | 'settled';

const centsOrZero = (value: string) => { try { return parseMoney(value); } catch { return 0; } };
const asInput = (cents: number) => (cents ? String(cents / 100).replace('.', ',') : '');

export function FinanceForm({ target, onCancel, onSaved }: { target: FormTarget; onCancel: () => void; onSaved: (message: string, createdPersonId?: string, undoCommand?: string) => void }) {
  const { state, commit } = useFinanceSession();
  const colors = useFinanceColors();
  const isRecord = target.kind === 'record' || target.kind === 'income' || target.kind === 'expense' || target.kind === 'debt' || target.kind === 'payment-in' || target.kind === 'payment-out' || target.kind === 'shared';
  const debt = state.debts.find(item => item.id === target.debtId);
  const totals = debt ? debtTotals(state, debt.id) : undefined;
  const opening = state.operations.find(op => op.debtId === debt?.id && op.kind === 'opening');

  // Registro general: tipo (fila 1) y subtipo (fila 2).
  const [type, setType] = useState<RecordType>(target.kind === 'debt' ? 'debt' : target.kind === 'shared' ? 'shared' : target.kind.startsWith('payment') ? 'payment' : 'money');
  // Cobro o pago: ¿entró o salió dinero ahora? No = en especie (un objeto, un favor) o un pago histórico ya incluido en tu saldo.
  // En Mi dinero, No = histórico: queda anotado en la fuente sin cambiar su saldo.
  const [withCash, setWithCash] = useState(true);
  const [moneyKind, setMoneyKind] = useState<MoneyKind>(target.kind === 'income' ? 'income' : 'expense');
  const [source, setSource] = useState(target.sourceId && state.sources.some(item => item.id === target.sourceId) ? target.sourceId : MAIN_SOURCE_ID);
  const [direction, setDirection] = useState<Direction>(target.kind === 'payment-out' ? 'payable' : 'receivable');
  const [moneyNow, setMoneyNow] = useState<MoneyNow>('none');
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
  const intent = useRef<string | null>(null);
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

  function chooseType(next: RecordType) {
    setType(next); setError(''); setManualSplit(false); setOrder([]);
    if (next === 'payment' && personId && openDebtsFor(state, personId, direction).length === 0) setPersonId(target.personId ?? '');
  }

  async function submit() {
    if (done.current || submitting.current) return;
    submitting.current = true; setSaving(true); setError('');
    intent.current ??= sessionId();
    const id = intent.current;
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
        if (cents > owed) throw new Error(`El importe supera todo lo que ${direction === 'receivable' ? 'te debe' : 'le debes'} (${formatMoney(owed)}).`);
        if (allocated !== cents) throw new Error(`El reparto suma ${formatMoney(allocated)} y el importe es ${formatMoney(cents)}. Ajusta los importes.`);
        action = { type: 'payment', id, personId, direction, title: effectiveTitle, detail, allocations: allocation.filter(item => item.amount > 0),
          effectiveDate: date, recordedAt: new Date().toISOString(), withCash, sourceId: source };
        message = direction === 'receivable' ? 'Cobro guardado.' : 'Pago guardado.';
      } else {
        const value = parseMoney(amount);
        const stamp = { id, effectiveDate: date, recordedAt: new Date().toISOString(), amount: value, title: effectiveTitle, detail, sourceId: source };
        if (isRecord && type === 'money') action = { ...stamp, type: 'record', kind: moneyKind, personId: personId || undefined, origin: 'previous', mandatory: false, withCash };
        else if (isRecord) action = { ...stamp, type: 'record', kind: direction,
          personId: newPerson ? undefined : personId || undefined, newPerson: newPerson ? { name, detail: '' } : undefined,
          origin: moneyNow === 'loan' ? 'money' : 'previous', closure: moneyNow === 'settled' ? 'historical' : undefined,
          mandatory: direction === 'payable' && moneyNow !== 'settled' && mandatory, dueDate: moneyNow === 'settled' ? undefined : due || undefined };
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
  const debtDirection = debt?.direction ?? direction;
  const cash = isRecord
    ? type === 'money' ? (!withCash ? 0 : moneyKind === 'expense' ? -cents : cents)
      : type === 'payment' ? (!withCash ? 0 : direction === 'receivable' ? allocated : -allocated)
      : moneyNow === 'loan' ? (direction === 'receivable' ? -cents : cents) : 0
    : target.kind === 'settle' ? (!withCash ? 0 : debtDirection === 'receivable' ? cents : -cents)
    : (target.kind === 'increase' || target.kind === 'reopen') && origin === 'money' ? (debtDirection === 'receivable' ? -cents : cents)
    : target.kind === 'correct' && opening?.origin === 'money' ? (debtDirection === 'receivable' ? -1 : 1) * (cents - opening.amount) : 0;
  const after = totals ? target.kind === 'settle' || target.kind === 'forgive' ? totals.pending - cents
    : target.kind === 'correct' ? totals.pending + cents - (opening?.amount ?? 0) : totals.pending + cents : null;
  const expanding = target.kind === 'increase' || target.kind === 'reopen';
  // Sugerencias de título: gastos o ingresos anteriores, sin transferencias ni actualizaciones de saldo.
  const hints = isRecord && type === 'money' ? [...new Set(state.operations.filter(op => op.kind === moneyKind && !op.voided && transferParts(state, op).length === 0
    && !op.title.startsWith('Actualización de saldo')).map(op => op.title))].slice(0, 3)
    : isRecord && type === 'debt' ? [...new Set(state.debts.map(item => item.title))].slice(0, 3) : [];

  const typeChips = <ButtonGrid columns={2}>
    <Chip label="Mi dinero" selected={type === 'money'} onPress={() => chooseType('money')} />
    <Chip label="Nueva deuda" selected={type === 'debt'} onPress={() => chooseType('debt')} />
    <Chip label="Pago de deuda" selected={type === 'payment'} onPress={() => chooseType('payment')} />
    <Chip label="Gasto compartido" selected={type === 'shared'} onPress={() => chooseType('shared')} />
  </ButtonGrid>;
  if (isRecord && type === 'shared') return <SharedExpenseForm header={<>
    <Copy variant="label" tone="textSecondary">TIPO</Copy>{typeChips}</>} initialPersonId={target.personId} onCancel={onCancel} onSaved={onSaved} />;

  return <Surface>
    {!!debt && <View style={[styles.context, { borderColor: surfaceBorder(colors) }]}>
      <Copy variant="cardTitle">{debt.title}</Copy>
      <Copy variant="secondary" tone="textSecondary">{state.people.find(person => person.id === debt.personId)?.name ?? 'Sin persona'} · Falta {formatMoney(totals!.pending)}</Copy>
    </View>}

    {target.kind === 'person' || target.kind === 'editPerson' ? <>
      <Input label="Nombre de la persona o empresa" value={name} onChangeText={setName} autoCapitalize="words" />
      <Input label="Detalle (opcional)" value={detail} onChangeText={setDetail} multiline placeholder="Una referencia para reconocerla" />
      <Help>Puedes tener dos personas con el mismo nombre: cada una conserva su propio historial.</Help>
    </> : <>
      {isRecord && <>
        <Copy variant="label" tone="textSecondary">TIPO</Copy>
        {typeChips}
        <Copy variant="label" tone="textSecondary">{type === 'money' ? 'QUÉ PASÓ' : type === 'debt' ? 'QUIÉN DEBE' : 'QUIÉN PAGÓ'}</Copy>
        {type === 'money' && <ButtonGrid columns={2}>
          <Chip label="Entrada · ingreso" selected={moneyKind === 'income'} onPress={() => setMoneyKind('income')} />
          <Chip label="Salida · gasto" selected={moneyKind === 'expense'} onPress={() => setMoneyKind('expense')} />
        </ButtonGrid>}
        {type !== 'money' && <ButtonGrid columns={2}>
          <Chip label={type === 'debt' ? 'Me deben' : 'Me pagaron'} selected={direction === 'receivable'} onPress={() => { setDirection('receivable'); setManualSplit(false); setOrder([]); }} />
          <Chip label={type === 'debt' ? 'Debo' : 'Pagué'} selected={direction === 'payable'} onPress={() => { setDirection('payable'); setManualSplit(false); setOrder([]); }} />
        </ButtonGrid>}

        {type === 'payment' ? (() => {
          const candidates = payablePeople(direction);
          return candidates.length === 0
            ? <Copy tone="textSecondary">No hay deudas abiertas {direction === 'receivable' ? 'de nadie contigo' : 'tuyas con nadie'}.</Copy>
            : <Select label="Persona" value={candidates.some(person => person.id === personId) ? personId : ''} onChange={value => { setPersonId(value); setManualSplit(false); setOrder([]); }}
              options={[{ value: '', label: 'Elige una persona' }, ...candidates.map(person => ({ value: person.id, label: person.name }))]} />;
        })() : <>
          {newPerson ? <Input label="Nombre de la nueva persona" value={name} onChangeText={setName} autoCapitalize="words" />
            : <Select label={type === 'money' ? 'Persona (opcional)' : 'Persona'} value={personId} onChange={setPersonId}
              options={[{ value: '', label: type === 'money' ? 'Nadie · Solo Mi dinero' : 'Sin persona' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />}
          {type === 'debt' && !target.personId && <LinkButton label={newPerson ? 'Elegir una persona existente' : '+ Crear persona nueva aquí'} onPress={() => { setNewPerson(value => !value); setName(''); }} />}
        </>}
      </>}

      <Input label={target.kind === 'correct' ? 'Motivo corto de la corrección' : 'Título'} value={effectiveTitle}
        onChangeText={value => { setTitle(value); setTitleEdited(true); }} placeholder="Un nombre breve para reconocerlo" />
      {hints.length > 0 && <View style={ui.row}>{hints.map(hint => <LinkButton key={hint} label={hint} onPress={() => { setTitle(hint); setTitleEdited(true); }} />)}</View>}
      <Input label={target.kind === 'correct' ? 'Importe correcto (USD)' : type === 'payment' && isRecord ? (direction === 'receivable' ? 'Importe recibido (USD)' : 'Importe pagado (USD)') : 'Importe (USD)'}
        value={amount} onChangeText={value => { setAmount(value); setManualSplit(false); }} keyboardType="decimal-pad" placeholder="0,00" hint="Ejemplo: 25 o 25,50" />
      {target.kind === 'settle' && <LinkButton label={`Todo lo que falta: ${formatMoney(totals!.pending)}`} onPress={() => setAmount(asInput(totals!.pending))} />}
      {isRecord && type === 'payment' && owed > 0 && <LinkButton label={`Todo lo que ${direction === 'receivable' ? 'debe' : 'debo'}: ${formatMoney(owed)}`} onPress={() => { setAmount(asInput(owed)); setManualSplit(false); }} />}

      {isRecord && type === 'payment' && paymentDebts.length > 0 && <View style={[styles.preview, { borderColor: surfaceBorder(colors) }]}>
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          <Copy variant="label" tone="textSecondary">REPARTO ENTRE SUS DEUDAS</Copy>
          {(manualSplit || order.length > 0) && <LinkButton label="Repartir automáticamente" onPress={() => { setManualSplit(false); setOrder([]); }} />}
        </View>
        <Copy variant="label" tone="textSecondary">Toca las deudas en el orden en que se pagan (opcional):</Copy>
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
            <View style={{ width: 120 }}><Input label={`Para ${item.title}`} value={manualSplit ? split[item.id] ?? '' : asInput(value)} keyboardType="decimal-pad" placeholder="0"
              onChangeText={text => { setSplit({ ...Object.fromEntries(allocation.map(entry => [entry.debtId, asInput(entry.amount)])), [item.id]: text }); setManualSplit(true); }} /></View>
          </View>;
        })}
        <Copy variant="secondary" tone={allocated === cents ? 'textSecondary' : 'danger'}>Repartido {formatMoney(allocated)} de {formatMoney(cents)}{manualSplit ? '' : order.length ? ' · en el orden que elegiste' : ' · primero la deuda que nombres en el título o detalle, luego las más antiguas'}</Copy>
      </View>}

      {(target.kind === 'settle' || (isRecord && type === 'payment')) && <>
        <Copy variant="label" tone="textSecondary">¿{(debt?.direction ?? direction) === 'receivable' ? 'ENTRÓ' : 'SALIÓ'} DINERO AHORA?</Copy>
        <ButtonGrid columns={2}>
          <Chip label="Sí" selected={withCash} onPress={() => setWithCash(true)} />
          <Chip label="No · en especie o histórico" selected={!withCash} onPress={() => setWithCash(false)} />
        </ButtonGrid>
        <Copy variant="secondary" tone="accent">{withCash ? 'La deuda baja y el dinero cuenta en Mi dinero.'
          : 'La deuda baja sin tocar Mi dinero. Por ejemplo: te pagó con un objeto o un favor, o es un pago antiguo que ya estaba incluido en tu saldo. Anota qué fue en el detalle.'}</Copy>
      </>}
      {isRecord && type === 'money' && <>
        <Copy variant="label" tone="textSecondary">¿CAMBIA EL SALDO AHORA?</Copy>
        <ButtonGrid columns={2}>
          <Chip label="Sí" selected={withCash} onPress={() => setWithCash(true)} />
          <Chip label="No · histórico" selected={!withCash} onPress={() => setWithCash(false)} />
        </ButtonGrid>
        <Copy variant="secondary" tone="accent">{withCash ? `El ${moneyKind === 'income' ? 'ingreso suma a' : 'gasto resta de'} la fuente y de Mi dinero.`
          : 'Queda anotado en el historial sin cambiar el saldo. Sirve para copiar movimientos de tu banco que ya están incluidos en el saldo actual.'}</Copy>
      </>}
      {((isRecord && type === 'money') || (withCash && (target.kind === 'settle' || (isRecord && type === 'payment')))
        || (isRecord && type === 'debt' && moneyNow === 'loan') || (expanding && origin === 'money'))
        && <SourcePicker label={cash > 0 ? 'Entra en' : cash < 0 ? 'Sale de' : 'Fuente'} value={source} onChange={setSource} />}
      {target.kind !== 'correct' && <DateField label="Fecha" value={date} onChange={setDate} />}
      {showDetail
        ? <Input label={detailRequired ? 'Detalle · Explica el motivo' : 'Detalle (opcional)'} value={detail} onChangeText={setDetail} multiline placeholder="Información adicional" />
        : <LinkButton label="+ Añadir detalle" onPress={() => setShowDetail(true)} />}

      {isRecord && type === 'debt' && <>
        <Copy variant="label" tone="textSecondary">¿SE MOVIÓ DINERO AHORA?</Copy>
        <ButtonGrid columns={3}>
          <Chip label={direction === 'receivable' ? 'Sí, presté' : 'Sí, me prestaron'} selected={moneyNow === 'loan'} onPress={() => setMoneyNow('loan')} />
          <Chip label="No" selected={moneyNow === 'none'} onPress={() => setMoneyNow('none')} />
          <Chip label="Ya está saldada" selected={moneyNow === 'settled'} onPress={() => setMoneyNow('settled')} />
        </ButtonGrid>
        <Copy variant="secondary" tone="accent">{moneyNow === 'loan' ? (direction === 'receivable' ? 'Sale el dinero de Mi dinero y queda la deuda abierta.' : 'Entra el dinero a Mi dinero y queda la deuda abierta.')
          : moneyNow === 'none' ? 'La deuda queda abierta. Mi dinero no cambia (ya existía, o fue una compra o servicio a crédito).'
          : 'Se guarda como algo ya saldado en el pasado, sin mover dinero ahora.'}</Copy>
        {moneyNow !== 'settled' && <>
          {direction === 'payable' && <Toggle label="Pago obligatorio" value={mandatory} onChange={setMandatory} />}
          <DateField label="Vence (opcional)" value={due} onChange={setDue} optional />
        </>}
      </>}
      {expanding && <>
        <Copy variant="label" tone="textSecondary">¿SE MOVIÓ DINERO AHORA?</Copy>
        <ButtonGrid columns={2}>
          <Chip label={debt?.direction === 'receivable' ? 'Sí, entregué más' : 'Sí, recibí más'} selected={origin === 'money'} onPress={() => setOrigin('money')} />
          <Chip label="No" selected={origin !== 'money'} onPress={() => setOrigin('previous')} />
        </ButtonGrid>
        <Copy variant="secondary" tone="accent">{origin === 'money' ? 'El dinero se mueve ahora y la deuda aumenta.' : 'Solo aumenta la deuda (por ejemplo, un cargo o algo a crédito). Mi dinero no cambia.'}</Copy>
      </>}

      {cents > 0 && <View style={[styles.preview, { borderColor: surfaceBorder(colors), backgroundColor: colors.background }]}>
        <Copy variant="label" tone="textSecondary">AL GUARDAR</Copy>
        <Copy tone={cash > 0 ? 'income' : cash < 0 ? 'expense' : 'textSecondary'}>Mi dinero: {cash === 0 ? 'sin cambio' : `${cash > 0 ? '+' : '−'}${formatMoney(Math.abs(cash))}`} → {formatMoney(financeTotals(state).current + cash)}</Copy>
        {after !== null && <Copy tone={after < 0 ? 'danger' : 'text'}>{after < 0 ? `Supera lo que falta (${formatMoney(totals?.pending ?? 0)}). No se puede guardar.` : `Falta en la deuda: ${formatMoney(after)}${after === 0 ? ' · Saldada' : ''}`}</Copy>}
        {isRecord && type === 'payment' && cents > owed && owed > 0 && <Copy tone="danger">Supera todo lo adeudado ({formatMoney(owed)}). No se puede guardar.</Copy>}
      </View>}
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
} as const;
