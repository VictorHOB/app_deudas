import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useFinanceSession, sessionId } from '@/contexts/finance-session';
import { debtTotals, financeTotals, parseMoney, type FinanceAction, type Origin } from '@/domain/finance';
import { changeRecordEffect, defaultRecordEffect, pendingRecordEffect, recordIntent, recordIntents, type RecordIntent } from '@/domain/record-intent';
import { formatMoney, today } from '@/domain/format';
import { Typography } from '@/constants/visual-tokens';
import { ActionButton, Copy, Input, Select, Surface, Toggle, ui, useFinanceColors } from './finance-ui';

export type FormTarget = { kind: 'person' | 'record' | 'settle' | 'increase' | 'forgive' | 'correct' | 'reopen'; personId?: string; debtId?: string };
const originOptions = [
  { value: 'previous', label: 'Ya existía · Sin dinero ahora' },
  { value: 'money', label: 'Entrega o recepción de dinero ahora' },
  { value: 'credit', label: 'Compra, trabajo o servicio a crédito' },
];
export function FinanceForm({ target, onCancel, onSaved }: { target: FormTarget; onCancel: () => void; onSaved: () => void }) {
  const { state, commit } = useFinanceSession();
  const colors = useFinanceColors();
  const debt = state.debts.find(item => item.id === target.debtId);
  const totals = debt ? debtTotals(state, debt.id) : undefined;
  const opening = state.operations.find(op => op.debtId === debt?.id && op.kind === 'opening');
  const [intentKind, setIntentKind] = useState<RecordIntent>(target.personId ? 'receivable' : 'expense');
  const recordKind = recordIntent(intentKind).kind;
  const [recordEffect, setRecordEffect] = useState(() => defaultRecordEffect(target.personId ? 'receivable' : 'expense'));
  const [personId, setPersonId] = useState(target.personId ?? '');
  const [newPerson, setNewPerson] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState(target.kind === 'settle' ? (debt?.direction === 'receivable' ? 'Abono recibido' : 'Pago parcial')
    : target.kind === 'increase' || target.kind === 'reopen' ? 'Ampliación de deuda' : target.kind === 'forgive' ? 'Condonación acordada' : target.kind === 'correct' ? 'Corrección de apertura' : '');
  const [detail, setDetail] = useState('');
  const [amount, setAmount] = useState(target.kind === 'correct' && opening ? String(opening.amount / 100) : '');
  const [date, setDate] = useState(today);
  const [due, setDue] = useState('');
  const [origin, setOrigin] = useState<Origin>(target.personId ? 'credit' : 'previous');
  const [mandatory, setMandatory] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const intent = useRef<string | null>(null);
  const done = useRef(false);
  const pendingRecord = target.kind === 'record' && (recordKind === 'receivable' || recordKind === 'payable');
  const loanRecord = pendingRecord && (intentKind === 'loanGiven' || intentKind === 'loanReceived');
  const expanding = target.kind === 'increase' || target.kind === 'reopen';
  const heading = target.kind === 'person' ? 'Nueva persona o empresa' : target.kind === 'record' ? 'Nuevo movimiento'
    : target.kind === 'reopen' ? 'Reabrir este pendiente' : target.kind === 'correct' ? 'Corregir importe de apertura'
    : target.kind === 'settle' ? (debt?.direction === 'receivable' ? 'Registrar cobro' : 'Registrar pago')
    : target.kind === 'forgive' ? 'Reducir sin dinero · Condonación' : 'Ampliar este pendiente';

  function changeIntent(value: string) {
    if (value === intentKind) return;
    const next = value as RecordIntent;
    setIntentKind(next);
    setOrigin(recordIntent(next).origin);
    setRecordEffect(defaultRecordEffect(next));
    setError('');
  }

  async function submit() {
    if (done.current || submitting.current) return;

    submitting.current = true;
    setSaving(true);
    setError('');

    intent.current ??= sessionId();
    const id = intent.current;
    try {
      let action: FinanceAction;
      if (target.kind === 'person') action = { type: 'person', id, name, detail };
      else {
        const cents = parseMoney(amount);
        const stamp = { id, effectiveDate: date, recordedAt: new Date().toISOString(), amount: cents, title, detail };
        if (target.kind === 'record') action = { ...stamp, type: 'record', kind: recordKind,
          personId: newPerson ? undefined : personId || undefined, newPerson: newPerson ? { name, detail: '' } : undefined,
          origin: pendingRecord ? pendingRecordEffect(intentKind, recordEffect, cents).origin : origin,
          closure: pendingRecord ? pendingRecordEffect(intentKind, recordEffect, cents).closure : undefined,
          mandatory, dueDate: due || undefined };
        else {
          if (!debt) throw new Error('No se encuentra el pendiente.');
          action = { ...stamp, type: 'operate', debtId: debt.id, kind: target.kind === 'reopen' ? 'increase' : target.kind,
            origin, reopen: target.kind === 'reopen' };
        }
      }
      const failure = await commit(action);
      if (failure) { setError(failure); return; }
      done.current = true;
      onSaved();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Revisa los datos.'
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  let cents = 0;
  try { cents = parseMoney(amount); } catch { /* La validación completa ocurre al confirmar. */ }
  const direction = debt?.direction ?? (recordKind === 'receivable' ? 'receivable' : 'payable');
  const pendingEffect = pendingRecordEffect(intentKind, recordEffect, cents);
  const cash = target.kind === 'record' && (recordKind === 'income' || recordKind === 'initial') ? cents
    : target.kind === 'record' && recordKind === 'expense' ? -cents
    : target.kind === 'settle' ? (direction === 'receivable' ? cents : -cents)
    : pendingRecord ? pendingEffect.cash
    : expanding && origin === 'money' ? (direction === 'receivable' ? -cents : cents)
    : target.kind === 'correct' && opening?.origin === 'money' ? (direction === 'receivable' ? -1 : 1) * (cents - opening.amount) : 0;
  const after = totals ? target.kind === 'settle' || target.kind === 'forgive' ? totals.pending - cents
    : target.kind === 'correct' ? totals.pending + cents - (opening?.amount ?? 0) : totals.pending + cents : pendingRecord ? pendingEffect.remaining : null;
  const hints = [...new Set(pendingRecord ? state.debts.map(item => item.title)
    : state.operations.filter(op => op.kind === 'income' || op.kind === 'expense').map(op => op.title))].slice(0, 3);

  return <Surface>
    <Copy variant="section">{heading}</Copy>
    {!!debt && <Copy tone="textSecondary">Destino: {debt.title} · {state.people.find(person => person.id === debt.personId)?.name ?? 'Sin persona'} · {formatMoney(totals!.pending)} pendientes</Copy>}
    {target.kind === 'person' ? <>
      <Input label="Nombre de la persona o empresa" value={name} onChangeText={setName} autoCapitalize="words" />
      <Input label="Detalle de la persona (opcional)" value={detail} onChangeText={setDetail} multiline placeholder="Una referencia para reconocerla" />
      <Copy variant="label" tone="textSecondary">El nombre no es el ID. Crear otra con el mismo nombre no fusiona historiales.</Copy>
    </> : <>
      {target.kind === 'record' && <>
        <Select label="Qué ocurrió" value={intentKind} options={recordIntents.map(item => ({ value: item.value, label: item.label }))} onChange={changeIntent} />
        {!target.personId && <Toggle label="Persona nueva · Crearla con este registro" value={newPerson} onChange={value => { setNewPerson(value); setName(''); }} />}
        {newPerson ? <Input label="Nombre de la nueva persona" value={name} onChangeText={setName} />
          : <Select label="Persona (opcional)" value={personId} onChange={setPersonId} options={[{ value: '', label: 'Sin contraparte · YO o motivo' }, ...state.people.map(person => ({ value: person.id, label: person.name }))]} />}
      </>}
      <Input label={target.kind === 'correct' ? 'Motivo corto de la corrección' : 'Título o motivo'} value={title} onChangeText={setTitle} placeholder="Un nombre breve para reconocerlo" />
      {target.kind === 'record' && <View style={ui.row}>{hints.map(hint => <ActionButton key={hint} label={hint} onPress={() => setTitle(hint)} />)}</View>}
      <Input label={target.kind === 'correct' ? 'Importe correcto de apertura (USD)' : 'Importe (USD)'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" hint="Hasta dos decimales. Sin separadores de miles." />
      {target.kind === 'settle' && <ActionButton label={`Usar restante: ${formatMoney(totals!.pending)}`} onPress={() => setAmount(String(totals!.pending / 100))} />}
      {target.kind !== 'correct' && <Input label="Fecha del movimiento (AAAA-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-11-21" autoCapitalize="none" hint="Fecha del hecho; la fecha de registro se asigna al guardar." />}
      <Input label={expanding || target.kind === 'forgive' || target.kind === 'correct' ? 'Detalle · Explica el motivo' : 'Detalle (opcional)'} value={detail} onChangeText={setDetail} multiline placeholder="Información adicional; se verá completa en la ficha" />
      {pendingRecord && <>
        <Toggle label={loanRecord ? recordKind === 'receivable' ? 'Afectar Mi dinero · Dinero entregado' : 'Afectar Mi dinero · Dinero recibido'
          : recordKind === 'receivable' ? 'Afectar Mi dinero · Cobro recibido' : 'Afectar Mi dinero · Pago realizado'}
          value={recordEffect.affectMoney} onChange={value => setRecordEffect(previous => changeRecordEffect(intentKind, previous, 'affectMoney', value))} />
        <Toggle label="Ya saldado · Registrar cerrado" value={recordEffect.closed}
          onChange={value => setRecordEffect(previous => changeRecordEffect(intentKind, previous, 'closed', value))} />
        <Copy variant="label" tone="textSecondary">{recordEffect.closed
          ? recordEffect.affectMoney ? 'Se registra el pago o cobro realizado y el pendiente queda en cero.' : 'Histórico saldado: conserva apertura y cierre sin volver a mover dinero.'
          : recordEffect.affectMoney ? 'Se registra el dinero del préstamo y permanece pendiente de devolución.' : 'Permanece pendiente. Mi dinero no cambia.'}</Copy>
        <Copy variant="label" tone="textSecondary">{loanRecord
          ? 'Marcar Ya saldado desactiva la afectación. Activar el dinero del préstamo vuelve a dejarlo pendiente.'
          : 'Registrar un cobro o pago realizado activa el cierre. Quitar el cierre también desactiva el dinero.'}</Copy>
      </>}
      {expanding && <Select label="Origen del importe" value={origin} onChange={value => setOrigin(value as Origin)} options={originOptions} />}
      {pendingRecord && <>
        {recordKind === 'payable' && <>
          <Toggle label="Obligatorio · Para todo el pendiente" value={mandatory} onChange={setMandatory} />
          <Copy variant="label" tone="textSecondary">Solo lo pendiente por pagar marcado se resta en Después de obligaciones. Marcar no mueve dinero.</Copy>
        </>}
        <Input label="Fecha límite (opcional, AAAA-MM-DD)" value={due} onChangeText={setDue} placeholder="Sin vencimiento" autoCapitalize="none" hint="Dato de referencia; todavía no activa avisos." />
      </>}
      {expanding && <Copy variant="label" tone="textSecondary">Conserva este ID y hereda la marca {debt?.mandatory ? 'Obligatorio' : 'No obligatorio'}. Otro título igual no reúne pendientes.</Copy>}
      {cents > 0 && <View style={ui.column}>
        <Copy variant="cardTitle">Antes de guardar</Copy>
        <Copy tone={cash > 0 ? 'income' : cash < 0 ? 'expense' : 'textSecondary'}>Mi dinero: {cash === 0 ? 'sin cambio' : `${cash > 0 ? '+' : '−'}${formatMoney(Math.abs(cash))}`}</Copy>
        <Copy>Disponible después de guardar: {formatMoney(financeTotals(state).current + cash)}</Copy>
        {after !== null && <Copy tone={after < 0 ? 'expense' : 'text'}>Remanente resultante: {formatMoney(after)}{after < 0 ? ' · No se puede guardar' : ''}</Copy>}
        {pendingRecord && <Copy>Estado al guardar: {recordEffect.closed ? recordEffect.affectMoney ? 'Saldado con dinero' : 'Histórico saldado, sin dinero' : 'Pendiente'}</Copy>}
        {pendingRecord && <Copy variant="label" tone="textSecondary">La apertura y la identidad se crean juntas. El detalle se escribe una sola vez.</Copy>}
      </View>}
    </>}
    {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[Typography.body, { color: colors.expense }]}>{error}</Text>}
    <View style={ui.row}>
      <ActionButton
        label="Cancelar"
        disabled={saving}
        onPress={onCancel}
      />

      <ActionButton
        label={
          saving
            ? 'Guardando…'
            : target.kind === 'person'
              ? 'Guardar persona'
              : 'Guardar'
        }
        primary
        disabled={saving}
        onPress={() => void submit()}
      />
    </View>
  </Surface>;
}
