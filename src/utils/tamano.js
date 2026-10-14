// Tamaños de letra de toda la app. Se aplican con el zoom de la ventana,
// así que agrandan todas las pantallas por igual.
export const TAMANOS = [
  { clave: 'normal', nombre: 'Normal', zoom: 1 },
  { clave: 'grande', nombre: 'Grande', zoom: 1.15 },
  { clave: 'extra', nombre: 'Extra grande', zoom: 1.3 },
];

export function aplicarTamano(clave) {
  const t = TAMANOS.find((x) => x.clave === clave) || TAMANOS[0];
  try {
    if (window.api && window.api.ventana) window.api.ventana.setZoom(t.zoom);
  } catch (e) {
    // El tamaño de letra nunca debe romper la app
  }
}