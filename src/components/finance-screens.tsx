import Constants from 'expo-constants';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useAppTheme } from '@/contexts/app-theme';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFinanceSession, sessionId } from '@/contexts/finance-session';
import { debtTotals, debtVoided, financeTotals, personTotals, purgeScope, sharedParts, sourceBalance, sourceOf, voidGroup, type FinanceState, type Operation } from '@/domain/finance';
import { backupFileName, createBackup, parseBackup, type BackupSummary } from '@/data/backup';
import { keepSafetyCopy, pickBackupFile, saveBackupFile } from '@/data/backup-file';
import { SCHEMA_VERSION } from '@/data/database';
import { moneyOverview } from '@/domain/money-overview';
import { formatDay, formatLocalStamp, formatMoney, today } from '@/domain/format';
import { FieldLimits } from '@/domain/limits';
import { Border, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { useUniverse } from '@/hooks/use-universe';
import { backupAgo, BackupReminderDays, daysSince, markBackupDone, useLastBackup } from '@/contexts/last-backup';
import { FinanceForm, type FormTarget } from './finance-form';
import { EditDebtForm, EditMoneyForm, OffsetForm, SourceForm } from './finance-forms-extra';
import { DebtList, MovementAmount, OperationList, groupOf, kindLabelOf, personNameOf, sharedSummary, signed, sortedOperations, sourceNameOf, transferRoute } from './finance-lists';
import { ActionButton, Badge, ButtonGrid, Chip, confirmDiscard, Copy, DraftContext, ErrorText, Help, Inactive, InfoSheet, Input, LinkButton, ListRow, Receipt, ReceiptLine, Surface, Toggle, ToggleChip, ui, useFinanceColors } from './finance-ui';
import { ScreenFrame } from './screen-frame';
import { Icon, type IconName } from './icon';
import { Avatar, SortBar, useListSort, type SortOption } from './list-controls';
import { filterPeople, inPeriod, periodRange, sortOperationsByDate, sortPeople, type PeopleFilter, type Period, type PeriodKind } from '@/domain/sorting';
import { DateField } from './date-field';
import { intentIcons, intentLabel, intentLabels, intentsFor, intentUnavailable, Metric, PersonCard, SourceCard, type Intent } from './record-context';

const normalized = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase();
const param = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

function NotFound({ what }: { what: string }) {
  return <Surface><Copy>No se encuentra {what}. Puede que se haya eliminado.</Copy><ActionButton label="Volver" onPress={() => router.back()} /></Surface>;
}

// ───────────── Inicio ─────────────
export function HomeScreen() {
  const { state } = useFinanceSession();
  const recent = sortedOperations(state.operations.filter(op => !op.voided)).slice(0, 6);
  return <ScreenFrame title="Inicio" icon="home" register={{ kind: 'record' }}>
    <HomeOverview />
    <SourcesPanel />
    <Surface><Copy variant="section">Últimos movimientos</Copy><OperationList operations={recent} /></Surface>
    <BackupReminder />
  </ScreenFrame>;
}

/**
 * Aviso suave al final de Inicio (A2): solo si hay datos y la última copia fuera de la app tiene más de
 * 7 días (o nunca se hizo). Va al final para no mover nada de lo de arriba.
 */
function BackupReminder() {
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const last = useLastBackup();
  if (last === undefined || state.operations.length === 0) return null;
  if (last && daysSince(last) < BackupReminderDays) return null;
  return <Surface>
    <Copy variant="secondary">{last ? `Tu última copia fue ${backupAgo(last)}.` : 'Todavía no has guardado una copia fuera de la app.'} Si pierdes el teléfono, la copia es lo único que conserva tus datos.</Copy>
    <LinkButton icon="settings" label="Hacer una copia en Configuración" onPress={universe.openSettings} />
  </Surface>;
}

// ───────────── Configuración ─────────────
export function SettingsScreen() {
  const { preference, setPreference } = useAppTheme();
  const universe = useUniverse();
  const version = Constants.expoConfig?.version ?? '';
  return <ScreenFrame title="Configuración" icon="settings" back={universe.title} settings>
    <Surface>
      <Copy variant="section">Apariencia</Copy>
      <Copy variant="label" tone="textSecondary">Tema</Copy>
      <ButtonGrid columns={3}>
        <Chip label="Sistema" selected={preference === 'system'} onPress={() => setPreference('system')} />
        <Chip label="Claro" selected={preference === 'light'} onPress={() => setPreference('light')} />
        <Chip label="Oscuro" selected={preference === 'dark'} onPress={() => setPreference('dark')} />
      </ButtonGrid>
      <Copy variant="secondary" tone="textSecondary">{preference === 'system' ? 'Sigue el modo claro u oscuro del teléfono.' : 'Se aplica a toda la app y se recuerda al volver a abrirla.'}</Copy>
    </Surface>
    <BackupPanel />
    <Surface>
      <Copy variant="section">Acerca de</Copy>
      <Copy variant="secondary">Give and Take{version ? ` · versión ${version}` : ''}</Copy>
      <Copy variant="secondary" tone="textSecondary">Tus datos se guardan solo en este dispositivo. Exporta una copia de vez en cuando y guárdala fuera del teléfono.</Copy>
    </Surface>
  </ScreenFrame>;
}

/** Copia de seguridad: exportar todo a JSON e importar (reemplaza todo, con copia automática previa). */
function BackupPanel() {
  const { state, restore, saving, notify } = useFinanceSession();
  const colors = useFinanceColors();
  const [pending, setPending] = useState<{ state: FinanceState; summary: BackupSummary } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = financeTotals(state);
  const last = useLastBackup();

  async function exportAll() {
    setError(''); setBusy(true);
    try {
      const where = await saveBackupFile(backupFileName(), JSON.stringify(createBackup(state, SCHEMA_VERSION), null, 2));
      // Solo cuenta como «última copia» la que quedó fuera de la app (carpeta elegida o descarga).
      if (where) await markBackupDone();
      notify(where ?? 'Copia guardada solo dentro de la app (no elegiste carpeta).');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo exportar.');
    } finally { setBusy(false); }
  }
  async function chooseFile() {
    setError(''); setPending(null); setBusy(true);
    try {
      const raw = await pickBackupFile();
      if (raw !== null) setPending(parseBackup(raw, SCHEMA_VERSION));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo leer el archivo.');
    } finally { setBusy(false); }
  }
  async function confirmImport() {
    if (!pending) return;
    setError(''); setBusy(true);
    try {
      await keepSafetyCopy(backupFileName('antes-de-importar'), JSON.stringify(createBackup(state, SCHEMA_VERSION), null, 2));
      const failure = await restore(pending.state);
      if (failure) { setError(failure); return; }
      setPending(null); notify('Copia importada. Tus datos anteriores quedaron guardados aparte.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo importar.');
    } finally { setBusy(false); }
  }

  return <Surface>
    <Copy variant="section">Copia de seguridad</Copy>
    <Copy variant="secondary" tone="textSecondary">{state.people.length} personas · {state.debts.length} deudas · {state.operations.length} movimientos</Copy>
    <Copy variant="secondary" tone={last === null ? 'expense' : 'textSecondary'}>{last === undefined ? ' ' : last ? `Última copia fuera de la app: ${formatLocalStamp(last)} (${backupAgo(last)})` : 'Todavía no has guardado una copia fuera de la app.'}</Copy>
    <ButtonGrid columns={2}>
      <ActionButton label={busy && !pending ? 'Trabajando…' : 'Exportar copia'} disabled={busy || saving} onPress={() => void exportAll()} />
      <ActionButton label="Importar copia" disabled={busy || saving} onPress={() => void chooseFile()} />
    </ButtonGrid>
    {!!pending && <View style={[ui.column, styles.dangerBox, { borderColor: colors.danger }]}>
      <Copy variant="cardTitle">¿Reemplazar tus datos con esta copia?</Copy>
      <Copy variant="secondary">Copia del {formatLocalStamp(pending.summary.exportedAt)}: {pending.summary.people} personas · {pending.summary.debts} deudas · {pending.summary.operations} movimientos.</Copy>
      <Copy variant="secondary">Mi dinero en la copia: {formatMoney(pending.summary.current)} (ahora: {formatMoney(current.current)}).</Copy>
      <Copy variant="secondary" tone="danger">Se reemplazarán TODOS tus datos actuales. Antes se guardará automáticamente una copia de lo que tienes ahora.</Copy>
      <ButtonGrid columns={2}>
        <ActionButton label="Cancelar" disabled={busy} onPress={() => setPending(null)} />
        <ActionButton label={busy ? 'Importando…' : 'Reemplazar'} variant="dangerSolid" disabled={busy} onPress={() => void confirmImport()} />
      </ButtonGrid>
    </View>}
    {!!error && <ErrorText>{error}</ErrorText>}
    <Help label="¿Cómo funciona la copia?">{'Exportar crea un archivo .json con todo (personas, deudas, movimientos y correcciones). En el teléfono eliges la carpeta donde guardarlo (por ejemplo, Descargas) y además queda una copia dentro de la app. Guárdalo también fuera del teléfono (Drive, correo). Importar reemplaza todo por el contenido del archivo, después de validarlo.'}</Help>
  </Surface>;
}

/** Inicio simple: Mi dinero de hoy y lo que me deben / debo. Las proyecciones, en una hoja aparte. */
function HomeOverview() {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const universe = useUniverse();
  const all = financeTotals(state);
  const [projections, setProjections] = useState(false);
  const modes = moneyOverview(state);
  const income = modes[0].terms[0].amount;
  const expense = modes[0].terms[1].amount;
  return <>
    <View style={[styles.hero, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
      <View style={[ui.row, { gap: Space.xxs }]}><Icon name="money" size={16} color={colors.textSecondary} /><Copy variant="label" tone="textSecondary">Mi dinero hoy</Copy></View>
      <Copy variant="amount" tone={all.current < 0 ? 'expense' : 'text'}>{formatMoney(all.current)}</Copy>
      <Copy variant="label" tone="textSecondary">Entró {formatMoney(income)} · Salió {formatMoney(expense)}</Copy>
      <View style={[ui.row, { gap: Space.lg, marginTop: Space.xs }]}>
        <Metric label="Me deben" amount={all.receivable} tone="income" />
        <Metric label="Debo" amount={all.payable} tone="expense" />
      </View>
      {all.mandatory > 0 && <Copy variant="label" tone="expense">De lo que debo, {formatMoney(all.mandatory)} es obligatorio.</Copy>}
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <LinkButton icon="projections" label="Ver proyecciones" onPress={() => setProjections(true)} />
        <LinkButton icon="balance" label="Actualizar saldo" onPress={() => universe.openForm({ kind: 'balance' })} />
      </View>
    </View>
    <InfoSheet visible={projections} title="Proyecciones de Mi dinero" onClose={() => setProjections(false)}>
      <Copy variant="secondary" tone="textSecondary">Estimaciones: qué pasaría si cobras o pagas lo pendiente. No registran nada.</Copy>
      {modes.map(mode => <View key={mode.value} style={[styles.projection, { borderColor: surfaceBorder(colors) }]}>
        <View style={[ui.row, { flexWrap: 'nowrap' }]}>
          <View style={ui.grow}><Copy variant="cardTitle">{mode.value === 'current' ? 'Hoy' : mode.label}</Copy></View>
          <Copy variant="value" tone={mode.amount < 0 ? 'expense' : 'text'}>{formatMoney(mode.amount)}</Copy>
        </View>
        {mode.value !== 'current' && <Copy variant="label" tone="textSecondary">{mode.terms.map(term => `${term.sign} ${term.label} ${formatMoney(term.amount)}`.trim()).join('  ')}</Copy>}
      </View>)}
    </InfoSheet>
  </>;
}

// ───────────── Fuentes ─────────────
/** Dónde está el dinero: cada fuente con su saldo. Mi dinero es la suma de todas. */
function SourcesPanel() {
  const { state } = useFinanceSession();
  const universe = useUniverse();
  return <Surface>
    <View style={[ui.row, { justifyContent: 'space-between' }]}>
      <Copy variant="section">Fuentes</Copy>
      <Help>Una fuente es un lugar donde tienes dinero: un banco, la cartera o una caja chica. Mi dinero es la suma de todas. Para pasar dinero de una a otra usa «Transferir»: Mi dinero no cambia.</Help>
    </View>
    {state.sources.map(source => <ListRow key={source.id} label={`${source.name}, saldo ${formatMoney(sourceBalance(state, source.id))}`} onPress={() => universe.openSource(source.id, 'Inicio')}>
      <View style={[ui.row, { flexWrap: 'nowrap' }]}>
        <View style={ui.grow}><Copy variant="cardTitle">{source.name}</Copy></View>
        <Copy variant="value" tone={sourceBalance(state, source.id) < 0 ? 'expense' : 'text'}>{formatMoney(sourceBalance(state, source.id))}</Copy>
      </View>
    </ListRow>)}
    <View style={[ui.row, { justifyContent: 'space-between' }]}>
      <LinkButton icon="sourceAdd" label="Nueva fuente" onPress={() => universe.openForm({ kind: 'source' })} />
      {state.sources.length > 1 && <LinkButton icon="transfer" label="Transferir" onPress={() => universe.openForm({ kind: 'transfer' })} />}
    </View>
  </Surface>;
}

export function SourceScreen() {
  const id = param(useLocalSearchParams<{ id: string }>().id);
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const source = state.sources.find(item => item.id === id);
  if (!source) return <ScreenFrame title="Fuente" back={universe.title}><NotFound what="la fuente" /></ScreenFrame>;
  return <ScreenFrame title={source.name} icon="source" subtitle={source.main ? 'Fuente principal' : 'Fuente'} back={universe.title}>
    <Surface>
      <SourceCard sourceId={source.id}><ButtonGrid columns={2}>
        {intentsFor('money').map(intent => <Inactive key={intent} when={intentUnavailable(intent, state.sources.length)}>
          <ActionButton icon={intentIcons[intent]} label={intentLabel(intent, state.sources.length)}
            onPress={() => universe.openForm({ kind: intent, sourceId: source.id })} />
        </Inactive>)}
      </ButtonGrid></SourceCard>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <LinkButton icon="edit" label="Editar fuente" onPress={() => universe.openForm({ kind: 'editSource', sourceId: source.id })} />
        <Help>«Actualizar saldo»: escribes el saldo real y se registra la diferencia (si tenías $100 y escribes $150, queda «Actualización de saldo a $150» con +$50). Una entrada o salida «histórica» queda anotada sin cambiar el saldo, por ejemplo para copiar los movimientos de tu banco.</Help>
      </View>
    </Surface>
    <Surface><Copy variant="section">Movimientos</Copy>
      <OperationList operations={sortedOperations(state.operations.filter(op => sourceOf(op) === source.id))} collapse={false} /></Surface>
  </ScreenFrame>;
}

// ───────────── Personas ─────────────
export function PeopleScreen() {
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PeopleFilter>('pending');
  const [sort, setSort] = useListSort('people', { key: 'name', order: 'asc' });
  const searched = state.people.filter(item => normalized(`${item.name} ${item.detail}`).includes(normalized(query)));
  const people = sortPeople(state, filterPeople(state, searched, filter), sort);
  const filters: { id: PeopleFilter; label: string }[] = [{ id: 'pending', label: 'Con deudas' }, { id: 'all', label: 'Todas' }, { id: 'receivable', label: 'Me deben' }, { id: 'payable', label: 'Debo' }];
  return <ScreenFrame title="Personas" icon="people" register={{ kind: 'debt' }}>
    <ActionButton icon="personAdd" label="Nueva persona" onPress={() => universe.openForm({ kind: 'person' })} />
    <Input label="Buscar personas" value={query} onChangeText={setQuery} maxLength={FieldLimits.search} placeholder="Nombre o referencia" />
    <ButtonGrid columns={2}>
      {filters.map(option => <Chip key={option.id} label={option.label} selected={filter === option.id} onPress={() => setFilter(option.id)} />)}
    </ButtonGrid>
    <SortBar options={peopleSorts} value={sort} onChange={setSort} />
    {/* Filas compactas (auditoría unslop 06/12): inicial · nombre · lo que me debe / le debo a la derecha. */}
    {people.length > 0 && <Surface>
      <Copy variant="label" tone="textSecondary">{people.length === 1 ? '1 persona' : `${people.length} personas`}</Copy>
      <View>
        {people.map(item => {
          const totals = personTotals(state, item.id);
          return <ListRow key={item.id} label={personSpoken(item.name, totals.receivable, totals.payable)} onPress={() => universe.openPerson(item.id, 'Personas')}>
            <View style={[ui.row, { flexWrap: 'nowrap' }]}>
              <Avatar id={item.id} name={item.name} />
              <View style={ui.grow}>
                <Copy variant="cardTitle" lines={1}>{item.name}</Copy>
                {!!item.detail && <Copy variant="label" tone="textSecondary" lines={1}>{item.detail}</Copy>}
              </View>
              <PersonFigures receivable={totals.receivable} payable={totals.payable} />
            </View>
          </ListRow>;
        })}
      </View>
    </Surface>}
    {people.length === 0 && <Surface>
      <Copy>{state.people.length === 0 ? 'Todavía no hay nadie. Agrega a quien te preste o te deba: Ana, Luis, un compañero…' : 'No encontré a nadie así.'}</Copy>
      {state.people.length > 0 && <ActionButton label="Ver todas las personas" onPress={() => { setQuery(''); setFilter('all'); }} />}
    </Surface>}
  </ScreenFrame>;
}

/** Lo que me debe y lo que le debo, alineado a la derecha de la fila (una línea por sentido). */
/** Lo mismo que PersonFigures, dicho para el lector de pantalla: «Ana, me debe $25,50». */
function personSpoken(name: string, receivable: number, payable: number) {
  const parts = [receivable > 0 && `me debe ${formatMoney(receivable)}`, payable > 0 && `le debo ${formatMoney(payable)}`].filter(Boolean);
  return `${name}, ${parts.length ? parts.join(' y ') : 'al día'}`;
}

function PersonFigures({ receivable, payable }: { receivable: number; payable: number }) {
  if (receivable === 0 && payable === 0) return <Copy variant="label" tone="textSecondary">Al día</Copy>;
  return <View style={{ alignItems: 'flex-end' }}>
    {receivable > 0 && <View style={styles.figureLine}><Copy variant="label" tone="textSecondary">Me debe</Copy><Copy variant="figure" tone="income">{formatMoney(receivable)}</Copy></View>}
    {payable > 0 && <View style={styles.figureLine}><Copy variant="label" tone="textSecondary">Le debo</Copy><Copy variant="figure" tone="expense">{formatMoney(payable)}</Copy></View>}
  </View>;
}

const peopleSorts: SortOption[] = [
  { key: 'name', icon: 'sortName', label: 'nombre' },
  { key: 'money', icon: 'sortMoney', label: 'dinero (me debe − le debo)' },
  { key: 'activity', icon: 'sortTime', label: 'último movimiento' },
];
const movementSorts: SortOption[] = [{ key: 'activity', icon: 'sortTime', label: 'fecha' }];

/** Qué formulario abre cada botón de la ficha de persona. */
const personIntentKinds: Partial<Record<Intent, FormTarget['kind']>> = { debt: 'debt', shared: 'shared', pay: 'payment-out', collect: 'payment-in' };

export function PersonScreen() {
  const id = param(useLocalSearchParams<{ id: string }>().id);
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const [showSettled, setShowSettled] = useState(false);
  const person = state.people.find(item => item.id === id);
  if (!person) return <ScreenFrame title="Persona" back={universe.title}><NotFound what="la persona" /></ScreenFrame>;
  const totals = personTotals(state, person.id);
  const linked = state.debts.filter(item => item.personId === person.id);
  const ids = new Set(linked.map(item => item.id));
  // Deudas: por defecto solo las pendientes. Las saldadas se añaden al final para que las pendientes no cambien de sitio.
  const valid = linked.filter(item => !debtVoided(state, item.id));
  const pending = valid.filter(item => debtTotals(state, item.id).pending > 0);
  const settled = valid.filter(item => debtTotals(state, item.id).pending === 0);
  const open = (kind: FormTarget['kind']) => universe.openForm({ kind, personId: person.id });
  return <ScreenFrame title={person.name} icon="person" subtitle={person.detail || undefined} back={universe.title} register={{ kind: 'debt', personId: person.id }}>
    <Surface>
      {/* Mismo arreglo y orden que el formulario (intentsFor): cada botón queda en el mismo sitio al entrar. */}
      <PersonCard personId={person.id}><ButtonGrid columns={2}>
        {intentsFor('person').map(intent => <ActionButton key={intent} icon={intentIcons[intent]} label={intentLabels[intent]}
          primary={intent === 'collect' ? totals.receivable > 0 : intent === 'pay' ? totals.receivable === 0 && totals.payable > 0 : false}
          onPress={() => open(personIntentKinds[intent] ?? 'debt')} />)}
      </ButtonGrid></PersonCard>
      {/* Siempre en su sitio (nada se mueve): atenuado si no hay deudas en los dos sentidos. */}
      <Inactive when={!(totals.receivable > 0 && totals.payable > 0)}>
        <ActionButton icon="offset" label={totals.receivable > 0 && totals.payable > 0 ? 'Cruzar cuentas' : 'Cruzar cuentas · si nos debemos los dos'} onPress={() => open('offset')} />
      </Inactive>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <LinkButton icon="edit" label="Editar persona" onPress={() => universe.openForm({ kind: 'editPerson', personId: person.id })} />
        <Help>Lo que me debe y lo que le debo se muestran por separado. «Cruzar cuentas» descuenta uno del otro sin mover dinero: si me debe $20 y le debo $5, queda debiéndome $15. Un cobro o pago puede repartirse entre varias deudas.</Help>
      </View>
    </Surface>
    <Surface>
      <View style={[ui.row, { justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
        <Copy variant="section">Deudas</Copy>
        <Inactive when={!settled.length}>
          <ToggleChip label={`Saldadas · ${settled.length}`} accessibilityLabel={`Mostrar deudas saldadas (${settled.length})`}
            value={showSettled && settled.length > 0} onChange={setShowSettled} iconOn="settledOn" iconOff="settledOff" />
        </Inactive>
      </View>
      <DebtList debts={showSettled ? [...pending, ...settled] : pending} hidePerson />
    </Surface>
    <Surface><Copy variant="section">Movimientos</Copy><OperationList operations={sortedOperations(state.operations.filter(op => op.personId === person.id || (!!op.debtId && ids.has(op.debtId))))} hidePerson /></Surface>
  </ScreenFrame>;
}

// ───────────── Movimientos ─────────────
// Período de Movimientos: por defecto este mes (no satura); se recuerda mientras la app está abierta.
let rememberedPeriod: Period = { kind: 'month', from: '', to: '' };
const periodOptions: { kind: PeriodKind; label: string }[] = [
  { kind: 'month', label: 'Este mes' }, { kind: 'last', label: 'Mes pasado' }, { kind: 'all', label: 'Todo' }, { kind: 'custom', label: 'Fechas' }];
const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function periodText(period: Period, range: { from: string; to: string }) {
  if (period.kind === 'all') return 'Todas las fechas';
  if (period.kind !== 'custom') { const [year, month] = range.from.split('-'); const name = monthNames[Number(month) - 1]; return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`; }
  if (range.from && range.to) return `Del ${formatDay(range.from)} al ${formatDay(range.to)}`;
  if (range.from) return `Desde el ${formatDay(range.from)}`;
  if (range.to) return `Hasta el ${formatDay(range.to)}`;
  return 'Elige desde y hasta (o deja uno vacío)';
}

export function MovementsScreen() {
  const { state, commit, saving, notify } = useFinanceSession();
  const colors = useFinanceColors();
  const universe = useUniverse();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useListSort('movements', { key: 'activity', order: 'desc' });
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [error, setError] = useState('');
  const [period, setPeriodState] = useState<Period>(rememberedPeriod);
  const setPeriod = (next: Period) => { rememberedPeriod = next; setPeriodState(next); };
  const range = periodRange(period, today());
  const search = normalized(query);
  const matches = (op: Operation) => normalized(`${op.title} ${op.detail} ${personNameOf(state, op)} ${state.debts.find(item => item.id === op.debtId)?.title ?? ''}`).includes(search);
  const ordered = sortOperationsByDate(state.operations, sort.order).filter(matches);
  const byType = ordered.filter(op => filter === 'all' || (filter === 'cash' && op.cash !== 0) || (filter === 'nocash' && op.cash === 0));
  // El período se aplica al historial; Deudas abiertas y Anulados muestran todo (hay que poder verlos y eliminarlos).
  const found = byType.filter(op => inPeriod(op, range));
  const outside = byType.filter(op => !op.voided).length - found.filter(op => !op.voided).length;
  const voided = ordered.filter(op => op.voided);
  const pending = state.debts.filter(item => !debtVoided(state, item.id) && debtTotals(state, item.id).pending > 0)
    .filter(item => normalized(`${item.title} ${state.people.find(p => p.id === item.personId)?.name ?? ''}`).includes(search));
  const filters = [{ id: 'all', label: 'Todos' }, { id: 'cash', label: 'Con dinero' }, { id: 'nocash', label: 'Sin dinero' }, { id: 'pending', label: 'Deudas abiertas' }, { id: 'voided', label: `Anulados${voided.length ? ` (${voided.length})` : ''}` }];
  return <ScreenFrame title="Movimientos" icon="movements" register={{ kind: 'record' }}>
    <Input label="Buscar movimientos" value={query} onChangeText={setQuery} maxLength={FieldLimits.search} placeholder="Título, detalle o persona" />
    <ButtonGrid columns={3}>{filters.map(option => <Chip key={option.id} label={option.label} selected={filter === option.id}
      onPress={() => { setFilter(option.id); setConfirmPurge(false); setError(''); }} />)}</ButtonGrid>
    <Inactive when={filter === 'pending' || filter === 'voided'}>
      <View style={ui.column}>
        <Copy variant="label" tone="textSecondary">Período</Copy>
        <ButtonGrid columns={2}>{periodOptions.map(option => <Chip key={option.kind} label={option.label} selected={period.kind === option.kind}
          onPress={() => setPeriod({ ...period, kind: option.kind })} />)}</ButtonGrid>
        {period.kind === 'custom' && <>
          <DateField label="Desde" optional value={period.from} onChange={from => setPeriod({ ...period, from })} />
          <DateField label="Hasta" optional value={period.to} onChange={to => setPeriod({ ...period, to })} />
        </>}
      </View>
    </Inactive>
    <Inactive when={filter === 'pending'}><SortBar options={movementSorts} value={sort} onChange={setSort} /></Inactive>
    {filter === 'pending' ? <Surface><Copy variant="section">Deudas abiertas · {pending.length}</Copy><DebtList debts={pending} /></Surface>
      : filter === 'voided' ? <Surface>
        <Copy variant="section">Anulados · {voided.length}</Copy>
        <Help label="¿Qué son?">Registros equivocados que ya no cuentan en ningún saldo. Puedes eliminarlos definitivamente; esta acción no se puede deshacer.</Help>
        {voided.length > 0 && (!confirmPurge
          ? <ActionButton label={`Eliminar todos los anulados (${voided.length})`} variant="danger" onPress={() => setConfirmPurge(true)} />
          : <View style={[ui.column, styles.dangerBox, { borderColor: colors.danger }]}>
            <Copy>Se eliminarán definitivamente {voided.length} movimientos anulados (y las deudas cuyo inicio esté anulado). No afecta a ningún saldo y no se puede deshacer.</Copy>
            {!!error && <ErrorText>{error}</ErrorText>}
            <ButtonGrid columns={2}>
              <ActionButton label="Cancelar" disabled={saving} onPress={() => setConfirmPurge(false)} />
              <ActionButton label={saving ? 'Eliminando…' : 'Eliminar definitivamente'} variant="dangerSolid" disabled={saving} onPress={async () => {
                const failure = await commit({ type: 'purge', id: sessionId(), operationIds: voided.map(op => op.id) });
                if (failure) { setError(failure); return; }
                setConfirmPurge(false); notify('Anulados eliminados.');
              }} />
            </ButtonGrid>
          </View>)}
        <OperationList operations={voided} showVoided collapse={false} />
      </Surface>
      : <Surface><Copy variant="section">Historial · {found.filter(op => !op.voided).length}</Copy>
        <Copy variant="label" tone="textSecondary">{periodText(period, range)}{outside > 0 ? ` · ${outside} fuera de este período` : ''}</Copy>
        {outside > 0 && found.length === 0 && <LinkButton icon="sortTime" label="Ver todas las fechas" onPress={() => setPeriod({ ...period, kind: 'all' })} />}
        <Help label="Cómo leer el historial">Cada fila es un hecho. El importe en verde entró a Mi dinero y en naranja salió; en gris no movió dinero (por ejemplo, registrar una deuda que ya existía). Un cobro repartido entre varias deudas aparece en una sola fila.</Help>
        <OperationList operations={found} /></Surface>}
  </ScreenFrame>;
}

// ───────────── Deuda ─────────────
export function DebtScreen() {
  const id = param(useLocalSearchParams<{ id: string }>().id);
  const { state, commit, notify } = useFinanceSession();
  const universe = useUniverse();
  const debt = state.debts.find(item => item.id === id);
  if (!debt) return <ScreenFrame title="Deuda" back="Volver"><NotFound what="la deuda" /></ScreenFrame>;
  const person = state.people.find(item => item.id === debt.personId);
  const totals = debtTotals(state, debt.id);
  const opening = state.operations.find(op => op.debtId === debt.id && op.kind === 'opening');
  const voided = debtVoided(state, debt.id);
  const receivable = debt.direction === 'receivable';
  return <ScreenFrame title={debt.title} icon="debtItem" subtitle={`${person?.name ?? 'Sin persona'} · ${receivable ? 'Me debe' : 'Debo'}`} back={person?.name ?? universe.title}>
    <Surface>
      <View style={ui.row}>
        {voided ? <Badge label="Anulada" tone="danger" /> : totals.pending === 0 ? <Badge label="Saldada" tone="income" /> : <Badge label="Abierta" />}
        {debt.mandatory && !voided && <Badge label="Obligatorio" tone="expense" />}
      </View>
      <Copy variant="label" tone="textSecondary">Falta</Copy>
      <Copy variant="amount" tone={totals.pending === 0 ? 'textSecondary' : receivable ? 'income' : 'expense'}>{formatMoney(totals.pending)}</Copy>
      <Copy variant="secondary">Total {formatMoney(totals.total)} · {receivable ? 'Cobrado' : 'Pagado'} {formatMoney(totals.settled)}{totals.forgiven ? ` · Perdonado ${formatMoney(totals.forgiven)}` : ''}</Copy>
      {!!opening?.detail && <Copy variant="secondary" tone="textSecondary">{opening.detail}</Copy>}
      {!!opening && sharedParts(state, opening.commandId).length > 0 && <LinkButton label="Parte de un gasto compartido · Ver reparto" onPress={() => universe.openOperation(opening.id, debt.title)} />}
      <Copy variant="label" tone="textSecondary">Inició el {formatDay(opening?.effectiveDate ?? '')}{debt.dueDate ? ` · Vence el ${formatDay(debt.dueDate)}` : ''}</Copy>
      {voided ? <Copy tone="textSecondary">Esta deuda se anuló porque su registro inicial era un error. Ya no cuenta en los saldos.</Copy> : <>
        <ButtonGrid>
          {totals.pending > 0
            ? <ActionButton icon={receivable ? 'collect' : 'pay'} label={receivable ? 'Registrar cobro' : 'Registrar pago'} primary onPress={() => universe.openForm({ kind: 'settle', debtId: debt.id })} />
            : <ActionButton icon="reopen" label="Reabrir deuda" primary onPress={() => universe.openForm({ kind: 'reopen', debtId: debt.id })} />}
          {totals.pending > 0 && <ActionButton icon="increase" label="Ampliar deuda" onPress={() => universe.openForm({ kind: 'increase', debtId: debt.id })} />}
          {totals.pending > 0 && <ActionButton icon="forgive" label="Perdonar parte" onPress={() => universe.openForm({ kind: 'forgive', debtId: debt.id })} />}
          <ActionButton icon="edit" label="Editar deuda" onPress={() => universe.openForm({ kind: 'editDebt', debtId: debt.id })} />
        </ButtonGrid>
        {debt.direction === 'payable' && <Toggle label="Pago obligatorio" value={debt.mandatory} onChange={async value => {
          const failure = await commit({ type: 'mandatory', id: sessionId(), debtId: debt.id, value });
          notify(failure ?? (value ? 'Marcado como obligatorio.' : 'Ya no es obligatorio.'));
        }} />}
        <Help>{`${debt.direction === 'payable' ? 'Lo que falta de un pago obligatorio se resta en «Después de obligaciones». ' : ''}Perdonar reduce la deuda sin que entre dinero. Para quitar un cobro o pago equivocado, ábrelo en la historia y anúlalo.`}</Help>
      </>}
    </Surface>
    <Surface><Copy variant="section">Historia de esta deuda</Copy><OperationList operations={sortedOperations(state.operations.filter(op => op.debtId === debt.id))} collapse={false} /></Surface>
  </ScreenFrame>;
}

// ───────────── Movimiento ─────────────
export function OperationScreen() {
  const id = param(useLocalSearchParams<{ id: string }>().id);
  const { state, commit, saving, notify } = useFinanceSession();
  const colors = useFinanceColors();
  const universe = useUniverse();
  const [mode, setMode] = useState<'idle' | 'void' | 'purge'>('idle');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const operation = state.operations.find(item => item.id === id);
  if (!operation) return <ScreenFrame title="Movimiento" back="Volver"><NotFound what="el movimiento" /></ScreenFrame>;
  const linked = state.debts.find(item => item.id === operation.debtId);
  const group = groupOf(state, operation);
  const parts = group.parts;
  const voidSet = voidGroup(state, operation.id);
  const grouped = parts.length > 1;
  const groupCash = parts.reduce((sum, item) => sum + item.cash, 0);
  const shared = group.kind === 'shared' ? sharedSummary(state, parts) : undefined;
  const transfer = group.kind === 'transfer';
  const groupTotal = !grouped || groupCash !== 0 ? undefined : transfer ? parts[0].amount : shared ? shared.headline
    : parts.filter(item => group.kind === 'payment' || state.debts.find(debt => debt.id === item.debtId)?.direction === 'receivable').reduce((sum, item) => sum + item.amount, 0);
  const groupName = transfer ? `Transferencia · ${transferRoute(state, parts)}` : group.kind === 'shared' ? 'Gasto compartido' : group.kind === 'offset' ? `${personNameOf(state, operation)} · Cruce de cuentas` : `${personNameOf(state, operation)} · ${kindLabelOf(state, operation)}`;
  const cash = voidSet.reduce((sum, op) => sum + op.cash, 0);
  const all = financeTotals(state);
  const scope = purgeScope(state, [operation.id]);
  const backLabel = universe.title;
  return <ScreenFrame title={operation.title} subtitle={groupName} back={backLabel}>
    <Surface>
      {!!operation.voided && <Badge label="Anulado" tone="danger" />}
      <MovementAmount op={operation} cash={grouped ? groupCash : undefined} total={groupTotal} variant="amount" />
      {!operation.voided && <Copy variant="label" tone="textSecondary">{transfer ? 'Pasó de una fuente a otra · Mi dinero no cambia'
        : operation.cash === 0 ? 'No movió dinero' : `${(grouped ? groupCash : operation.cash) > 0 ? 'Entró a' : 'Salió de'} ${sourceNameOf(state, operation) ?? 'Mi dinero'}`}</Copy>}
      {shared && <View style={[styles.parts, { borderColor: surfaceBorder(colors) }]}>
        <Copy variant="label" tone="textSecondary">Gasto compartido · pagó {shared.payer}</Copy>
        <Copy variant="secondary">Mi parte: {formatMoney(shared.myShare)}{shared.payable ? ' (incluida en lo que debo)' : ''}</Copy>
        {shared.owedToMe > 0 && <Copy variant="secondary">Cobrado {formatMoney(shared.collected)} de {formatMoney(shared.owedToMe)} · Falta {formatMoney(shared.owedToMe - shared.collected)}</Copy>}
      </View>}
      {transfer && <View style={{ gap: Space.xs }}>
        {parts.map(part => <View key={part.id} style={[ui.row, { flexWrap: 'nowrap' }]}>
          <View style={ui.grow}><Copy variant="secondary">{part.cash < 0 ? 'Sale de' : 'Entra en'} {state.sources.find(source => source.id === sourceOf(part))?.name ?? '?'}</Copy></View>
          <Copy variant="secondary" tone={part.cash < 0 ? 'expense' : 'income'}>{signed(part.cash)}</Copy>
        </View>)}
      </View>}
      {grouped && !transfer && <View style={{ gap: Space.xs }}>
        <Copy variant="label" tone="textSecondary">{group.kind === 'shared' ? 'Partes' : group.kind === 'offset' ? `Se cruzó en ${parts.length} deudas` : `Repartido en ${parts.length} deudas`}</Copy>
        {parts.map(part => {
          const debt = state.debts.find(item => item.id === part.debtId);
          const who = state.people.find(person => person.id === debt?.personId)?.name;
          const side = debt?.direction === 'receivable' ? 'Me debe' : 'Le debo';
          if (!debt) return <View key={part.id} style={[ui.row, { flexWrap: 'nowrap' }]}>
            <View style={ui.grow}><Copy variant="secondary">Mi parte · gasto</Copy></View><Copy variant="secondary">{formatMoney(part.amount)}</Copy></View>;
          const pending = debtTotals(state, debt.id).pending;
          return <ListRow key={part.id} label={`${group.kind === 'shared' ? `${who ?? 'Sin persona'}, ${side.toLowerCase()}` : debt.title}, ${formatMoney(part.amount)}. ${pending === 0 ? 'Saldada' : `Falta ${formatMoney(pending)}`}`} onPress={() => universe.openDebt(debt.id, operation.title)}>
            <View style={[ui.row, { flexWrap: 'nowrap' }]}>
              <View style={ui.grow}><Copy variant="secondary">{group.kind === 'shared' ? `${who ?? 'Sin persona'} · ${side}` : group.kind === 'offset' ? `${side} · ${debt.title}` : debt.title}</Copy></View>
              <Copy variant="secondary">{formatMoney(part.amount)}</Copy>
            </View>
            <Copy variant="label" tone="textSecondary">{pending === 0 ? 'Saldada' : `Falta ${formatMoney(pending)}`}</Copy>
          </ListRow>;
        })}
      </View>}
      {!!operation.voided && <Copy tone="textSecondary">Anulado el {formatLocalStamp(operation.voided.at)} · {operation.voided.reason}.{operation.cash === 0 ? '' : ` Antes: ${signed(grouped ? groupCash : operation.cash)} en Mi dinero.`}</Copy>}
      <Copy>{operation.detail || 'Sin detalle adicional.'}</Copy>
      <Receipt>
        <ReceiptLine label="Fecha" value={formatDay(operation.effectiveDate)} />
        <ReceiptLine label="Registrado" tone="textSecondary" value={formatLocalStamp(operation.recordedAt)} />
        {operation.cash !== 0 && !transfer && state.sources.length > 1 && <ReceiptLine label="Fuente" tone="textSecondary" value={sourceNameOf(state, operation) ?? 'Mi dinero'} />}
        {linked && !grouped && <ReceiptLine label={`Deuda · ${linked.title}`} value={`Falta ${formatMoney(debtTotals(state, linked.id).pending)}`} />}
      </Receipt>
      {linked && !grouped && <ActionButton label="Ver la deuda" onPress={() => universe.openDebt(linked.id, operation.title)} />}
      {operation.revisions?.map((revision, index) => <View key={index} style={[{ gap: Space.xxs }, styles.revision, { borderLeftColor: surfaceBorder(colors) }]}>
        <Copy variant="cardTitle">{revision.title === 'Edición' ? 'Edición' : `Corrección · ${revision.title}`}</Copy>
        {revision.before !== revision.after && <Copy>Importe: {formatMoney(revision.before)} → {formatMoney(revision.after)}</Copy>}
        {!!revision.detail && <Copy variant="secondary">{revision.detail}</Copy>}<Copy variant="label" tone="textSecondary">{formatLocalStamp(revision.recordedAt)}</Copy>
      </View>)}

      {!operation.voided && mode === 'idle' && <>
        {(operation.kind === 'initial' || operation.kind === 'income' || operation.kind === 'expense') && !transfer && operation.purpose !== 'adjust' &&
          <ActionButton label="Editar movimiento" onPress={() => universe.openForm({ kind: 'editMoney', operationId: operation.id })} />}
        <ActionButton label="Anular este movimiento" variant="danger" onPress={() => { setMode('void'); setError(''); }} />
        <Help label="¿Cuándo anular?">Anular es para registros equivocados: dejan de contar en los saldos. Después podrás eliminarlos definitivamente. Si de verdad te devolvieron dinero, registra un movimiento nuevo.</Help>
      </>}
      {!operation.voided && mode === 'void' && <View style={[ui.column, styles.dangerBox, { borderColor: colors.danger }]}>
        <Copy variant="cardTitle">Anular movimiento</Copy>
        {voidSet.length > 1 && <Copy>Se anularán juntos, porque se registraron en una sola acción: {voidSet.map(op => `${op.title} (${formatMoney(op.amount)})`).join(' + ')}.</Copy>}
        <Copy tone={cash === 0 ? 'textSecondary' : cash > 0 ? 'expense' : 'income'}>Mi dinero: {cash === 0 ? 'sin cambio' : signed(-cash)} · Quedaría en {formatMoney(all.current - cash)}</Copy>
        {voidSet.filter(op => op.kind === 'opening').length > 1 ? <Copy>Se anularán las {voidSet.filter(op => op.kind === 'opening').length} deudas de este registro.</Copy>
          : !!linked && voidSet.some(op => op.kind === 'opening') && <Copy>La deuda «{linked.title}» quedará anulada.</Copy>}
        <Input label="Motivo de la anulación" value={reason} onChangeText={setReason} maxLength={FieldLimits.voidReason} placeholder="Ej.: importe duplicado por error" />
        {!!error && <ErrorText>{error}</ErrorText>}
        <ButtonGrid columns={2}>
          <ActionButton label="Cancelar" disabled={saving} onPress={() => { setMode('idle'); setError(''); }} />
          <ActionButton label={saving ? 'Anulando…' : 'Confirmar anulación'} variant="dangerSolid" disabled={saving} onPress={async () => {
            const failure = await commit({ type: 'void', id: sessionId(), operationId: operation.id, reason, recordedAt: new Date().toISOString() });
            if (failure) { setError(failure); return; }
            setMode('idle'); setReason(''); notify('Movimiento anulado. Ya no cuenta en los saldos.');
          }} />
        </ButtonGrid>
      </View>}
      {!!operation.voided && mode !== 'purge' && <ActionButton label="Eliminar definitivamente" variant="danger" onPress={() => { setMode('purge'); setError(''); }} />}
      {!!operation.voided && mode === 'purge' && <View style={[ui.column, styles.dangerBox, { borderColor: colors.danger }]}>
        <Copy variant="cardTitle">Eliminar definitivamente</Copy>
        <Copy>Se borrará{scope.operationIds.length > 1 ? `n ${scope.operationIds.length} movimientos anulados` : ' este movimiento anulado'}{scope.debtIds.length ? ' y la deuda anulada a la que pertenecen' : ''}. No afecta a ningún saldo y no se puede deshacer.</Copy>
        {!!error && <ErrorText>{error}</ErrorText>}
        <ButtonGrid columns={2}>
          <ActionButton label="Cancelar" disabled={saving} onPress={() => setMode('idle')} />
          <ActionButton label={saving ? 'Eliminando…' : 'Eliminar'} variant="dangerSolid" disabled={saving} onPress={async () => {
            const failure = await commit({ type: 'purge', id: sessionId(), operationIds: [operation.id] });
            if (failure) { setError(failure); return; }
            notify('Eliminado definitivamente.');
            if (router.canGoBack()) router.back();
          }} />
        </ButtonGrid>
      </View>}
    </Surface>
  </ScreenFrame>;
}

// ───────────── Formularios ─────────────
const formIcons: Partial<Record<string, IconName>> = {
  person: 'personAdd', editPerson: 'edit', collect: 'collect', pay: 'pay', increase: 'increase', forgive: 'forgive', correct: 'edit',
  reopen: 'reopen', offset: 'offset', editDebt: 'edit', editMoney: 'edit', source: 'sourceAdd', editSource: 'edit',
  balance: 'balance', transfer: 'transfer', income: 'income', expense: 'expense', record: 'expense', debt: 'debt',
  'payment-in': 'collect', 'payment-out': 'pay', shared: 'shared',
};

export function RecordScreen() {
  const params = useLocalSearchParams<{ kind?: string; personId?: string; debtId?: string; operationId?: string; sourceId?: string }>();
  const { notify } = useFinanceSession();
  const universe = useUniverse();
  const target = { kind: (param(params.kind) || 'record') as FormTarget['kind'], personId: param(params.personId) || undefined, debtId: param(params.debtId) || undefined, operationId: param(params.operationId) || undefined, sourceId: param(params.sourceId) || undefined };
  const { state } = useFinanceSession();
  const [live, setLive] = useState('');
  const [liveIcon, setLiveIcon] = useState<IconName | undefined>();
  const onTitle = useCallback((value: string, icon: IconName) => { setLive(value); setLiveIcon(icon); }, []);
  const settleDebt = state.debts.find(item => item.id === target.debtId);
  const fixedSource = state.sources.find(item => item.id === target.sourceId);
  const fixedPerson = state.people.find(item => item.id === target.personId);
  const subtitle = fixedSource && ['income', 'expense', 'balance', 'transfer'].includes(target.kind) ? (fixedSource.main ? 'Fuente principal' : 'Fuente')
    : fixedPerson && ['debt', 'payment-in', 'payment-out', 'shared'].includes(target.kind) ? fixedPerson.detail || undefined : undefined;
  const title = live || (target.kind === 'person' ? 'Nueva persona' : target.kind === 'editPerson' ? 'Editar persona' : target.kind === 'settle' ? (settleDebt?.direction === 'payable' ? 'Registrar pago' : 'Registrar cobro') : target.kind === 'increase' ? 'Ampliar deuda'
    : target.kind === 'forgive' ? 'Perdonar parte' : target.kind === 'correct' ? 'Corregir importe' : target.kind === 'reopen' ? 'Reabrir deuda'
    : target.kind === 'offset' ? 'Cruzar cuentas' : target.kind === 'editDebt' ? 'Editar deuda' : target.kind === 'balance' ? 'Actualizar saldo' : target.kind === 'editMoney' ? 'Editar movimiento'
    : target.kind === 'source' ? 'Nueva fuente' : target.kind === 'editSource' ? 'Editar fuente' : target.kind === 'transfer' ? 'Transferir'
    : target.kind === 'income' || target.kind === 'expense' || target.kind === 'record' ? `${target.kind === 'income' ? 'Entrada' : 'Salida'} · ${(fixedSource ?? state.sources[0])?.name ?? ''}`
    : target.kind === 'debt' ? (fixedPerson ? `Nueva deuda con ${fixedPerson.name}` : 'Nueva deuda') : target.kind === 'payment-in' ? (fixedPerson ? `Cobro de ${fixedPerson.name}` : 'Cobro')
    : target.kind === 'payment-out' ? (fixedPerson ? `Pago a ${fixedPerson.name}` : 'Pago') : target.kind === 'shared' ? 'Gasto compartido' : 'Nuevo movimiento');
  // Icono del título: el del concepto (el mismo de su botón). En Registrar sigue a la opción elegida.
  const icon: IconName | undefined = liveIcon ?? formIcons[target.kind === 'settle' ? (settleDebt?.direction === 'payable' ? 'pay' : 'collect') : target.kind];
  // Borrador (A1): con algo escrito, Atrás / Cancelar preguntan antes de descartarlo. Al cambiar de pestaña
  // no se pregunta ni se descarta: el formulario espera con lo escrito hasta volver.
  const [draft, setDraft] = useState(false);
  const markDraft = useCallback(() => setDraft(true), []);
  const allowLeave = usePreventRemove(draft, ({ data, repeat }) => {
    if (data.action.type === 'POP_TO_TOP') return;
    confirmDiscard(() => { setDraft(false); repeat(); });
  });
  const saved = (message: string, createdPersonId?: string, undo?: string) => {
    allowLeave();
    notify(message, undo);
    // Persona nueva: se sustituye el formulario por su ficha (Atrás vuelve a donde estabas).
    if (target.kind === 'person' && createdPersonId) router.replace(`${universe.base}/persona/${createdPersonId}?from=${encodeURIComponent(universe.title)}` as never);
    else router.back();
  };
  const wrap = (node: ReactNode) => <DraftContext value={markDraft}>{node}</DraftContext>;
  if (target.kind === 'offset' && target.personId) return wrap(<ScreenFrame title={title} icon={icon} back="Cancelar">
    <OffsetForm personId={target.personId} onCancel={() => router.back()} onSaved={saved} /></ScreenFrame>);
  if (target.kind === 'source' || target.kind === 'editSource') return wrap(<ScreenFrame title={title} icon={icon} back="Cancelar">
    <SourceForm sourceId={target.kind === 'editSource' ? target.sourceId : undefined} onCancel={() => router.back()} onSaved={saved}
      onDeleted={message => { allowLeave(); notify(message); if (router.canDismiss()) router.dismissAll(); else router.back(); }} /></ScreenFrame>);
  if (target.kind === 'editMoney' && target.operationId) return wrap(<ScreenFrame title={title} icon={icon} back="Cancelar">
    <EditMoneyForm operationId={target.operationId} onCancel={() => router.back()} onSaved={saved} /></ScreenFrame>);
  if (target.kind === 'editDebt' && target.debtId) return wrap(<ScreenFrame title={title} icon={icon} back="Cancelar">
    <EditDebtForm debtId={target.debtId} onCancel={() => router.back()} onSaved={saved} /></ScreenFrame>);
  return wrap(<ScreenFrame title={title} icon={icon} subtitle={subtitle} back="Cancelar">
    <FinanceForm target={target} onCancel={() => router.back()} onSaved={saved} onTitle={onTitle} />
  </ScreenFrame>);
}

const styles = StyleSheet.create({
  hero: { borderWidth: Border.regular, borderRadius: Radius.surface, padding: Space.md, gap: Space.xxs },
  projection: { borderTopWidth: Border.regular, paddingTop: Space.xs, gap: Space.hair },
  dangerBox: { borderWidth: Border.regular, borderRadius: Radius.small, padding: Space.sm },
  revision: { borderLeftWidth: Border.selected, paddingLeft: Space.sm },
  parts: { borderWidth: Border.regular, borderRadius: Radius.control, padding: Space.sm, gap: Space.xxs },
  figureLine: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  summaryRow: { flexDirection: 'row', gap: Space.sm, alignItems: 'stretch' },
  summaryCard: { flex: 1, padding: Space.sm, gap: Space.xs, borderRadius: Radius.surface, borderWidth: Border.regular },
  calculation: { borderTopWidth: Border.regular, paddingTop: Space.xs, gap: Space.xxs },
  calculationTerm: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Space.xxs },
  calculationLabel: { flexGrow: 1, flexShrink: 1, flexBasis: '50%' },
  calculationValue: { flexShrink: 1, fontVariant: ['tabular-nums'] },
});
