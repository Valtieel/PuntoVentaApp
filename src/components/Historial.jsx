import { Fragment, useState, useEffect } from 'react';
import Toast from './Toast';
import './Historial.css';

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function formatearNumero(n) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 3 });
}

// Peso: gramos si es menos de 1 kg, kilos si es más
function textoPeso(kg) {
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${formatearNumero(kg)} kg`;
}

// El ajuste va con centavos, porque suele ser de unos pocos pesos
function formatearAjuste(n) {
  const texto = Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '−' : '+'} $ ${texto}`;
}

function formatearFechaHora(iso) {
  const d = new Date(iso);
  const fecha = d.toLocaleDateString('es-AR');
  const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return { fecha, hora };
}

function etiquetaMetodo(m) {
  if (m === 'qr') return 'Transferencia';
  if (m === 'fiado') return 'Fiado';
  return 'Efectivo';
}

function claseMetodo(m) {
  if (m === 'qr') return 'qr';
  if (m === 'fiado') return 'fiado';
  return 'efectivo';
}

function inicioDeHoy() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function inicioDeSemana() {
  const d = inicioDeHoy();
  const dia = d.getDay();
  const diff = dia === 0 ? 6 : dia - 1;
  d.setDate(d.getDate() - diff);
  return d;
}

function inicioDeMes() {
  const d = inicioDeHoy();
  d.setDate(1);
  return d;
}

const RANGOS = [
  { id: 'hoy', label: 'Hoy', inicio: inicioDeHoy },
  { id: 'semana', label: 'Esta semana', inicio: inicioDeSemana },
  { id: 'mes', label: 'Este mes', inicio: inicioDeMes },
  { id: 'todo', label: 'Todo', inicio: null },
];

function Historial() {
  const [rango, setRango] = useState('hoy');
  const [ventas, setVentas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [expandida, setExpandida] = useState(null);
  const [detalle, setDetalle] = useState({});
  const [toast, setToast] = useState(null);

  const mostrarToast = (mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  };

  const rangoParams = () => {
    const rangoActual = RANGOS.find((r) => r.id === rango);
    return rangoActual.inicio
      ? { desde: rangoActual.inicio().toISOString(), hasta: new Date().toISOString() }
      : {};
  };

  const cargarVentas = async () => {
    const data = await window.api.ventas.listar(rangoParams());
    setVentas(data);
  };

  useEffect(() => {
    cargarVentas();
  }, [rango]);

  const toggleExpandir = async (venta) => {
    if (expandida === venta.id) {
      setExpandida(null);
      return;
    }
    setExpandida(venta.id);
    if (!detalle[venta.id]) {
      const items = await window.api.ventas.detalle(venta.id);
      setDetalle((prev) => ({ ...prev, [venta.id]: items }));
    }
  };

  const exportarCSV = async () => {
    const resultado = await window.api.exportar.ventasCSV(rangoParams());
    if (resultado.success) {
      mostrarToast('Ventas exportadas correctamente.', 'ok');
    } else if (resultado.error) {
      mostrarToast(resultado.error);
    }
  };

  const ventasFiltradas = ventas.filter((v) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.trim().toLowerCase();
    return (
      String(v.id).includes(q) ||
      (v.usuario_nombre && v.usuario_nombre.toLowerCase().includes(q)) ||
      (v.cliente_nombre && v.cliente_nombre.toLowerCase().includes(q))
    );
  });

  const totalFiltrado = ventasFiltradas.reduce((s, v) => s + v.total, 0);

  return (
    <div className="hist-root">
      <div className="hist-header">
        <div>
          <h1 className="hist-title">Historial de ventas</h1>
          <span className="hist-subtitle">
            {ventasFiltradas.length} venta{ventasFiltradas.length !== 1 ? 's' : ''} · {formatearPrecio(totalFiltrado)}
          </span>
        </div>
        <div className="hist-header-actions">
          <div className="hist-tabs">
            {RANGOS.map((r) => (
              <button
                key={r.id}
                className={rango === r.id ? 'active' : ''}
                onClick={() => setRango(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button className="hist-btn-exportar" onClick={exportarCSV}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" />
            </svg>
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="hist-search-wrap">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="hist-search-icon">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          className="hist-search"
          placeholder="Buscar por número de venta, usuario o cliente"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      <div className="hist-table-wrap">
        {ventasFiltradas.length === 0 ? (
          <div className="hist-empty">No hay ventas registradas en este período.</div>
        ) : (
          <table className="hist-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Fecha</th>
                <th>Hora</th>
                <th>Usuario</th>
                <th>Método</th>
                <th className="right">Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ventasFiltradas.map((v) => {
                const { fecha, hora } = formatearFechaHora(v.fecha);
                const abierta = expandida === v.id;
                return (
                  <Fragment key={v.id}>
                    <tr className={`hist-row ${abierta ? 'open' : ''}`} onClick={() => toggleExpandir(v)}>
                      <td className="hist-num">#{String(v.id).padStart(6, '0')}</td>
                      <td>{fecha}</td>
                      <td className="hist-mono">{hora}</td>
                      <td>{v.usuario_nombre || '—'}</td>
                      <td>
                        <span className={`hist-metodo ${claseMetodo(v.metodo_pago)}`}>
                          {etiquetaMetodo(v.metodo_pago)}
                        </span>
                        {v.metodo_pago === 'fiado' && v.cliente_nombre && (
                          <span className="hist-cliente">{v.cliente_nombre}</span>
                        )}
                      </td>
                      <td className="right hist-total">{formatearPrecio(v.total)}</td>
                      <td className="hist-chevron">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: abierta ? 'rotate(180deg)' : 'none' }}>
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </td>
                    </tr>
                    {abierta && (
                      <tr className="hist-detalle-row">
                        <td colSpan={7}>
                          <div className="hist-detalle">
                            {!detalle[v.id] ? (
                              <span className="hist-detalle-loading">Cargando...</span>
                            ) : (
                              detalle[v.id].map((item) => {
                                // Por kg: si el backend no mandó la unidad, se supone kg cuando la cantidad tiene decimales
                                const esKg = item.producto_unidad
                                  ? item.producto_unidad === 'kg'
                                  : !Number.isInteger(item.cantidad);
                                const ajuste = item.ajuste || 0;
                                const subtotal =
                                  item.cantidad * item.precio_unitario - (item.descuento || 0) + ajuste;
                                return (
                                  <Fragment key={item.id}>
                                    <div className="hist-detalle-item">
                                      <span className="hist-detalle-nombre">{item.producto_nombre}</span>
                                      <span className="hist-detalle-cantidad">
                                        {esKg
                                          ? `${textoPeso(item.cantidad)} × ${formatearPrecio(item.precio_unitario)}/kg`
                                          : `${formatearNumero(item.cantidad)} × ${formatearPrecio(item.precio_unitario)}`}
                                      </span>
                                      <span className="hist-detalle-subtotal">{formatearPrecio(subtotal)}</span>
                                    </div>
                                    {item.descuento > 0 && (
                                      <div className="hist-detalle-oferta">
                                        Oferta {item.promocion_nombre || ''}: − {formatearPrecio(item.descuento)} (ya descontado)
                                      </div>
                                    )}
                                    {Math.abs(ajuste) >= 0.005 && (
                                      <div className="hist-detalle-ajuste">
                                        Ajuste por redondeo del peso: {formatearAjuste(ajuste)} (ya incluido)
                                      </div>
                                    )}
                                  </Fragment>
                                );
                              })
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Historial;