# Give and Take — guía para Claude Code

@AGENTS.md

App personal para llevar **deudas con personas cercanas** (lo que me deben y lo que debo) y un poco de **finanzas personales** ("Mi dinero"). Nombre oficial "Give and Take"; bajo el ícono "Give & Take". Idioma de la interfaz y de la documentación: **español** (Ecuador, USD).

Versión actual: **2.5** (en `app.json`: 2.5.0): logo GT en iconos y pantalla de carga, campo enfocado arriba del teclado e interruptor «Saldadas» en la ficha de persona. La **2.4** (2.4.0; incluye lo que se llamó 2.3c): arreglos 5 a 8 de la auditoría visual unslop (Personas en filas, dos pesos de letra, firma «recibo», tema claro cálido), el paquete de accesibilidad (revisión del 07/12), el ancho web de 800 px, el botón flotante más bajo, el plugin de Expo sin permiso para compilar y el paquete móvil del 07/12 (aviso al salir de un formulario, «Última copia», filas que se leen enteras, copiar importes y APK solo arm64; `APP_EXT/revision-movil-2026-12-07.md`). La 2.3b (2.3.1) es el commit `11470cb`. La 2.3a (2.3.0, commit `fd5a991`) está guardada en `APP_EXT/VISUALES 2.3a` (código y capturas). Las entregas se nombran 2.3a, 2.3b…; `app.json` sigue con números (2.3.0, 2.3.1…). Expo SDK 58 · React Native 0.88 · TypeScript · expo-router · expo-sqlite.

## Cómo trabajamos (reglas del usuario)

- **El usuario hace los commits.** Claude explica, propone y edita; no hace `git commit` ni `push` salvo que se le pida.
- Al terminar, **informa con honestidad qué se verificó y qué no** (por ejemplo, "probado en web, no en Android").
- Antes de dar algo por terminado: `npm run typecheck` y `npm run test:domain`. Ojo: `npx expo lint` **instala ESLint por su cuenta** (no está configurado en el proyecto); no ejecutarlo sin que el usuario apruebe esa instalación.
- **Prohibido lanzar compilaciones o publicaciones de EAS** (`eas build`, `submit`, `update`, `workflow:run`), ni por consola ni por el MCP de Expo. Las lanza solo el usuario; Claude puede darle el comando. Bloqueado también en `.claude/settings.json` (`permissions.deny`).
- Plugin oficial de Expo (`expo@claude-plugins-official`) instalado con alcance de proyecto: usar sus skills para consultar SDK 58, router, EAS Hosting y actualizaciones. Su telemetría está apagada (es opcional) y debe seguir así.
- Instalar paquetes **solo con `npx expo install <paquete>`** y avisando antes (sube el peso del APK y puede requerir un APK nuevo).
- No subir ni versionar copias reales del usuario (`give-and-take-*.json`). Se leen solo para análisis.
- Para cambios grandes: proponer primero, preguntar lo que no esté claro y avisar si algo es sobre-diseño.
- Ayudas y textos de la app: **ejemplos genéricos** (Ana, Luis, una cena), no los casos personales del usuario.

## Documentación del proyecto (fuera del repo)

`../../APP_EXT/` (es decir, `App_deudas/APP_EXT`) guarda decisiones, revisiones y entregas. Leer antes de cambios grandes:

- `v2-entrega-2026-11-25.md`: **estado más reciente**, con V2, simplificación, casos reales, 2.1 y la tabla de pendientes.
- `revision-4-familiar-2026-12-01.md`: 2.3b (iconos, botón flotante, ordenar/filtrar, pestañas a la raíz, tono), con el consejo y lo pendiente.
- `versiones-y-retroalimentacion.md`: comentarios de **otras personas** por versión (desde la 2.3), con análisis, calificación y estado. Los del autor no van aquí.
- `v1-entrega-2026-11-25.md`: persistencia SQLite y anulación.
- `cabeceras-movimientos-y-ciclo-de-vida.md`: modelo deuda/movimiento, anular/eliminar/corregir.
- `revision-nielsen-interactividad-2026-11-25.md`, `revision-2-simplificacion-2026-11-26.md`.
- `logo-estudio-2026-12-15.md` + `logo-2026-12-15/`: estudio del logo. `logo-final/`: SVG maestros y `generar-iconos.py` (`python generar-iconos.py <ruta de assets/images>`), que crea todos los iconos; no retocar los PNG a mano. El fondo y el ancho de la pantalla de carga están en `app.json` y deben coincidir con `animated-icon.tsx`.
- `sqlite-paso-a-paso.md`, `decision-tecnica-y-plan-v1.md`.

## Arquitectura

```
src/domain/       Reglas puras (sin React ni SQLite). Se prueban en Node.
  finance.ts      Tipos, acciones y motor applyFinanceAction. Importes en CENTAVOS.
  format.ts       formatMoney (es-EC, USD), fechas.
  money-overview.ts  Las proyecciones de Mi dinero.
  limits.ts       FieldLimits (2.3b): largo máximo de cada campo (solo interfaz, maxLength) e importe máximo $999.999,99 (lo comprueba parseMoney).
  sorting.ts      Ordenar/filtrar listas (2.3b): sortPeople (nombre · dinero neto · última actividad), filterPeople, sortOperationsByDate; periodRange/inPeriod (período de Movimientos: Este mes por defecto · Mes pasado · Todo · Fechas Desde/Hasta; solo al historial, no a Deudas abiertas ni Anulados).
src/data/
  database.ts     Migraciones numeradas + PRAGMA user_version. NUNCA editar una migración publicada; solo añadir.
  transition.ts   planTransition(prev, next, action): calcula las escrituras SQL. Rechaza cambios no previstos.
  finance-repository.ts  load / persistWrites (una transacción) / restoreAll.
  backup.ts       Formato JSON de copia {app, format:1, schemaVersion, data}; parseBackup valida estrictamente.
  backup-file(.web).ts   Guardar/elegir archivo (nativo: expo-file-system; web: Blob/input).
src/contexts/
  finance-session.tsx  Estado global; commit() en cola: aplica → planifica → persiste → setState. notify/Deshacer.
  app-theme.tsx + theme-storage(.web).ts  Tema Sistema/Claro/Oscuro (kv-store nativo; localStorage en web).
  last-backup.ts + backup-stamp-storage(.web).ts  Fecha de la última copia guardada fuera de la app (markBackupDone, useLastBackup); aviso en Inicio a los 7 días.
src/components/
  finance-screens.tsx  Pantallas: Inicio, Configuración, Personas, Persona, Movimientos, Deuda, Movimiento, Registrar.
  finance-form.tsx     Formulario de registro por contexto (intent + scope) y acciones de una deuda. Título dinámico (onTitle).
  record-context.tsx   Opciones por contexto (intentsFor), IntentGrid/ModeButton y cabeceras SourceCard/PersonCard que comparten ficha y formulario.
  finance-forms-extra.tsx  Gasto compartido, Cruzar cuentas, Cuadrar saldo, Editar deuda, Editar movimiento.
  finance-lists.tsx    Listas; agrupa registros de varias partes (groupOf: payment/offset/shared).
  finance-ui.tsx       Sistema de UI (Copy, Surface, ActionButton, Chip, ButtonGrid, Help, InfoSheet, Toast, Input, Receipt/ReceiptLine…).
  screen-frame.tsx     Marco común: zona de identidad (‹ Volver, icono + título), barra del universo, scroll arriba al enfocar, espacio para el teclado. Registrar: botón flotante abajo a la derecha en teléfono (nativo o web < 600 px; se oculta con el teclado); en web ancha, junto al título.
  icon.tsx             Icono (expo-symbols: Material Symbols en Android/web, SF en iOS). Un concepto = un icono; caja fija (no salta). Siempre junto a un texto.
  list-controls.tsx    SortBar (criterios exclusivos de icono + sentido de ancho fijo), useListSort (se recuerda en la sesión), Avatar (inicial en círculo).
  tab-stack.tsx        Pila de cada pestaña: al salir de la pestaña vuelve a su raíz (no se recuerda la última ficha).
  app-tabs(.web).tsx   Pestañas: NativeTabs en nativo; Tabs propias en web (volver a tocar la pestaña activa = ir a su raíz).
src/hooks/use-universe.ts  Universo actual (Inicio/Personas/Movimientos) y navegación (openPerson, openDebt, openForm…).
src/app/          Rutas: (home), personas, movimientos; cada una con su Stack y persona/[id], deuda/[id], movimiento/[id], registrar, ajustes.
tests/domain.test.ts  Pruebas del motor, el plan de guardado y las copias (npm run test:domain).
```

Los prototipos (`revision_*.tsx`, `navegacion.tsx`, `explore.tsx`, `people-repository.ts`, `record-intent.ts`, `movement-review.tsx`…) se movieron el 07/12 a `APP_EXT/prototipos-retirados-2026-12-07/`. Todo archivo en `src/app` es una ruta que se publica: no dejar pantallas de prueba ahí.

## Modelo de dominio (lo esencial)

- **Persona**, **Deuda** (cabecera con `direction` fija: `receivable` me deben / `payable` debo; `mandatory` solo en payable) y **Movimiento** (`kind`: initial, income, expense, opening, increase, settle, forgive).
- `amount` es la magnitud y `cash` el efecto con signo en Mi dinero. Mi dinero = suma de `cash` de los movimientos válidos.
- `commandId` agrupa los movimientos de una sola acción. Con `applied` el mismo intento no se aplica dos veces.
- **Anular** excluye del saldo; anula el grupo completo y se bloquea si deja algo incoherente. **Eliminar** solo borra lo ya anulado. **Editar deuda / Editar movimiento** guardan una revisión (antes → después).
- Acciones: `person`, `editPerson`, `record` (entrada/salida con `withCash=false` = histórico, cash 0; ya no admite persona: sin movimientos huérfanos nuevos), `operate`, `mandatory`, `void`, `purge`, `payment` (repartido, `withCash`), `offset` (cruzar cuentas, cash 0, ambos lados suman igual), `shared` (gasto compartido; `withCash=false` con payer 'me' = sin dinero: gasto cash 0 y deudas origin 'previous'), `editDebt`, `editMoney`, `source` / `editSource` / `deleteSource`, `balance` (actualizar saldo), `transfer`.
- **Fuentes** (2.2): `Source` con una principal fija (`source-main`, renombrable, no eliminable; nombres únicos sin importar mayúsculas ni tildes). `sourceOf(op)`: sin `sourceId` = la principal. Mi dinero = suma de las fuentes. Una transferencia son dos movimientos income/expense del mismo `commandId` (`transferParts`) y no cuenta como entrada ni salida. «Saldo inicial» y «Cuadrar saldo» se sustituyeron por «Actualizar saldo» (título «Actualización de saldo a $X», importe = diferencia, `purpose: 'adjust'` desde la migración 4: no cuenta como entrada ni salida y no se edita; `isAdjustment`).
- Reparto de pagos: por defecto, primero la deuda nombrada en el título o detalle y luego las más antiguas (`suggestAllocation`). Si el usuario toca deudas, se usa **su orden** (`allocateInOrder`): las primeras se saldan completas y la última recibe lo que sobra.
- **Registrar por contexto** (2.3): Inicio, Movimientos y fuentes → Entrada · Salida · Actualizar saldo · Transferir; Personas y ficha de persona → Nueva deuda · Gasto compartido / Cobro · Pago (2.3b; lado a lado, «me deben» a la izquierda). La ficha de persona y de fuente se construyen con `intentsFor` (mismo arreglo que el formulario). «Cruzar cuentas» va debajo, a lo ancho, siempre visible y atenuado si no aplica. Desde Inicio, el enlace «¿Es con una persona?» cambia de ámbito. La ficha y el formulario comparten cabecera y orden de botones (misma posición). Textos de datos en **primera persona** («Mi parte», «Me deberán», «Le debo»).
- **Universos** (2.3b): al cambiar de pestaña, la que se deja vuelve a su raíz (TabStack); al entrar, siempre la raíz y arriba.
- **Tono** (2.3b): etiquetas en frase normal (no MAYÚSCULAS), iconos pequeños junto al texto en botones, enlaces y títulos; «Así queda» (antes «AL GUARDAR»); estados vacíos amables.
- **Aspecto** (auditoría unslop, 06/12): sin cajas dentro de cajas (filas y secciones con una línea fina); ayuda en gris y el acento solo para acciones; dos pesos de letra (400 y 600); Personas en filas compactas; la firma es el **recibo** (`Receipt`: línea punteada, «concepto … valor» con el valor a la derecha) en «Así queda» y en el detalle del movimiento; el tema claro usa neutros cálidos de papel y texto en tinta azul. Ver `APP_EXT/auditoria-unslop-2026-12-06.md`.
- **Accesibilidad** (revisión del 07/12, `APP_EXT/revision-frontend-accesibilidad-2026-12-07.md`):
  - Lo atenuado va con `Inactive`: en la web es `inert`, sin foco ni teclado.
  - `Copy variant="section"` es encabezado.
  - Escape cierra ayuda y hojas en la web (`useEscape`).
  - La web declara `lang="es-EC"` al cargar.
  - Enlaces y controles pequeños llevan `hitSlop` (`TouchSlop`): el área de toque llega a unos 48.
  - Contraste AA medido en los dos temas.
- **Medidas fijas:**
  - **Web:** un solo ancho, `Layout.contentWidth` = 800, para la cápsula de la cabecera y para las tarjetas (alineadas al píxel, con `scrollbar-gutter` simétrico).
  - **Botón flotante:** `FloatingBottom` (`constants/theme.ts`) da su distancia al borde; el aviso (Toast) lo sigue.
- **Formularios con datos escritos** (A1, 07/12): `RecordScreen` usa `usePreventRemove`; los `Input` avisan con `DraftContext` y al salir se pregunta con `confirmDiscard`. Tras guardar o eliminar se llama a `allowLeave()`. Al cambiar de pestaña (POP_TO_TOP) no se pregunta.
- **Texto no seleccionable** (Q2, 07/12): `Copy` y `ReceiptLine` no usan `selectable`. Los importes grandes (`amount`, `amountCompact`, `result`) se copian con pulsación larga (`CopyableAmount`, `expo-clipboard`) y avisan «Copiado: …». Se copia solo el número (`1250,50`: sin signo, «$» ni punto de miles), en `moneyCopyText`. No poner esas variantes dentro de una fila pulsable.
- **Campo enfocado arriba** (14/12): en el teléfono, al enfocar un `Input` o una fecha, `ScreenFrame` desplaza la pantalla hasta que el título del campo quede a `RevealMargin` (16 px) del borde superior, donde el teclado no tapa (`RevealField` / `useRevealOnFocus` en `finance-ui.tsx`; se mide con `measureLayout` dentro del contenido). `automaticallyAdjustKeyboardInsets` solo actúa en iOS. Un campo nuevo con su propio `TextInput` debe usar `useRevealOnFocus` (ref en el contenedor con el título).
- **Deudas de una persona** (2.5): por defecto solo las pendientes; el interruptor «Saldadas · N» (`ToggleChip`, a la derecha del título) añade las saldadas al final, para que las pendientes no se muevan. Atenuado si no hay ninguna. Al volver a entrar, empieza apagado. El ojo queda libre para «Ocultar importes».
- **Filas para el lector** (A3, 07/12): la etiqueta de `ListRow` dice la fila entera, con su importe («Ana, me debe $25,50»), no «Ver persona: Ana».
- **Estabilidad visual**: al escribir o tocar una opción, lo de abajo no debe moverse. Notas que cambian con Sí/No → `StableNote` (reserva el alto del texto más largo); estados y sugerencias con altura fija; la vista previa «Así queda» se ve desde el inicio.
- **Nueva deuda** (2.3): dos preguntas independientes. «¿Salió de / Entró a mi dinero?» (Sí, presté · No, ya me debía) → origin money/previous; «¿Ya me pagó? / ¿Ya le pagué?» (Todavía no · Sí) → closure `cash` (el pago siempre con dinero) con fecha propia `closedOn`. Sí + ya pagada = par neto 0 (`creationPair`, «Devuelto al registrar»), no cuenta en Entró/Salió. `closure: historical` solo para datos anteriores. Una deuda ya pagada no lleva obligatorio ni vencimiento y su importe se cambia con «Editar deuda» (no «Corregir»).
- Términos de la interfaz: «Cruzar cuentas», «Actualizar saldo», «Cobro/Pago sin dinero», «No · en especie o histórico», «Fuentes», «Transferir», «Entrada/Salida» (no Ingreso/Gasto), «Total del gasto».
- Importes: `Input money` aplica `maskMoney` (solo dígitos, coma decimal, 2 decimales; al pegar entiende «$ 1.250,50» y «1,250.50»). `parseMoney(texto, allowZero)` acepta «25,» y rechaza más de $999.999,99. Los límites de texto no se exigen en el motor ni al restaurar copias.
- Fechas: se escriben DD/MM/AAAA (solo números, barras automáticas; `maskDay`/`parseDay`) o con el calendario; se guardan AAAA-MM-DD.

## Datos y actualizaciones

- Paquete Android `com.torvichob.giveandtake`. Instalar un APK nuevo **encima** conserva los datos.
- Un cambio de esquema = migración nueva en `database.ts` + prueba + revisar `backup.ts` (schemaVersion) y `restoreAll`.
- La web guarda en el navegador (OPFS), por origen. Para pruebas usar `127.0.0.1:8081` y no tocar los datos del usuario en `localhost`.

## Builds

- EAS, perfil `preview` → APK: `npx eas-cli@latest build -p android --profile preview` (en PowerShell: `npx.cmd`). Plan gratuito: 15 compilaciones de Android al mes.
- Desde el 07/12 el APK se compila solo para `arm64-v8a` (`expo-build-properties` en `app.json`); antes pesaba unos 100 MB con 4 ABI. Pendiente: R8 (minify/shrink), probarlo aparte.

## Pendientes principales

Ver la tabla en `APP_EXT/v2-entrega-2026-11-25.md`. Resumen:
- Verificar en Android la cabecera nativa (con «+»), la alineación ficha → formulario, el selector de fecha, el teclado, el tema y los selectores de archivo.
- Filtro de Movimientos (Movimientos · Deudas + "Ver anulados"), "Más acciones" en la ficha de deuda.
- Compartir por WhatsApp, resumen mensual, opciones de Configuración, recordatorios, CSV, respaldo en Google, tamaño del APK.
- **V3 · Cuentas**: la base ya está en 2.2 (fuentes, saldo por fuente, transferencias, fuente en cada registro con dinero). Falta: pestañas "Cuentas | Últimos movimientos" en Inicio y el saldo de recargas con comisiones.
