/**
 * Límites de lo que se escribe (2.3b). Son una ayuda al escribir: se aplican en la interfaz (maxLength)
 * y no en el motor ni al restaurar copias, para que los datos ya guardados o los títulos que arma la app
 * («Transferencia · Banco → Efectivo», «Cobro sin dinero · Ana») sigan siendo válidos.
 * El importe máximo sí lo comprueba parseMoney, el único paso de texto a centavos.
 */
export const FieldLimits = {
  /** Nombre de una persona o empresa. */
  personName: 50,
  /** Referencia para reconocer a la persona. */
  personDetail: 200,
  /** Título de una deuda o un movimiento, y el motivo corto de una corrección. */
  title: 80,
  /** Detalle (texto de varias líneas). */
  detail: 500,
  /** Motivo de una anulación. */
  voidReason: 200,
  /** Nombre de una fuente (se ve en chips y listas). */
  sourceName: 30,
  /** Buscadores. */
  search: 50,
  /** Dígitos enteros que admite la máscara de importe (lo que pase del máximo lo rechaza parseMoney con un mensaje). */
  amountDigits: 9,
  /** Importe máximo de un registro: $999.999,99. Los totales (sumas) sí pueden pasarlo. */
  maxAmountCents: 99_999_999,
} as const;
