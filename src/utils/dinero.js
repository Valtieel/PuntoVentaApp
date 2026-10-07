// Convierte lo que escribe el usuario ("5000", "5.000", "1.500,50", "$ 2000") en número.
// Devuelve NaN si no se puede interpretar.
export function parseMonto(texto) {
  if (texto === null || texto === undefined) return NaN;
  let s = String(texto).replace(/[\s$]/g, '');
  if (s === '') return NaN;

  if (s.includes(',')) {
    // Formato argentino: puntos de miles, coma decimal
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.500" o "12.500.000" → separadores de miles
    s = s.replace(/\./g, '');
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

export function formatearMonto(n) {
  const num = Number(n) || 0;
  const decimales = Number.isInteger(num) ? 0 : 2;
  return (
    '$ ' +
    num.toLocaleString('es-AR', {
      minimumFractionDigits: decimales,
      maximumFractionDigits: 2,
    })
  );
}