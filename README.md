<div align="center">

<img src="assets/images/icon.png" alt="Give &amp; Take logo" width="96" />

# Give & Take

**Offline-first personal debt and money tracker for Android and the web.**
Who owes you, who you owe, and how much money you really have.

React Native · Expo SDK 58 · TypeScript · SQLite

**[⬇ Download the Android APK](https://github.com/VictorHOB/give-and-take/releases/latest)** · [Features](#features) · [Engineering decisions](#engineering-decisions) · [Run it](#run-it) · [En español](#en-español)

</div>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Home: money today, what others owe me and what I owe" width="23%" />
  <img src="docs/screenshots/person.png" alt="A person's page with their balance, actions and open debts" width="23%" />
  <img src="docs/screenshots/split-payment.png" alt="One payment split across two debts" width="23%" />
  <img src="docs/screenshots/home-dark.png" alt="Home in dark mode" width="23%" />
</p>

<p align="center"><sub>Web build at phone width, with sample data. On Android the tabs are native. The interface is in Spanish (Ecuador, USD).</sub></p>

## Why

Most expense apps treat a loan to a friend as just another expense. Give & Take keeps two questions apart: *how much money do I have?* and *what is still pending between people?* You can lend cash, record a favour paid in kind, or split a dinner, and both answers stay right.

There is no account and no server. Data stays on the device.

## Features

- **Debts with people**: what they owe me and what I owe, with optional due dates.
- **Split payments**: one payment can cover several debts. The app suggests an allocation, and you can change the order.
- **Shared expenses**: split a total between several people, whoever paid.
- **Offsetting**: cancel what we owe each other without moving money.
- **My money, by source**: bank, wallet or savings, with transfers between them and balance updates.
- **Safe corrections**: entries are voided or edited with a before/after trail, and the last action can be undone.
- **Backups**: export and import everything as a JSON file.
- **Light and dark themes**, following the system or set by hand.

## Engineering decisions

| Decision | Why |
|---|---|
| **Pure TypeScript domain engine** (`src/domain`) with no React or SQLite | The rules run and are tested in plain Node, with no emulator or test framework |
| **Amounts stored as integer cents** | No floating-point rounding errors |
| **Idempotent actions**: every command has an ID | A double tap or a retry is never applied twice |
| **Planned writes**: `planTransition` compares two states and produces the SQL | An unexpected change is rejected before it reaches the database |
| **One transaction per save** | A save completes in full or not at all |
| **Append-only migrations**, tracked with `PRAGMA user_version` | Installing a new version over the old one keeps the data |
| **Backups validated in full before import** | A damaged file never replaces good data |
| **Accessibility reviewed against WCAG 2.2 AA** | Contrast measured in both themes, with keyboard and screen reader labels covered on the web. A TalkBack pass on Android is still pending |

## Architecture

```
src/
  domain/      Pure rules: engine, money and date formatting, projections, sorting
  data/        SQLite migrations, write planner, repository, backup format
  contexts/    Session state and save queue, theme, last-backup reminder
  components/  Screens, forms and the UI system
  hooks/       Navigation helpers
  app/         Routes (expo-router)
tests/         Domain, write-planner and backup tests
```

An action flows one way: **apply** (domain) → **plan** (SQL writes) → **persist** (one transaction) → **update the screen**.

## Install on Android

Download the APK from the [latest release](https://github.com/VictorHOB/give-and-take/releases/latest) and open it on the phone (Android 7.0 or later, 64-bit ARM). Android will ask you to allow installs from this source.

## Run it

Requires a Node.js version supported by Expo SDK 58.

```bash
npm install
npx expo start        # then press "w" for web or "a" for Android
```

Checks:

```bash
npm run typecheck
npm run test:domain
```

On the web, SQLite needs cross-origin isolation headers. `metro.config.js` sets them for local development, and a hosted build has to send them too.

## Built with AI assistance

I build this app with [Claude Code](https://claude.com/claude-code) under explicit written rules, which are public in [`CLAUDE.md`](CLAUDE.md) and [`AGENTS.md`](AGENTS.md). I decide what gets built and make every commit. The agent proposes and edits, must pass the type check and domain tests, must say what it did not verify, and is blocked from launching builds or releases ([`.claude/settings.json`](.claude/settings.json)).

## En español

**Give & Take** es una app personal para llevar deudas con personas cercanas (lo que me deben y lo que debo) y un poco de finanzas personales. Funciona sin conexión, sin cuenta y sin servidor: los datos se quedan en el dispositivo. Permite repartir un pago entre varias deudas, dividir un gasto, cruzar cuentas, separar el dinero por fuentes y guardar copias de seguridad. La interfaz está en español. [Descargar el APK](https://github.com/VictorHOB/give-and-take/releases/latest).

## License

[MIT](LICENSE)
