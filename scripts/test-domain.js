// Compila las reglas puras a una carpeta temporal y ejecuta tests/domain.test.ts con Node.
// No necesita Jest ni dependencias nuevas: usa el TypeScript del proyecto.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'app-deudas-tests-'));
const tsc = require.resolve('typescript/bin/tsc', { paths: [root] });

try {
  execFileSync(process.execPath, [tsc, '-p', path.join(root, 'tests', 'tsconfig.json'), '--outDir', out], { stdio: 'inherit', cwd: root });
  execFileSync(process.execPath, [path.join(out, 'tests', 'domain.test.js')], { stdio: 'inherit' });
} catch {
  process.exitCode = 1;
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
