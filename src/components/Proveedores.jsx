import { useState, useEffect } from 'react';
import Dropdown from './Dropdown';
import ConfirmDialog from './ConfirmDialog';
import Toast from './Toast';
import './Proveedores.css';

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function Proveedores() {
  const [proveedores, setProveedores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [compras, setCompras] = useState([]);

  const [nombreProv, setNombreProv] = useState('');
  const [telefonoProv, setTelefonoProv] = useState('');

  const [proveedorId, setProveedorId] = useState('');
  const [productoId, setProductoId] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [costoUnitario, setCostoUnitario] = useState('');
  const [actualizarCosto, setActualizarCosto] = useState(true);
  const [fechaVencimiento, setFechaVencimiento] = useState('');

  const [confirmEliminarProv, setConfirmEliminarProv] = useState(null);
  const [confirmImportar, setConfirmImportar] = useState(false);
  const [toast, setToast] = useState(null);

  const mostrarToast = (mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  };

  const cargarTodo = async () => {
    const [prov, prod, comp] = await Promise.all([
      window.api.proveedores.listar(),
      window.api.productos.listar(),
      window.api.compras.listar(),
    ]);
    setProveedores(prov);
    setProductos(prod);
    setCompras(comp);
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const crearProveedor = async (e) => {
    e.preventDefault();
    if (!nombreProv.trim()) {
      mostrarToast('El nombre del proveedor es obligatorio');
      return;
    }
    const resultado = await window.api.proveedores.crear({ nombre: nombreProv, telefono: telefonoProv || null });
    if (resultado && resultado.success === false) {
      mostrarToast(resultado.error);
      return;
    }
    setNombreProv('');
    setTelefonoProv('');
    cargarTodo();
  };

  const pedirEliminarProveedor = (p) => setConfirmEliminarProv(p);

  const confirmarEliminarProveedor = async () => {
    await window.api.proveedores.eliminar(confirmEliminarProv.id);
    setConfirmEliminarProv(null);
    cargarTodo();
  };

  const productoSeleccionado = productos.find((p) => String(p.id) === String(productoId));

  const registrarEntrega = async () => {
    if (!productoId) {
      mostrarToast('Elegí un producto');
      return;
    }
    const cant = parseFloat(cantidad);
    if (isNaN(cant) || cant <= 0) {
      mostrarToast('Ingresá una cantidad válida');
      return;
    }
    const costo = costoUnitario ? parseFloat(costoUnitario) : null;

    const resultado = await window.api.compras.registrar({
      proveedor_id: proveedorId || null,
      items: [{
        producto_id: parseInt(productoId, 10),
        cantidad: cant,
        costo_unitario: costo,
        fecha_vencimiento: fechaVencimiento || null,
      }],
      actualizarCosto,
    });

    if (resultado && resultado.success === false) {
      mostrarToast(resultado.error);
      return;
    }

    setProductoId('');
    setCantidad('');
    setCostoUnitario('');
    setFechaVencimiento('');
    cargarTodo();
    mostrarToast('Entrega registrada correctamente.', 'ok');
  };

  const opcionesProveedores = [
    { value: '', label: 'Sin proveedor' },
    ...proveedores.map((p) => ({ value: String(p.id), label: p.nombre })),
  ];

  const totalEntrega = cantidad && costoUnitario ? parseFloat(cantidad) * parseFloat(costoUnitario) : 0;
  const costoActual = productoSeleccionado?.costo;

  return (
    <div className="prov-root">
      <div className="prov-header">
        <span className="prov-title">Proveedores</span>
        <span className="prov-subtitle">Quién te trae qué, y cada entrega registrada para controlar contra el remito.</span>
      </div>

      <div className="prov-grid">
        <div className="prov-list-card">
          <div className="prov-list-header">
            <span className="prov-list-title">Proveedores</span>
            <form onSubmit={crearProveedor} className="prov-form">
              <input placeholder="Nombre" value={nombreProv} onChange={(e) => setNombreProv(e.target.value)} />
              <input placeholder="Teléfono" value={telefonoProv} onChange={(e) => setTelefonoProv(e.target.value)} />
              <button type="submit" className="prov-btn-agregar">Agregar</button>
            </form>
          </div>
          <div className="prov-list-body">
            {proveedores.length === 0 ? (
              <div className="prov-empty">Todavía no cargaste proveedores.</div>
            ) : (
              proveedores.map((p) => (
                <div key={p.id} className="prov-list-row">
                  <div className="prov-list-info">
                    <span className="prov-list-nombre">{p.nombre}</span>
                    <span className="prov-list-tel">{p.telefono || '—'}</span>
                  </div>
                  <button className="prov-icon-btn danger" onClick={() => pedirEliminarProveedor(p)} aria-label="Eliminar">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="prov-right">
          <div className="prov-entrega-card">
            <div className="prov-entrega-head">
              <span className="prov-entrega-title">Registrar entrega</span>
              <span className="prov-entrega-sub">Controlá contra el remito del proveedor</span>
            </div>

            <div className="prov-entrega-fields">
              <label className="prov-field">
                <span>Proveedor</span>
                <Dropdown opciones={opcionesProveedores} valor={proveedorId} onChange={setProveedorId} />
              </label>
              <label className="prov-field">
                <span>Producto</span>
                <input list="lista-productos" value={productoSeleccionado ? productoSeleccionado.nombre : ''} onChange={(e) => {
                  const encontrado = productos.find((p) => p.nombre === e.target.value);
                  setProductoId(encontrado ? String(encontrado.id) : '');
                }} placeholder="Buscar producto..." />
                <datalist id="lista-productos">
                  {productos.map((p) => (
                    <option key={p.id} value={p.nombre} />
                  ))}
                </datalist>
              </label>
              <label className="prov-field prov-field-small">
                <span>Cantidad{productoSeleccionado?.unidad === 'kg' ? ' (kg)' : ''}</span>
                <input type="number" step={productoSeleccionado?.unidad === 'kg' ? '0.1' : '1'} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
              </label>
              <label className="prov-field prov-field-small">
                <span>Costo unit.</span>
                <input type="number" step="0.01" value={costoUnitario} onChange={(e) => setCostoUnitario(e.target.value)} />
              </label>
            </div>

            <label className="prov-field prov-field-vencimiento">
              <span>Vencimiento (opcional)</span>
              <input type="date" value={fechaVencimiento} onChange={(e) => setFechaVencimiento(e.target.value)} />
            </label>

            <div className="prov-entrega-footer">
              <button
                type="button"
                className={`prov-check ${actualizarCosto ? 'checked' : ''}`}
                onClick={() => setActualizarCosto(!actualizarCosto)}
              >
                <span className="prov-check-box">
                  {actualizarCosto && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  )}
                </span>
                Actualizar costo
                {costoActual != null && <span className="prov-check-hint"> (hoy {formatearPrecio(costoActual)})</span>}
              </button>

              <div className="prov-entrega-total">
                <span className="prov-total-value">{formatearPrecio(totalEntrega)}</span>
                <span className="prov-total-hint">
                  suma {cantidad || 0}{productoSeleccionado?.unidad === 'kg' ? ' kg' : ''} al stock
                </span>
              </div>

              <button className="prov-btn-registrar" onClick={registrarEntrega}>
                Registrar
              </button>
            </div>
          </div>

          <div className="prov-historial-card">
            <div className="prov-historial-header">
              <span className="prov-historial-title">Historial de compras</span>
              <span className="prov-historial-count">{compras.length} entregas</span>
            </div>
            <div className="prov-historial-cols">
              <span>Fecha</span><span>Proveedor</span><span>Total</span>
            </div>
            <div className="prov-historial-body">
              {compras.length === 0 ? (
                <div className="prov-empty">Todavía no registraste entregas.</div>
              ) : (
                compras.map((c) => (
                  <div key={c.id} className="prov-historial-row">
                    <span className="prov-hist-fecha">{new Date(c.fecha).toLocaleDateString('es-AR')}</span>
                    <span className="prov-hist-prov">{c.proveedor_nombre || '—'}</span>
                    <span className="prov-hist-total">{formatearPrecio(c.total)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        abierto={!!confirmEliminarProv}
        titulo="Eliminar proveedor"
        mensaje={confirmEliminarProv ? `¿Eliminar a "${confirmEliminarProv.nombre}"?` : ''}
        onConfirmar={confirmarEliminarProveedor}
        onCancelar={() => setConfirmEliminarProv(null)}
      />

      <ConfirmDialog
        abierto={confirmImportar}
        titulo="Importar backup"
        mensaje="Esto va a REEMPLAZAR todos los datos actuales por los del backup que elijas. Esta acción no se puede deshacer."
        onConfirmar={() => setConfirmImportar(false)}
        onCancelar={() => setConfirmImportar(false)}
      />

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Proveedores;