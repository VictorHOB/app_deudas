/** Archivos de respaldo en web: descarga con el navegador y selector de archivo. */
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveBackupFile(name: string, content: string): Promise<string | null> {
  download(name, content);
  return `Descargada: ${name}`;
}

/** Copia automática antes de importar: se descarga para que puedas volver atrás. */
export async function keepSafetyCopy(name: string, content: string): Promise<void> {
  download(name, content);
}

export function pickBackupFile(): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? await file.text() : null);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
