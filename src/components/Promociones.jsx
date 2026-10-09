import { useState, useEffect, useCallback } from 'react';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import Toast from './Toast';
import { parseMonto, formatearMonto } from '../utils/dinero';
import './Promociones.css';

const TIPOS = [
  { id: 'precio', label: 'Precio de oferta', desc: 'Ej: milanesa a $6.500 el kilo' },
  { id: 'nxm', label: 'Llevás N, pagás M', desc: 'Ej: 3x2' },
  { id: 'pack', label: 'Pack a precio fijo', desc: 'Ej: 3 por $7.000' },
  { id: 'porcentaje', label: '% de descuento', desc: 'Ej: 15% off' },
];

const ETIQUETA_ESTADO = {
  vigente: 'Vigente',
  programada: 'Programada',
  apagada: 'Apagada',
  vencida: 'Vencida',
};

const ORDEN_ESTADO = { vigente: 0, programada: 1, apagada: 2, vencida: 3 };

const FILTROS = [
  { id: 'todas', label: 'Todas' },
  { id: 'vigente', label: 'Vigentes' },
  { id: 'programada', label: 'Programadas' },
  { id: 'apagada', label: 'Apagadas' },
  { id: 'vencida', label: 'Vencidas' },
];

const FORM_VACIO = {
  id: null,
  producto: null,
  tipo: 'precio',
  nombre: '',
  valor: '',
  cantidadMinima: '',
  cantidadPaga: '',
  desde: '',
  hasta: '',
};

function fechaCorta(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

function textoVigencia(p) {
  if (p.fecha_desde && p.fecha_hasta) return `Del ${fechaCorta(p.fecha_desde)} al ${fechaCorta(p.fecha_hasta)}`;
  if (p.fecha_desde) return `Desde el ${fechaCorta(p.fecha_desde)}`;
  if (p.fecha_hasta) return `Hasta el ${fechaCorta(p.fecha_hasta)}`;
  return 'Sin límite de fechas';
}

function detalleOferta(p) {
  const precio = p.producto_precio;
  const esKg = p.producto_unidad === 'kg';
  if (p.tipo === 'precio') {
    return `${formatearMonto(precio)} → ${formatearMonto(p.valor)}${esKg ? ' por kg' : ''}`;
  }
  if (p.tipo === 'nxm') return `Llevás ${p.cantidad_minima} y pagás ${p.cantidad_paga}`;
  if (p.tipo === 'pack') {
    return `${p.cantidad_minima} por ${formatearMonto(p.valor)} (sueltos: ${formatearMonto(p.cantidad_minima * precio)})`;
  }
  return p.cantidad_minima && p.cantidad_minima > 1
    ? `${p.valor}% de descuento llevando ${p.cantidad_minima} o más`
    : `${p.valor}% de descuento`;
}

// Vista previa del descuento mientras se completa el formulario
function calcularEjemplo(f) {
  const precio = f.producto ? f.producto.precio : null;
  if (!precio) return null;

  const n = Number(String(f.cantidadMinima).replace(',', '.'));
  const m = Number(String(f.cantidadPaga).replace(',', '.'));
  const v = parseMonto(f.valor);
  let cantidad;
  let descuento;

  if (f.tipo === 'precio') {
    if (Number.isNaN(v) || v <= 0 || v >= precio) return null;
    cantidad = 1;
    descuento = precio - v;
  } else if (f.tipo === 'nxm') {
    if (!Number.isInteger(n) || n < 2 || !Number.isInteger(m) || m < 1 || m >= n) return null;
    cantidad = n;
    descuento = (n - m) * precio;
  } else if (f.tipo === 'pack') {
    if (!Number.isInteger(n) || n < 2 || Number.isNaN(v) || v <= 0 || v >= n * precio) return null;
    cantidad = n;
    descuento = n * precio - v;
  } else {
    if (Number.isNaN(v) || v <= 0 || v >= 100) return null;
    const minimo = f.cantidadMinima.trim() === '' || Number.isNaN(n) || n <= 0 ? 1 : n;
    cantidad = minimo;
    descuento = (minimo * precio * v) / 100;
  }

  return { cantidad, normal: cantidad * precio, conOferta: cantidad * precio - descuento };
}

function Promociones() {
  const [promos, setPromos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [filtro, setFiltro] = useState('todas');

  const [modal, setModal] = useState(null); // null | 'nueva' | 'editar'
  const [form, setForm] = useState(FORM_VACIO);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState('');

  const [confirmEliminar, setConfirmEliminar] = useState(null);
  const [toast, setToast] = useState(null);

  const mostrarToast = useCallback((mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const cargar = useCallback(async () => {
    const [lista, prods] = await Promise.all([
      window.api.promociones.listar(),
      window.api.productos.listar(),
    ]);
    setPromos(lista);
    setProductos(prods);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const vigentes = promos.filter((p) => p.estado === 'vigente').length;

  const visibles = promos
    .filter((p) => filtro === 'todas' || p.estado === filtro)
    .sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || b.id - a.id);

  // ----- Crear / editar -----

  const abrirNueva = () => {
    setForm(FORM_VACIO);
    setBusqueda('');
    setError('');
    setModal('nueva');
  };

  const abrirEditar = (p) => {
    const producto =
      productos.find((x) => x.id === p.producto_id) || {
        id: p.producto_id,
        nombre: p.producto_nombre,
        precio: p.producto_precio,
        unidad: p.producto_unidad,
      };
    setForm({
      id: p.id,
      producto,
      tipo: p.tipo,
      nombre: p.nombre === p.descripcion ? '' : p.nombre,
      valor: p.valor !== null && p.valor !== undefined ? String(p.valor).replace('.', ',') : '',
      cantidadMinima: p.cantidad_minima !== null && p.cantidad_minima !== undefined ? String(p.cantidad_minima) : '',
      cantidadPaga: p.cantidad_paga !== null && p.cantidad_paga !== undefined ? String(p.cantidad_paga) : '',
      desde: p.fecha_desde || '',
      hasta: p.fecha_hasta || '',
    });
    setBusqueda('');
    setError('');
    setModal('editar');
  };

  const elegirProducto = (producto) => {
    const esKg = producto.unidad === 'kg';
    setForm((f) => ({
      ...f,
      producto,
      tipo: esKg && (f.tipo === 'nxm' || f.tipo === 'pack') ? 'precio' : f.tipo,
    }));
    setError('');
  };

  const guardar = async () => {
    if (!form.producto) {
      setError('Elegí el producto de la promoción.');
      return;
    }
    const datos = {
      producto_id: form.producto.id,
      tipo: form.tipo,
      nombre: form.nombre,
      cantidad_minima: form.cantidadMinima,
      cantidad_paga: form.cantidadPaga,
      valor: form.valor.trim() === '' ? null : parseMonto(form.valor),
      fecha_desde: form.desde || null,
      fecha_hasta: form.hasta || null,
    };

    const res =
      modal === 'editar'
        ? await window.api.promociones.actualizar({ id: form.id, ...datos })
        : await window.api.promociones.crear(datos);

    if (res && res.success === false) {
      setError(res.error || 'No se pudo guardar la promoción.');
      return;
    }
    const eraNueva = modal === 'nueva';
    setModal(null);
    await cargar();
    mostrarToast(eraNueva ? 'Promoción creada.' : 'Promoción actualizada.', 'ok');
  };

  // ----- Apagar / prender / eliminar -----

  const alternar = async (p) => {
    const res = await window.api.promociones.cambiarEstado(p.id, !p.activa);
    if (res && res.success === false) {
      mostrarToast(res.error || 'No se pudo cambiar el estado.');
      return;
    }
    await cargar();
  };

  const confirmarEliminar = async () => {
    const p = confirmEliminar;
    setConfirmEliminar(null);
    const res = await window.api.promociones.eliminar(p.id);
    if (res && res.success === false) {
      mostrarToast(res.error || 'No se pudo eliminar la promoción.');
      return;
    }
    await cargar();
    mostrarToast('Promoción eliminada.', 'ok');
  };

  // ----- Formulario -----

  const productosFiltrados = productos
    .filter((p) => {
      if (!busqueda.trim()) return true;
      const q = busqueda.trim().toLowerCase();
      return p.nombre.toLowerCase().includes(q) || (p.codigo_barras && p.codigo_barras.startsWith(q));
    })
    .slice(0, 40);

  const esKg = form.producto && form.producto.unidad === 'kg';
  const ejemplo = calcularEjemplo(form);
  const unidadEjemplo = esKg ? 'kg' : ejemplo && ejemplo.cantidad === 1 ? 'unidad' : 'unidades';

  const onEnter = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      guardar();
    }
  };

  const cambiar = (campo) => (e) => {
    setForm({ ...form, [campo]: e.target.value });
    setError('');
  };

  return (
    <div className="pm-root">
      <div className="pm-header">
        <div>
          <h1 className="pm-title">Promociones</h1>
          <span className="pm-sub">
            {vigentes} vigente{vigentes !== 1 ? 's' : ''} · {promos.length} en total
          </span>
        </div>
        <button type="button" className="pm-btn primary" onClick={abrirNueva}>
          + Nueva promoción
        </button>
      </div>

      <div className="pm-filtros">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`pm-filtro ${filtro === f.id ? 'active' : ''}`}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <div className="pm-vacio">
          {promos.length === 0
            ? 'Todavía no hay promociones. Creá la primera con "+ Nueva promoción".'
            : 'No hay promociones con ese estado.'}
        </div>
      ) : (
        <div className="pm-grid">
          {visibles.map((p) => (
            <div key={p.id} className={`pm-card ${p.estado}`}>
              <div className="pm-card-top">
                <span className={`pm-estado ${p.estado}`}>{ETIQUETA_ESTADO[p.estado]}</span>
                <button
                  type="button"
                  className={`pm-switch ${p.activa ? 'on' : ''}`}
                  onClick={() => alternar(p)}
                  aria-label={p.activa ? 'Apagar promoción' : 'Prender promoción'}
                  title={p.activa ? 'Apagar' : 'Prender'}
                >
                  <span className="pm-switch-knob" />
                </button>
              </div>
              <span className="pm-card-producto">{p.producto_nombre}</span>
              <span className="pm-card-oferta">{p.nombre}</span>
              <span className="pm-card-detalle">{detalleOferta(p)}</span>
              <span className="pm-card-fechas">{textoVigencia(p)}</span>
              <div className="pm-card-acciones">
                <button type="button" className="pm-btn ghost" onClick={() => abrirEditar(p)}>Editar</button>
                <button type="button" className="pm-btn ghost danger" onClick={() => setConfirmEliminar(p)}>Eliminar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------- Modal: nueva / editar ---------- */}
      <Modal
        abierto={!!modal}
        titulo={modal === 'editar' ? 'Editar promoción' : 'Nueva promoción'}
        onCerrar={() => setModal(null)}
        ancho={560}
      >
        <div className="pm-form">
          <div className="pm-field">
            <span className="pm-label">Producto</span>
            {form.producto ? (
              <div className="pm-prod-sel">
                <div className="pm-prod-info">
                  <span className="pm-prod-nombre">{form.producto.nombre}</span>
                  <span className="pm-prod-precio">
                    {formatearMonto(form.producto.precio)}
                    {esKg ? ' por kg' : ''}
                  </span>
                </div>
                <button type="button" className="pm-btn ghost" onClick={() => setForm({ ...form, producto: null })}>
                  Cambiar
                </button>
              </div>
            ) : (
              <>
                <input
                  autoFocus
                  className="pm-input"
                  placeholder="Buscar producto por nombre o código"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
                <div className="pm-prod-lista">
                  {productosFiltrados.length === 0 && (
                    <div className="pm-prod-vacio">No hay productos que coincidan.</div>
                  )}
                  {productosFiltrados.map((p) => (
                    <button key={p.id} type="button" className="pm-prod-item" onClick={() => elegirProducto(p)}>
                      <span>{p.nombre}</span>
                      <span className="pm-prod-item-precio">
                        {formatearMonto(p.precio)}
                        {p.unidad === 'kg' ? '/kg' : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="pm-field">
            <span className="pm-label">Tipo de promoción</span>
            <div className="pm-tipos">
              {TIPOS.map((t) => {
                const bloqueado = esKg && (t.id === 'nxm' || t.id === 'pack');
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={bloqueado}
                    className={`pm-tipo ${form.tipo === t.id ? 'active' : ''}`}
                    onClick={() => { setForm({ ...form, tipo: t.id }); setError(''); }}
                  >
                    <span className="pm-tipo-label">{t.label}</span>
                    <span className="pm-tipo-desc">{bloqueado ? 'No disponible para productos por kg' : t.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {form.tipo === 'precio' && (
            <label className="pm-field">
              <span className="pm-label">Precio de oferta{esKg ? ' (por kg)' : ''}</span>
              <input className="pm-input" inputMode="decimal" placeholder="$ 0" value={form.valor} onChange={cambiar('valor')} onKeyDown={onEnter} />
            </label>
          )}

          {form.tipo === 'nxm' && (
            <div className="pm-fila-2">
              <label className="pm-field">
                <span className="pm-label">Llevás</span>
                <input className="pm-input" inputMode="numeric" placeholder="3" value={form.cantidadMinima} onChange={cambiar('cantidadMinima')} onKeyDown={onEnter} />
              </label>
              <label className="pm-field">
                <span className="pm-label">Pagás</span>
                <input className="pm-input" inputMode="numeric" placeholder="2" value={form.cantidadPaga} onChange={cambiar('cantidadPaga')} onKeyDown={onEnter} />
              </label>
            </div>
          )}

          {form.tipo === 'pack' && (
            <div className="pm-fila-2">
              <label className="pm-field">
                <span className="pm-label">Cantidad del pack</span>
                <input className="pm-input" inputMode="numeric" placeholder="3" value={form.cantidadMinima} onChange={cambiar('cantidadMinima')} onKeyDown={onEnter} />
              </label>
              <label className="pm-field">
                <span className="pm-label">Precio del pack</span>
                <input className="pm-input" inputMode="decimal" placeholder="$ 0" value={form.valor} onChange={cambiar('valor')} onKeyDown={onEnter} />
              </label>
            </div>
          )}

          {form.tipo === 'porcentaje' && (
            <div className="pm-fila-2">
              <label className="pm-field">
                <span className="pm-label">Descuento (%)</span>
                <input className="pm-input" inputMode="decimal" placeholder="15" value={form.valor} onChange={cambiar('valor')} onKeyDown={onEnter} />
              </label>
              <label className="pm-field">
                <span className="pm-label">Desde cantidad (opcional)</span>
                <input className="pm-input" inputMode="decimal" placeholder="Vacío = siempre" value={form.cantidadMinima} onChange={cambiar('cantidadMinima')} onKeyDown={onEnter} />
              </label>
            </div>
          )}

          {ejemplo && (
            <div className="pm-ejemplo">
              Con {String(ejemplo.cantidad).replace('.', ',')} {unidadEjemplo}: normal{' '}
              <s>{formatearMonto(ejemplo.normal)}</s> → con oferta <strong>{formatearMonto(ejemplo.conOferta)}</strong>
            </div>
          )}

          <div className="pm-fila-2">
            <label className="pm-field">
              <span className="pm-label">Desde (opcional)</span>
              <input type="date" className="pm-input" value={form.desde} onChange={cambiar('desde')} />
            </label>
            <label className="pm-field">
              <span className="pm-label">Hasta (opcional)</span>
              <input type="date" className="pm-input" value={form.hasta} onChange={cambiar('hasta')} />
            </label>
          </div>

          <label className="pm-field">
            <span className="pm-label">Nombre (opcional)</span>
            <input className="pm-input" placeholder="Ej: Oferta del fin de semana" value={form.nombre} onChange={cambiar('nombre')} onKeyDown={onEnter} />
          </label>

          {error && <div className="pm-error">{error}</div>}

          <div className="pm-form-acciones">
            <button type="button" className="pm-btn ghost" onClick={() => setModal(null)}>Cancelar</button>
            <button type="button" className="pm-btn primary" onClick={guardar}>
              {modal === 'editar' ? 'Guardar cambios' : 'Crear promoción'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        abierto={!!confirmEliminar}
        titulo="Eliminar promoción"
        mensaje={
          confirmEliminar
            ? `¿Eliminar la promoción "${confirmEliminar.nombre}" de ${confirmEliminar.producto_nombre}? Las ventas que ya se hicieron con ella conservan su descuento.`
            : ''
        }
        onConfirmar={confirmarEliminar}
        onCancelar={() => setConfirmEliminar(null)}
      />

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Promociones;