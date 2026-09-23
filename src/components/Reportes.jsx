import { useState, useEffect, useCallback } from 'react';
import './Reportes.css';

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function formatearNumero(n) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 1 });
}

function inicioDeHoy() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function inicioDeSemana() {
  const d = inicioDeHoy();
  const dia = d.getDay();
  const diff = dia === 0 ? 6 : dia - 1; // lunes como inicio
  d.setDate(d.getDate() - diff);
  return d;
}

function inicioDeMes() {
  const d = inicioDeHoy();
  d.setDate(1);
  return d;
}

const RANGOS = [
  { id: 'hoy', label: 'Hoy', dias: 1, inicio: inicioDeHoy },
  { id: 'semana', label: 'Esta semana', dias: 7, inicio: inicioDeSemana },
  { id: 'mes', label: 'Este mes', dias: null, inicio: inicioDeMes },
];

const DIAS_LABEL = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function Reportes() {
  const [rango, setRango] = useState('semana');
  const [comparacion, setComparacion] = useState(null);
  const [masVendidos, setMasVendidos] = useState([]);
  const [stockBajo, setStockBajo] = useState([]);
  const [diasActual, setDiasActual] = useState([]);
  const [diasAnterior, setDiasAnterior] = useState([]);

  const cargarDatos = useCallback(async () => {
    const rangoActual = RANGOS.find((r) => r.id === rango);
    const inicioActual = rangoActual.inicio();
    const desde = inicioActual.toISOString();
    const hasta = new Date().toISOString();

    const duracionMs = new Date(hasta) - inicioActual;
    const inicioAnterior = new Date(inicioActual.getTime() - duracionMs);
    const desdeAnterior = inicioAnterior.toISOString();
    const hastaAnterior = inicioActual.toISOString();

    const [comp, top, bajo, porDiaActual, porDiaAnterior] = await Promise.all([
      window.api.reportes.comparar({ desde, hasta, desdeAnterior, hastaAnterior }),
      window.api.reportes.masVendidos({ desde, hasta, limite: 7 }),
      window.api.stock.bajo(),
      window.api.reportes.porDia({ desde, hasta }),
      window.api.reportes.porDia({ desde: desdeAnterior, hasta: hastaAnterior }),
    ]);

    setComparacion(comp);
    setMasVendidos(top);
    setStockBajo(bajo);
    setDiasActual(porDiaActual);
    setDiasAnterior(porDiaAnterior);
  }, [rango]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  if (!comparacion) return null;

  const kpis = [
    {
      label: 'Ventas',
      value: comparacion.actual.cantidad,
      delta: comparacion.deltaVentas,
      prev: `vs ${comparacion.anterior.cantidad} período anterior`,
    },
    {
      label: 'Facturado',
      value: formatearPrecio(comparacion.actual.total),
      delta: comparacion.deltaTotal,
      prev: `vs ${formatearPrecio(comparacion.anterior.total)}`,
    },
    {
      label: 'Ganancia neta',
      value: formatearPrecio(comparacion.actual.ganancia),
      delta: comparacion.deltaGanancia,
      prev: `vs ${formatearPrecio(comparacion.anterior.ganancia)}`,
    },
  ];

  // Armamos hasta 7 columnas para el gráfico, alineando por posición de día
  const cantColumnas = Math.min(Math.max(diasActual.length, diasAnterior.length, 1), 7);
  const maxTotal = Math.max(
    ...diasActual.map((d) => d.total || 0),
    ...diasAnterior.map((d) => d.total || 0),
    1
  );

  const columnas = Array.from({ length: cantColumnas }).map((_, i) => {
    const actual = diasActual[i];
    const anterior = diasAnterior[i];
    const fechaLabel = actual ? DIAS_LABEL[new Date(actual.dia).getDay()] : '';
    return {
      label: fechaLabel,
      totalActual: actual ? actual.total : 0,
      totalAnterior: anterior ? anterior.total : 0,
      hActual: Math.max(4, Math.round(((actual ? actual.total : 0) / maxTotal) * 140)),
      hAnterior: Math.max(2, Math.round(((anterior ? anterior.total : 0) / maxTotal) * 140)),
    };
  });

  const totalMasVendido = masVendidos[0]?.total_vendido || 1;

  return (
    <div className="rep-root">
      <div className="rep-header">
        <div>
          <h1 className="rep-title">Reportes</h1>
          <span className="rep-subtitle">Comparado con el período anterior equivalente</span>
        </div>
        <div className="rep-tabs">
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
      </div>

      <div className="rep-kpis">
        {kpis.map((k) => {
          const up = k.delta >= 0;
          return (
            <div key={k.label} className="rep-kpi-card">
              <span className="rep-kpi-label">{k.label}</span>
              <span className="rep-kpi-value">{k.value}</span>
              <div className="rep-kpi-row">
                <span className={`rep-kpi-chip ${up ? 'up' : 'down'}`}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: up ? 'none' : 'rotate(180deg)' }}>
                    <path d="M12 19V5" />
                    <path d="M6 11l6-6 6 6" />
                  </svg>
                  {Math.abs(k.delta)}%
                </span>
                <span className="rep-kpi-prev">{k.prev}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rep-grid">
        <div className="rep-col-left">
          <div className="rep-chart-card">
            <div className="rep-chart-header">
              <span className="rep-chart-title">Facturación por día</span>
              <div className="rep-chart-legend">
                <span><span className="rep-dot accent" />Este período</span>
                <span><span className="rep-dot border" />Período anterior</span>
              </div>
            </div>
            <div className="rep-chart-bars">
              {columnas.map((c, i) => (
                <div key={i} className="rep-chart-col">
                  <div className="rep-chart-bar-pair">
                    <span className="rep-bar-actual" style={{ height: c.hActual }} />
                    <span className="rep-bar-anterior" style={{ height: c.hAnterior }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="rep-chart-labels">
              {columnas.map((c, i) => (
                <span key={i}>{c.label}</span>
              ))}
            </div>
          </div>

          <div className="rep-alertas-card">
            <div className="rep-card-header">
              <span className="rep-card-title">
                <span className="rep-dot danger" />
                Stock bajo
              </span>
            </div>
            {stockBajo.length === 0 ? (
              <div className="rep-empty">Todos los productos tienen stock suficiente.</div>
            ) : (
              stockBajo.slice(0, 5).map((p) => (
                <div key={p.id} className="rep-alerta-row">
                  <span className="rep-alerta-nombre">{p.nombre}</span>
                  <span className="rep-alerta-stock">
                    {formatearNumero(p.stock)}{p.unidad === 'kg' ? ' kg' : ''}
                  </span>
                  <span className="rep-alerta-min">
                    mínimo {formatearNumero(p.stock_minimo)}{p.unidad === 'kg' ? ' kg' : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rep-top-card">
          <div className="rep-card-header">
            <span className="rep-card-title">Más vendidos</span>
            <span className="rep-card-sub">por total</span>
          </div>
          {masVendidos.length === 0 ? (
            <div className="rep-empty">No hay ventas registradas en este período.</div>
          ) : (
            masVendidos.map((p, i) => (
              <div key={p.id} className="rep-top-row">
                <span className="rep-top-rank">{i + 1}</span>
                <div className="rep-top-mid">
                  <span className="rep-top-nombre">{p.nombre}</span>
                  <span className="rep-top-bar-track">
                    <span
                      className="rep-top-bar-fill"
                      style={{ width: `${Math.round((p.total_vendido / totalMasVendido) * 100)}%` }}
                    />
                  </span>
                </div>
                <div className="rep-top-right">
                  <span className="rep-top-total">{formatearPrecio(p.total_vendido)}</span>
                  <span className="rep-top-qty">
                    {formatearNumero(p.cantidad_vendida)} {p.unidad === 'kg' ? 'kg' : 'u'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default Reportes;