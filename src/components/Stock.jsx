import { useState, useEffect } from 'react';
import Modal from './Modal';
import Toast from './Toast';
import './Stock.css';

const MOTIVOS_RAPIDOS = ['Llegó mercadería', 'Vencido', 'Roto', 'Consumo propio'];

function formatearNumero(n) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
}

// Stock y cantidades: los productos por kg se muestran al gramo (hasta 3 decimales), sin ceros de más
function formatearCantidad(n, unidad) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: unidad === 'kg' ? 3 : 2 });
}

function formatearFecha(f) {
  if (!f) return '—';
  const [y, m, d] = f.split('-');
  return `${d}/${m}/${y}`;
}

function Stock() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [categoriaActiva, setCategoriaActiva] = useState('Todos');
  const [busqueda, setBusqueda] = useState('');
  const [porVencer, setPorVencer] = useState([]);

  const [ajuste, setAjuste] = useState(null);
  const [toast, setToast] = useState(null);

  const mostrarToast = (mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  };

  const cargarProductos = async () => {
    const data = await window.api.productos.listar();
    setProductos(data);
    const cats = await window.api.productos.categorias();
    setCategorias(cats);
    const vencer = await window.api.productos.porVencer({ dias: 7 });
    setPorVencer(vencer);
  };

  useEffect(() => {
    cargarProductos();
  }, []);

  const abrirAjuste = (producto) => {
    setAjuste({ producto, tipo: 'ingreso', cantidad: 1, motivo: '', motivoOtro: '' });
  };

  const cerrarAjuste = () => setAjuste(null);

  const cambiarCantidad = (delta) => {
    setAjuste((a) => ({ ...a, cantidad: Math.max(0, a.cantidad + delta) }));
  };

  const confirmarAjuste = async () => {
    if (!ajuste.cantidad || ajuste.cantidad === 0) {
      mostrarToast('Ingresá una cantidad mayor a 0');
      return;
    }

    const cantidadFinal = ajuste.tipo === 'ingreso' ? ajuste.cantidad : -ajuste.cantidad;
    const motivoFinal = ajuste.motivo === 'Otro' ? ajuste.motivoOtro : ajuste.motivo;

    const resultado = await window.api.stock.ajustar({
      producto_id: ajuste.producto.id,
      cantidad: cantidadFinal,
      motivo: motivoFinal || null,
    });

    if (resultado && resultado.success === false) {
      mostrarToast(resultado.error);
      return;
    }

    setAjuste(null);
    cargarProductos();
    mostrarToast('Stock actualizado correctamente.', 'ok');
  };

  const productosFiltrados = productos.filter((p) => {
    if (categoriaActiva !== 'Todos' && p.categoria !== categoriaActiva) return false;
    if (!busqueda.trim()) return true;
    const q = busqueda.trim().toLowerCase();
    return p.nombre.toLowerCase().includes(q) || (p.codigo_barras && p.codigo_barras.includes(q));
  });

  const categoriasTabs = ['Todos', ...categorias];

  const nuevoStock = ajuste
    ? ajuste.tipo === 'ingreso'
      ? ajuste.producto.stock + ajuste.cantidad
      : ajuste.producto.stock - ajuste.cantidad
    : 0;

  return (
    <div className="stk-root">
      <div className="stk-header">
        <span className="stk-title">Stock</span>
        <span className="stk-subtitle">Consultá qué hay y registrá lo que entra o se rompe.</span>
      </div>

      {porVencer.length > 0 && (
        <div className="stk-vencer-card">
          <div className="stk-vencer-header">
            <span className="stk-vencer-dot" />
            <span className="stk-vencer-title">Por vencer</span>
            <span className="stk-vencer-count">{porVencer.length}</span>
          </div>
          <div className="stk-vencer-list">
            {porVencer.map((p) => (
              <div key={p.id} className={`stk-vencer-item ${p.vencido ? 'vencido' : ''}`}>
                <span className="stk-vencer-nombre">{p.nombre}</span>
                <span className="stk-vencer-fecha">
                  {p.vencido ? 'Vencido el ' : 'Vence el '}
                  {formatearFecha(p.fecha_vencimiento)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="stk-search-wrap">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="stk-search-icon">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          className="stk-search"
          placeholder="Buscar producto o escanear código"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      <div className="stk-cats">
        {categoriasTabs.map((c) => (
          <button
            key={c}
            className={`stk-cat-btn ${categoriaActiva === c ? 'active' : ''}`}
            onClick={() => setCategoriaActiva(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="stk-table-wrap">
        <table className="stk-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th className="right">Precio</th>
              <th className="right">Stock actual</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {productosFiltrados.map((p) => {
              const bajo = p.stock <= p.stock_minimo;
              return (
                <tr key={p.id} className={bajo ? 'low-stock' : ''}>
                  <td className="stk-nombre">{p.nombre}</td>
                  <td className="stk-cat-cell">{p.categoria || '—'}</td>
                  <td className="right stk-precio">
                    $ {formatearNumero(p.precio)}
                    {p.unidad === 'kg' && '/kg'}
                  </td>
                  <td className="right">
                    <span className="stk-stock-cell">
                      {bajo && <span className="stk-badge-bajo">BAJO</span>}
                      <span className={bajo ? 'stk-stock-value low' : 'stk-stock-value'}>
                        {formatearCantidad(p.stock, p.unidad)}
                        {p.unidad === 'kg' && ' kg'}
                      </span>
                    </span>
                  </td>
                  <td className="stk-actions">
                    <button className="stk-btn-ajustar" onClick={() => abrirAjuste(p)}>
                      Ajustar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal abierto={!!ajuste} titulo="" onCerrar={cerrarAjuste} ancho={540}>
        {ajuste && (
          <>
            <div className="stk-modal-head">
              <span className="stk-modal-eyebrow">Ajustar stock</span>
              <span className="stk-modal-name">{ajuste.producto.nombre}</span>
            </div>

            <div className="stk-modal-body">
              <div className="stk-tipo-toggle">
                <button
                  className={ajuste.tipo === 'ingreso' ? 'active ingreso' : ''}
                  onClick={() => setAjuste({ ...ajuste, tipo: 'ingreso' })}
                >
                  + Ingreso
                </button>
                <button
                  className={ajuste.tipo === 'egreso' ? 'active egreso' : ''}
                  onClick={() => setAjuste({ ...ajuste, tipo: 'egreso' })}
                >
                  − Merma o rotura
                </button>
              </div>

              <div className="stk-cantidad-row">
                <div className="stk-cantidad-control">
                  <button onClick={() => cambiarCantidad(ajuste.producto.unidad === 'kg' ? -0.5 : -1)}>−</button>
                  <span className={ajuste.tipo === 'ingreso' ? 'ingreso' : 'egreso'}>
                    {ajuste.tipo === 'ingreso' ? '+' : '−'}
                    {formatearCantidad(ajuste.cantidad, ajuste.producto.unidad)}
                  </span>
                  <button onClick={() => cambiarCantidad(ajuste.producto.unidad === 'kg' ? 0.5 : 1)}>+</button>
                </div>
                <div className="stk-cantidad-preview">
                  <span>
                    {formatearCantidad(ajuste.producto.stock, ajuste.producto.unidad)}
                    {ajuste.producto.unidad === 'kg' ? ' kg' : ''} → queda
                  </span>
                  <span className="stk-cantidad-final">
                    {formatearCantidad(nuevoStock, ajuste.producto.unidad)}
                    {ajuste.producto.unidad === 'kg' ? ' kg' : ''}
                  </span>
                </div>
              </div>

              <div className="stk-motivo-wrap">
                <span className="stk-motivo-label">Motivo (opcional)</span>
                <div className="stk-motivo-chips">
                  {MOTIVOS_RAPIDOS.map((m) => (
                    <button
                      key={m}
                      className={`stk-chip ${ajuste.motivo === m ? 'active' : ''}`}
                      onClick={() => setAjuste({ ...ajuste, motivo: m })}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <input
                  className="stk-motivo-otro"
                  placeholder="Otro motivo..."
                  value={ajuste.motivo === 'Otro' ? ajuste.motivoOtro : ajuste.motivo && !MOTIVOS_RAPIDOS.includes(ajuste.motivo) ? ajuste.motivo : ''}
                  onFocus={() => setAjuste({ ...ajuste, motivo: 'Otro' })}
                  onChange={(e) => setAjuste({ ...ajuste, motivo: 'Otro', motivoOtro: e.target.value })}
                />
              </div>
            </div>

            <div className="stk-modal-actions">
              <button className="stk-btn-cancelar" onClick={cerrarAjuste}>
                Cancelar
              </button>
              <button className="stk-btn-confirmar" onClick={confirmarAjuste}>
                Confirmar ajuste
              </button>
            </div>
          </>
        )}
      </Modal>

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Stock;