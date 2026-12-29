import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { View } from 'react-native';

/**
 * Iconos de la app (2.3b): un concepto = un icono en todas partes (pestaña, título, botón).
 * Android y web: Google Material Symbols. iOS: SF Symbols. Siempre acompañan a un texto,
 * así que son decorativos (no se anuncian); los botones de solo icono llevan su propia etiqueta.
 */
const glyphs = {
  home: ['home', 'house'],
  money: ['savings', 'banknote'],
  people: ['group', 'person.2'],
  person: ['person', 'person'],
  personAdd: ['person_add', 'person.badge.plus'],
  movements: ['receipt_long', 'list.bullet.rectangle'],
  add: ['add', 'plus'],
  income: ['south_west', 'arrow.down.left'],
  expense: ['north_east', 'arrow.up.right'],
  balance: ['edit', 'pencil'],
  transfer: ['currency_exchange', 'arrow.triangle.2.circlepath'],
  source: ['account_balance_wallet', 'creditcard'],
  sourceAdd: ['add_card', 'plus.rectangle.on.rectangle'],
  debt: ['note_add', 'doc.badge.plus'],
  debtItem: ['description', 'doc.text'],
  shared: ['call_split', 'arrow.triangle.branch'],
  collect: ['move_to_inbox', 'tray.and.arrow.down'],
  pay: ['outbox', 'tray.and.arrow.up'],
  offset: ['swap_horiz', 'arrow.left.arrow.right'],
  edit: ['edit_square', 'square.and.pencil'],
  void: ['block', 'nosign'],
  delete: ['delete', 'trash'],
  settings: ['settings', 'gearshape'],
  help: ['help', 'questionmark.circle'],
  projections: ['insights', 'chart.line.uptrend.xyaxis'],
  sortName: ['sort_by_alpha', 'textformat'],
  sortMoney: ['attach_money', 'dollarsign'],
  sortTime: ['history', 'clock.arrow.circlepath'],
  ascending: ['arrow_upward', 'arrow.up'],
  descending: ['arrow_downward', 'arrow.down'],
  search: ['search', 'magnifyingglass'],
  calendar: ['calendar_today', 'calendar'],
  reopen: ['undo', 'arrow.uturn.backward'],
  forgive: ['volunteer_activism', 'hand.raised'],
  increase: ['add_circle', 'plus.circle'],
  settledOff: ['radio_button_unchecked', 'circle'],
  settledOn: ['check_circle', 'checkmark.circle'],
  back: ['arrow_back', 'chevron.left'],
  chevron: ['chevron_right', 'chevron.right'],
} as const;

export type IconName = keyof typeof glyphs;

/** Caja fija del tamaño del icono: aunque la fuente de símbolos tarde en cargar, el texto de al lado no salta. */
export function Icon({ name, size = 18, color }: { name: IconName; size?: number; color: string }) {
  const [android, ios] = glyphs[name];
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <SymbolView accessible={false} name={{ ios, android, web: android } as SymbolViewProps['name']} size={size} tintColor={color} />
  </View>;
}
