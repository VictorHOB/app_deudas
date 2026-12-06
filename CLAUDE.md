# Give and Take — guía para Claude Code

@AGENTS.md

App personal para llevar **deudas con personas cercanas** (lo que me deben y lo que debo) y un poco de **finanzas personales** ("Mi dinero"). Nombre oficial "Give and Take"; bajo el ícono "Give & Take". Idioma de la interfaz y de la documentación: **español** (Ecuador, USD).

Versión actual: **2.3b** (en `app.json`: 2.3.1). La 2.3a (2.3.0, commit `fd5a991`) está guardada en `APP_EXT/VISUALES 2.3a` (código y capturas). Las entregas se nombran 2.3a, 2.3b…; `app.json` sigue con números (2.3.0, 2.3.1…). Expo SDK 58 · React Native 0.88 · TypeScript · expo-router · expo-sqlite.

## Cómo trabajamos (reglas del usuario)

- **El usuario hace los commits.** Claude explica, propone y edita; no hace `git commit` ni `push` salvo que se le pida.
- Al terminar, **informa con honestidad qué se verificó y qué no** (por ejemplo, "probado en web, no en Android").
- Antes de dar algo por terminado: `npm run typecheck` y `npm run test:domain`. Ojo: `npx expo lint` **instala ESLint por su cuenta** (no está configurado en el proyecto); no ejecutarlo sin que el usuario apruebe esa instalación.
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
src/components/
  finance-screens.tsx  Pantallas: Inicio, Configuración, Personas, Persona, Movimientos, Deuda, Movimiento, Registrar.
  finance-form.tsx     Formulario de registro por contexto (intent + scope) y acciones de una deuda. Título dinámico (onTitle).
  record-context.tsx   Opciones por contexto (intentsFor), IntentGrid/ModeButton y cabeceras SourceCard/PersonCard que comparten ficha y formulario.
  finance-forms-extra.tsx  Gasto compartido, Cruzar cuentas, Cuadrar saldo, Editar deuda, Editar movimiento.
  finance-lists.tsx    Listas; agrupa registros de varias partes (groupOf: payment/offset/shared).
  finance-ui.tsx       Sistema de UI (Copy, Surface, ActionButton, Chip, ButtonGrid, Help, InfoSheet, Toast, Input…).
  screen-frame.tsx     Marco común: zona de identidad (‹ Volver, icono + título), barra del universo, scroll arriba al enfocar, espacio para el teclado. Registrar: botón flotante abajo a la derecha en teléfono (nativo o web < 600 px; se oculta con el teclado); en web ancha, junto al título.
  icon.tsx             Icono (expo-symbols: Material Symbols en Android/web, SF en iOS). Un concepto = un icono; caja fija (no salta). Siempre junto a un texto.
  list-controls.tsx    SortBar (criterios exclusivos de icono + sentido de ancho fijo), useListSort (se recuerda en la sesión), Avatar (inicial en círculo).
  tab-stack.tsx        Pila de cada pestaña: al salir de la pestaña vuelve a su raíz (no se recuerda la última ficha).
  app-tabs(.web).tsx   Pestañas: NativeTabs en nativo; Tabs propias en web (volver a tocar la pestaña activa = ir a su raíz).
src/hooks/use-universe.ts  Universo actual (Inicio/Personas/Movimientos) y navegación (openPerson, openDebt, openForm…).
src/app/          Rutas: (home), personas, movimientos; cada una con su Stack y persona/[id], deuda/[id], movimiento/[id], registrar, ajustes.
tests/domain.test.ts  Pruebas del motor, el plan de guardado y las copias (npm run test:domain).
```

Archivos `revision_*.tsx`, `navegacion.tsx`, `explore.tsx`, `people-repository.ts`, `record-intent.ts`, `movement-review.tsx` y similares son **restos de prototipos** que ya no se usan.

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
- El APK pesa unos 100 MB (4 ABI, sin R8). Pendiente: `expo-build-properties` con `buildArchs: ["arm64-v8a"]` y minify/shrink.

## Pendientes principales

Ver la tabla en `APP_EXT/v2-entrega-2026-11-25.md`. Resumen:
- Verificar en Android la cabecera nativa (con «+»), la alineación ficha → formulario, el selector de fecha, el teclado, el tema y los selectores de archivo.
- Filtro de Movimientos (Movimientos · Deudas + "Ver anulados"), "Más acciones" en la ficha de deuda.
- Compartir por WhatsApp, resumen mensual, opciones de Configuración, recordatorios, CSV, respaldo en Google, tamaño del APK.
- **V3 · Cuentas**: la base ya está en 2.2 (fuentes, saldo por fuente, transferencias, fuente en cada registro con dinero). Falta: pestañas "Cuentas | Últimos movimientos" en Inicio y el saldo de recargas con comisiones.
