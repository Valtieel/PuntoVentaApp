import { useState, useEffect } from 'react';
import Dropdown from './Dropdown';
import ConfirmDialog from './ConfirmDialog';
import Modal from './Modal';
import Toast from './Toast';
import './Productos.css';

const FORM_VACIO = {
  id: null,
  nombre: '',
  codigo_barras: '',
  categoria: '',
  unidad: 'unidad',
  precio: '',
  costo: '',
  stock: '',
  stock_minimo: '',
  fecha_vencimiento: '',
};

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

function IconoEditar() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

function IconoEliminar() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M9 7V4h6v3" />
    </svg>
  );
}

function Productos() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [form, setForm] = useState(FORM_VACIO);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [soloStockBajo, setSoloStockBajo] = useState(false);
  const [soloPorVencer, setSoloPorVencer] = useState(false);

  const [categoriaAjuste, setCategoriaAjuste] = useState('');
  const [porcentaje, setPorcentaje] = useState('');

  const [confirmAjuste, setConfirmAjuste] = useState(null);
  const [confirmEliminar, setConfirmEliminar] = useState(null);
  const [toast, setToast] = useState(null);

    const mostrarToast = (mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  };

  const exportarCSV = async () => {
    const resultado = await window.api.exportar.productosCSV();
    if (resultado.success) {
      mostrarToast('Productos exportados correctamente.', 'ok');
    } else if (resultado.error) {
      mostrarToast(resultado.error);
    }
  };

  const cargarProductos = async () => {
    const data = await window.api.productos.listar();
    setProductos(data);
    const cats = await window.api.productos.categorias();
    setCategorias(cats);
  };

  useEffect(() => {
    cargarProductos();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setEditando(false);
    setModalAbierto(true);
  };

  const abrirEditar = (p) => {
    setForm({
      id: p.id,
      nombre: p.nombre,
      codigo_barras: p.codigo_barras || '',
      categoria: p.categoria || '',
      unidad: p.unidad || 'unidad',
      precio: p.precio,
      costo: p.costo ?? '',
      stock: p.stock,
      stock_minimo: p.stock_minimo,
      fecha_vencimiento: p.fecha_vencimiento || '',
    });
    setEditando(true);
    setModalAbierto(true);
  };

  const cerrarModal = () => {
    setModalAbierto(false);
    setForm(FORM_VACIO);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.nombre || !form.precio) {
      mostrarToast('Nombre y precio son obligatorios');
      return;
    }

    const datos = {
      nombre: form.nombre,
      codigo_barras: form.codigo_barras || null,
      categoria: form.categoria || null,
      unidad: form.unidad,
      precio: parseFloat(form.precio),
      costo: form.costo ? parseFloat(form.costo) : null,
      stock: form.stock ? parseFloat(form.stock) : 0,
      stock_minimo: form.stock_minimo ? parseFloat(form.stock_minimo) : 0,
      fecha_vencimiento: form.fecha_vencimiento || null,
    };

    const resultado = editando
      ? await window.api.productos.actualizar({ id: form.id, ...datos })
      : await window.api.productos.crear(datos);

    if (resultado && resultado.success === false) {
      mostrarToast(resultado.error);
      return;
    }

    cerrarModal();
    cargarProductos();
  };

  const pedirEliminarProducto = (p) => {
    setConfirmEliminar(p);
  };

  const confirmarEliminarProducto = async () => {
    await window.api.productos.eliminar(confirmEliminar.id);
    setConfirmEliminar(null);
    cerrarModal();
    cargarProductos();
  };

  const pedirAjustePrecios = () => {
    const pct = parseFloat(porcentaje);
    if (isNaN(pct) || pct === 0) {
      mostrarToast('Ingresá un porcentaje válido (puede ser negativo, ej: -10)');
      return;
    }
    const alcance = categoriaAjuste ? `la categoría "${categoriaAjuste}"` : 'TODOS los productos';
    setConfirmAjuste({ pct, alcance });
  };

  const confirmarAjustePrecios = async () => {
    const { pct } = confirmAjuste;
    await window.api.productos.actualizarPreciosPorcentaje({
      categoria: categoriaAjuste || null,
      porcentaje: pct,
    });
    mostrarToast(`Precios actualizados (${pct > 0 ? '+' : ''}${pct}%).`, 'ok');
    setPorcentaje('');
    setConfirmAjuste(null);
    cargarProductos();
  };

  const fechaLimitePorVencer = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  })();

  const productosFiltrados = productos.filter((p) => {
    if (soloStockBajo && p.stock > p.stock_minimo) return false;
    if (soloPorVencer && (!p.fecha_vencimiento || p.fecha_vencimiento > fechaLimitePorVencer)) return false;
    if (!busqueda.trim()) return true;
    const q = busqueda.trim().toLowerCase();
    return p.nombre.toLowerCase().includes(q) || (p.codigo_barras && p.codigo_barras.includes(q));
  });

  const cantidadStockBajo = productos.filter((p) => p.stock <= p.stock_minimo).length;
  const cantidadPorVencer = productos.filter((p) => p.fecha_vencimiento && p.fecha_vencimiento <= fechaLimitePorVencer).length;
  const cantidadEnCategoria = categoriaAjuste
    ? productos.filter((p) => p.categoria === categoriaAjuste).length
    : productos.length;

  const opcionesCategoria = [
    { value: '', label: 'Todas las categorías' },
    ...categorias.map((c) => ({ value: c, label: c })),
  ];

  const opcionesUnidad = [
    { value: 'unidad', label: 'Por unidad' },
    { value: 'kg', label: 'Por peso (kg)' },
  ];

  return (
    <div className="prod-root">
      <div className="prod-header-actions">
  <button className="prod-btn-exportar" onClick={exportarCSV}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" />
    </svg>
    Exportar CSV
  </button>
  <button className="prod-btn-primary prod-btn-nuevo" onClick={abrirNuevo}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
    Nuevo producto
  </button>
</div>

      <div className="prod-ajuste-box">
        <div className="prod-ajuste-label">
          <span className="prod-ajuste-title">Actualizar precios</span>
          <span className="prod-ajuste-sub">Por porcentaje</span>
        </div>
        <Dropdown opciones={opcionesCategoria} valor={categoriaAjuste} onChange={setCategoriaAjuste} />
        <div className="prod-pct-input">
          <input type="number" step="0.1" placeholder="+10" value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} />
          <span>%</span>
        </div>
        <button className="prod-btn-aplicar" onClick={pedirAjustePrecios}>
          Aplicar a {cantidadEnCategoria}
        </button>
      </div>

      <div className="prod-toolbar">
        <div className="prod-search-wrap">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="prod-search-icon">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input className="prod-search" placeholder="Buscar por nombre o código" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <button
          className={`prod-btn-filtro ${soloStockBajo ? 'active' : ''}`}
          onClick={() => setSoloStockBajo(!soloStockBajo)}
        >
          <span className="prod-filtro-dot" />
          Solo stock bajo
        </button>
        {cantidadPorVencer > 0 && (
          <button
            className={`prod-btn-filtro prod-btn-filtro-vencer ${soloPorVencer ? 'active' : ''}`}
            onClick={() => setSoloPorVencer(!soloPorVencer)}
          >
            <span className="prod-filtro-dot-vencer" />
            Por vencer ({cantidadPorVencer})
          </button>
        )}
      </div>

      <div className="prod-table-wrap">
        <table className="prod-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Categoría</th>
              <th>Código</th>
              <th className="right">Precio</th>
              <th className="right">Costo</th>
              <th className="right">Stock</th>
              <th className="right">Mín.</th>
              <th>Vence</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {productosFiltrados.map((p) => (
              <tr key={p.id} className={p.stock <= p.stock_minimo ? 'low-stock' : ''}>
                <td>
                  <span className="prod-nombre-cell">
                    {p.nombre}
                    {p.unidad === 'kg' && <span className="prod-badge-kg">KG</span>}
                  </span>
                </td>
                <td>{p.categoria || '—'}</td>
                <td className="prod-code">{p.codigo_barras}</td>
                <td className="right">
                  $ {formatearNumero(p.precio)}
                  {p.unidad === 'kg' && <span className="prod-unidad-suffix">/kg</span>}
                </td>
                <td className="right prod-cost">{p.costo ? `$ ${formatearNumero(p.costo)}` : '—'}</td>
                <td className="right">
                  <span className={p.stock <= p.stock_minimo ? 'prod-stock-low' : ''}>
                    {p.stock <= p.stock_minimo && '! '}
                    {formatearCantidad(p.stock, p.unidad)}
                    {p.unidad === 'kg' && ' kg'}
                  </span>
                </td>
                <td className="right prod-cost">
                  {formatearCantidad(p.stock_minimo, p.unidad)}
                  {p.unidad === 'kg' && ' kg'}
                </td>
                <td className={p.fecha_vencimiento && p.fecha_vencimiento <= fechaLimitePorVencer ? 'prod-vence-pronto' : 'prod-cost'}>
                  {formatearFecha(p.fecha_vencimiento)}
                </td>
                <td className="prod-actions">
                  <button onClick={() => abrirEditar(p)} className="prod-icon-btn" aria-label="Editar">
                    <IconoEditar />
                  </button>
                  <button onClick={() => pedirEliminarProducto(p)} className="prod-icon-btn danger" aria-label="Eliminar">
                    <IconoEliminar />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal abierto={modalAbierto} titulo={editando ? 'Editar producto' : 'Nuevo producto'} onCerrar={cerrarModal} ancho={640}>
        <form onSubmit={handleSubmit}>
          <div className="prod-modal-grid">
            <label className="prod-field prod-field-full">
              <span>Nombre</span>
              <input name="nombre" value={form.nombre} onChange={handleChange} autoFocus />
            </label>
            <label className="prod-field">
              <span>Código de barras</span>
              <input name="codigo_barras" value={form.codigo_barras} onChange={handleChange} />
            </label>
            <label className="prod-field">
              <span>Categoría</span>
              <input name="categoria" value={form.categoria} onChange={handleChange} list="lista-categorias" />
              <datalist id="lista-categorias">
                {categorias.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <div className="prod-field prod-field-full">
              <span>Unidad de venta</span>
              <div className="prod-toggle-unidad">
                {opcionesUnidad.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={form.unidad === o.value ? 'active' : ''}
                    onClick={() => setForm({ ...form, unidad: o.value })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="prod-field">
              <span>Precio de venta{form.unidad === 'kg' ? ' (por kg)' : ''}</span>
              <input name="precio" type="number" step="0.01" value={form.precio} onChange={handleChange} />
            </label>
            <label className="prod-field">
              <span>Costo{form.unidad === 'kg' ? ' (por kg)' : ''}</span>
              <input name="costo" type="number" step="0.01" value={form.costo} onChange={handleChange} />
            </label>

            {form.precio && form.costo && (
              <div className="prod-field-full prod-margen">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5 9-10" />
                </svg>
                Ganancia $ {formatearNumero(form.precio - form.costo)}
                {form.unidad === 'kg' ? ' por kg' : ''} · margen {Math.round(((form.precio - form.costo) / form.precio) * 100)}%
              </div>
            )}

            <label className="prod-field">
              <span>Stock{form.unidad === 'kg' ? ' (kg)' : ''}</span>
              <input name="stock" type="number" step={form.unidad === 'kg' ? 'any' : '1'} value={form.stock} onChange={handleChange} />
            </label>
            <label className="prod-field">
              <span>Stock mínimo{form.unidad === 'kg' ? ' (kg)' : ''}</span>
              <input name="stock_minimo" type="number" step={form.unidad === 'kg' ? 'any' : '1'} value={form.stock_minimo} onChange={handleChange} />
            </label>

            <label className="prod-field prod-field-full">
              <span>Fecha de vencimiento (opcional)</span>
              <input name="fecha_vencimiento" type="date" value={form.fecha_vencimiento} onChange={handleChange} />
            </label>
          </div>

          <div className="prod-modal-actions">
            {editando && (
              <button type="button" className="prod-btn-eliminar-modal" onClick={() => pedirEliminarProducto(form)}>
                Eliminar producto
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="prod-btn-secondary" onClick={cerrarModal}>
              Cancelar
            </button>
            <button type="submit" className="prod-btn-primary">
              {editando ? 'Guardar cambios' : 'Agregar producto'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        abierto={!!confirmAjuste}
        titulo="Actualizar precios"
        mensaje={confirmAjuste ? `¿Aplicar ${confirmAjuste.pct > 0 ? '+' : ''}${confirmAjuste.pct}% a ${confirmAjuste.alcance}? Esta acción no se puede deshacer.` : ''}
        onConfirmar={confirmarAjustePrecios}
        onCancelar={() => setConfirmAjuste(null)}
      />

      <ConfirmDialog
        abierto={!!confirmEliminar}
        titulo="Eliminar producto"
        mensaje={confirmEliminar ? `¿Eliminar "${confirmEliminar.nombre}"? Esta acción no se puede deshacer.` : ''}
        onConfirmar={confirmarEliminarProducto}
        onCancelar={() => setConfirmEliminar(null)}
      />

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Productos;