import { useState, useEffect, useCallback } from 'react';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import Toast from './Toast';
import { parseMonto, formatearMonto } from '../utils/dinero';
import './Clientes.css';

const pad = (n) => String(n).padStart(2, '0');

function fechaHora(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function iniciales(nombre) {
  return nombre
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const FORM_VACIO = { id: null, nombre: '', telefono: '', domicilio: '', limite: '', notas: '' };

function Clientes({ usuario }) {
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [soloDeuda, setSoloDeuda] = useState(false);
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [estado, setEstado] = useState(null);
  const [toast, setToast] = useState(null);

  const [modalForm, setModalForm] = useState(null); // null | 'nuevo' | 'editar'
  const [form, setForm] = useState(FORM_VACIO);
  const [errorForm, setErrorForm] = useState('');

  const [modalPago, setModalPago] = useState(false);
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoMetodo, setPagoMetodo] = useState('efectivo');
  const [pagoNota, setPagoNota] = useState('');
  const [errorPago, setErrorPago] = useState('');

  const [confirmEliminar, setConfirmEliminar] = useState(null);

  const mostrarToast = useCallback((mensaje, tipo = 'error') => {
    setToast({ mensaje, tipo });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const cargarClientes = useCallback(async () => {
    const data = await window.api.clientes.listar({});
    setClientes(data);
  }, []);

  const cargarEstado = useCallback(
    async (id) => {
      const res = await window.api.clientes.estadoCuenta(id);
      if (res && res.success === false) {
        mostrarToast(res.error);
        setSeleccionadoId(null);
        setEstado(null);
        return;
      }
      setEstado(res);
    },
    [mostrarToast]
  );

  useEffect(() => {
    cargarClientes();
  }, [cargarClientes]);

  useEffect(() => {
    if (seleccionadoId) cargarEstado(seleccionadoId);
    else setEstado(null);
  }, [seleccionadoId, cargarEstado]);

  const clientesFiltrados = clientes.filter((c) => {
    if (soloDeuda && c.saldo <= 0) return false;
    if (!busqueda.trim()) return true;
    const q = busqueda.trim().toLowerCase();
    return c.nombre.toLowerCase().includes(q) || (c.telefono && c.telefono.toLowerCase().includes(q));
  });

  const deudores = clientes.filter((c) => c.saldo > 0).sort((a, b) => b.saldo - a.saldo);
  const totalDeuda = deudores.reduce((s, c) => s + c.saldo, 0);

  // ----- Cliente: crear / editar -----

  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setErrorForm('');
    setModalForm('nuevo');
  };

  const abrirEditar = (c) => {
    setForm({
      id: c.id,
      nombre: c.nombre,
      telefono: c.telefono || '',
      domicilio: c.domicilio || '',
      limite: c.limite_credito ? String(c.limite_credito).replace('.', ',') : '',
      notas: c.notas || '',
    });
    setErrorForm('');
    setModalForm('editar');
  };

  const guardarCliente = async () => {
    if (!form.nombre.trim()) {
      setErrorForm('El nombre es obligatorio.');
      return;
    }

    let limite = null;
    if (form.limite.trim() !== '') {
      limite = parseMonto(form.limite);
      if (Number.isNaN(limite) || limite <= 0) {
        setErrorForm('El límite debe ser un monto mayor a 0 (o dejalo vacío para no poner límite).');
        return;
      }
    }

    const datos = {
      nombre: form.nombre,
      telefono: form.telefono,
      domicilio: form.domicilio,
      limite_credito: limite,
      notas: form.notas,
    };

    const esNuevo = modalForm === 'nuevo';
    const res = esNuevo
      ? await window.api.clientes.crear(datos)
      : await window.api.clientes.actualizar({ id: form.id, ...datos });

    if (res && res.success === false) {
      setErrorForm(res.error || 'No se pudo guardar el cliente.');
      return;
    }

    setModalForm(null);
    await cargarClientes();
    if (esNuevo && res.id) setSeleccionadoId(res.id);
    else if (seleccionadoId) await cargarEstado(seleccionadoId);
    mostrarToast(esNuevo ? 'Cliente creado.' : 'Cliente actualizado.', 'ok');
  };

  const confirmarEliminar = async () => {
    const c = confirmEliminar;
    setConfirmEliminar(null);
    const res = await window.api.clientes.eliminar(c.id);
    if (res && res.success === false) {
      mostrarToast(res.error || 'No se pudo eliminar el cliente.');
      return;
    }
    setSeleccionadoId(null);
    await cargarClientes();
    mostrarToast('Cliente eliminado.', 'ok');
  };

  // ----- Pagos -----

  const abrirPago = () => {
    setPagoMonto('');
    setPagoMetodo('efectivo');
    setPagoNota('');
    setErrorPago('');
    setModalPago(true);
  };

  const registrarPago = async () => {
    const monto = parseMonto(pagoMonto);
    if (Number.isNaN(monto) || monto <= 0) {
      setErrorPago('Ingresá un monto mayor a 0.');
      return;
    }
    const res = await window.api.clientes.registrarPago({
      cliente_id: seleccionadoId,
      monto,
      metodo_pago: pagoMetodo,
      usuario_id: usuario.id,
      nota: pagoNota,
    });
    if (res && res.success === false) {
      setErrorPago(res.error || 'No se pudo registrar el pago.');
      return;
    }
    setModalPago(false);
    await cargarClientes();
    await cargarEstado(seleccionadoId);
    window.dispatchEvent(new Event('app:refrescar-turno'));
    mostrarToast(
      res.saldo === 0 ? 'Pago registrado. El cliente quedó al día.' : `Pago registrado. Saldo: ${formatearMonto(res.saldo)}`,
      'ok'
    );
  };

  const onEnter = (accion) => (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      accion();
    }
  };

  const c = estado ? estado.cliente : null;
  const limite = c && c.limite_credito !== null && c.limite_credito !== undefined ? c.limite_credito : null;
  const disponible = limite !== null ? Math.max(0, limite - c.saldo) : null;

  return (
    <div className="cl-root">
      {/* ---------- Columna izquierda: lista ---------- */}
      <div className="cl-list-col">
        <div className="cl-list-header">
          <div>
            <h1 className="cl-title">Clientes</h1>
            <span className="cl-sub">
              {clientes.length} cliente{clientes.length !== 1 ? 's' : ''}
              {deudores.length > 0 && ` · ${deudores.length} con deuda`}
            </span>
          </div>
          <button type="button" className="cl-btn primary" onClick={abrirNuevo}>
            + Nuevo
          </button>
        </div>

        <input
          className="cl-search"
          placeholder="Buscar por nombre o teléfono"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />

        <label className="cl-check">
          <input type="checkbox" checked={soloDeuda} onChange={(e) => setSoloDeuda(e.target.checked)} />
          <span>Solo clientes con deuda</span>
        </label>

        <div className="cl-list">
          {clientesFiltrados.length === 0 && (
            <div className="cl-vacio">
              {clientes.length === 0
                ? 'Todavía no hay clientes. Creá el primero con "+ Nuevo".'
                : 'No hay clientes que coincidan.'}
            </div>
          )}
          {clientesFiltrados.map((cl) => (
            <button
              key={cl.id}
              type="button"
              className={`cl-item ${cl.id === seleccionadoId ? 'active' : ''}`}
              onClick={() => setSeleccionadoId(cl.id)}
            >
              <div className="cl-avatar">{iniciales(cl.nombre)}</div>
              <div className="cl-item-info">
                <span className="cl-item-name">{cl.nombre}</span>
                <span className="cl-item-sub">{cl.telefono || 'Sin teléfono'}</span>
              </div>
              <span className={`cl-saldo ${cl.saldo > 0 ? 'debe' : 'cero'}`}>
                {cl.saldo > 0 ? formatearMonto(cl.saldo) : 'Al día'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Columna derecha: detalle o reporte de saldos ---------- */}
      <div className="cl-detail-col">
        {!c ? (
          <div className="cl-resumen">
            <span className="cl-card-label">Reporte de saldos</span>
            <div className="cl-resumen-total">
              <span className="cl-resumen-valor">{formatearMonto(totalDeuda)}</span>
              <span className="cl-sub">
                a cobrar entre {deudores.length} cliente{deudores.length !== 1 ? 's' : ''}
              </span>
            </div>

            {deudores.length === 0 ? (
              <div className="cl-vacio">Nadie te debe plata en este momento.</div>
            ) : (
              <div className="cl-card">
                {deudores.map((d) => (
                  <button key={d.id} type="button" className="cl-deudor" onClick={() => setSeleccionadoId(d.id)}>
                    <span className="cl-deudor-nombre">{d.nombre}</span>
                    <span className="cl-saldo debe">{formatearMonto(d.saldo)}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="cl-nota">Elegí un cliente de la lista para ver su estado de cuenta.</p>
          </div>
        ) : (
          <div className="cl-detalle">
            <div className="cl-detalle-header">
              <div className="cl-detalle-id">
                <div className="cl-avatar grande">{iniciales(c.nombre)}</div>
                <div>
                  <h2 className="cl-detalle-nombre">{c.nombre}</h2>
                  <span className="cl-sub">
                    {[c.telefono, c.domicilio].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
                  </span>
                  {c.notas && <p className="cl-notas-cliente">{c.notas}</p>}
                </div>
              </div>
              <div className="cl-detalle-acciones">
                <button type="button" className="cl-btn ghost" onClick={() => abrirEditar(c)}>Editar</button>
                <button type="button" className="cl-btn ghost danger" onClick={() => setConfirmEliminar(c)}>Eliminar</button>
              </div>
            </div>

            <div className="cl-saldo-card">
              <div className="cl-saldo-info">
                <span className="cl-card-label">{c.saldo > 0 ? 'Debe' : 'Saldo'}</span>
                <span className={`cl-saldo-grande ${c.saldo > 0 ? 'debe' : 'ok'}`}>
                  {c.saldo > 0 ? formatearMonto(c.saldo) : 'Al día'}
                </span>
                <span className="cl-sub">
                  {limite !== null
                    ? `Límite ${formatearMonto(limite)} · disponible ${formatearMonto(disponible)}`
                    : 'Sin límite de crédito'}
                </span>
              </div>
              <button
                type="button"
                className="cl-btn primary grande"
                onClick={abrirPago}
                disabled={c.saldo <= 0}
              >
                Registrar pago
              </button>
            </div>

            <div className="cl-card">
              <span className="cl-card-label">Estado de cuenta</span>
              {estado.movimientos.length === 0 ? (
                <div className="cl-vacio">Este cliente todavía no tiene movimientos.</div>
              ) : (
                <table className="cl-tabla">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Concepto</th>
                      <th>Usuario</th>
                      <th className="der">Monto</th>
                      <th className="der">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estado.movimientos.map((m) => (
                      <tr key={m.id}>
                        <td className="cl-nowrap">{fechaHora(m.fecha)}</td>
                        <td>
                          {m.tipo === 'cargo' ? (
                            <>
                              <span className="cl-badge cargo">Compra fiada</span>
                              {m.venta_id && (
                                <span className="cl-concepto-extra"> Venta N° {String(m.venta_id).padStart(6, '0')}</span>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="cl-badge pago">
                                {m.metodo_pago === 'qr' ? 'Pago por transferencia' : 'Pago en efectivo'}
                              </span>
                              {m.nota && <span className="cl-concepto-extra"> {m.nota}</span>}
                            </>
                          )}
                        </td>
                        <td>{m.usuario_nombre || '—'}</td>
                        <td className={`der cl-monto ${m.tipo}`}>
                          {m.tipo === 'cargo' ? '+ ' : '− '}
                          {formatearMonto(m.monto)}
                        </td>
                        <td className="der">{formatearMonto(m.saldo_despues)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ---------- Modal: nuevo / editar cliente ---------- */}
      <Modal
        abierto={!!modalForm}
        titulo={modalForm === 'editar' ? 'Editar cliente' : 'Nuevo cliente'}
        onCerrar={() => setModalForm(null)}
        ancho={480}
      >
        <div className="cl-form">
          <label className="cl-field">
            <span>Nombre</span>
            <input
              autoFocus
              value={form.nombre}
              onChange={(e) => { setForm({ ...form, nombre: e.target.value }); setErrorForm(''); }}
              onKeyDown={onEnter(guardarCliente)}
              placeholder="Ej: Juan Pérez"
            />
          </label>
          <label className="cl-field">
            <span>Teléfono (opcional)</span>
            <input
              value={form.telefono}
              onChange={(e) => setForm({ ...form, telefono: e.target.value })}
              onKeyDown={onEnter(guardarCliente)}
            />
          </label>
          <label className="cl-field">
            <span>Domicilio (opcional)</span>
            <input
              value={form.domicilio}
              onChange={(e) => setForm({ ...form, domicilio: e.target.value })}
              onKeyDown={onEnter(guardarCliente)}
            />
          </label>
          <label className="cl-field">
            <span>Límite de crédito (opcional)</span>
            <input
              inputMode="decimal"
              value={form.limite}
              onChange={(e) => { setForm({ ...form, limite: e.target.value }); setErrorForm(''); }}
              onKeyDown={onEnter(guardarCliente)}
              placeholder="Vacío = sin límite"
            />
          </label>
          <label className="cl-field">
            <span>Notas (opcional)</span>
            <input
              value={form.notas}
              onChange={(e) => setForm({ ...form, notas: e.target.value })}
              onKeyDown={onEnter(guardarCliente)}
            />
          </label>

          {errorForm && <div className="cl-error">{errorForm}</div>}

          <div className="cl-form-actions">
            <button type="button" className="cl-btn ghost" onClick={() => setModalForm(null)}>Cancelar</button>
            <button type="button" className="cl-btn primary" onClick={guardarCliente}>
              {modalForm === 'editar' ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ---------- Modal: registrar pago ---------- */}
      <Modal
        abierto={modalPago}
        titulo={c ? `Pago de ${c.nombre}` : 'Registrar pago'}
        onCerrar={() => setModalPago(false)}
        ancho={460}
      >
        {c && (
          <div className="cl-form">
            <div className="cl-pago-deuda">
              <span>Deuda actual</span>
              <strong>{formatearMonto(c.saldo)}</strong>
            </div>

            <label className="cl-field">
              <span>Monto que paga</span>
              <input
                autoFocus
                className="cl-input-grande"
                inputMode="decimal"
                placeholder="$ 0"
                value={pagoMonto}
                onChange={(e) => { setPagoMonto(e.target.value); setErrorPago(''); }}
                onKeyDown={onEnter(registrarPago)}
              />
            </label>
            <div className="cl-chips">
              <button type="button" className="cl-chip" onClick={() => { setPagoMonto(String(c.saldo).replace('.', ',')); setErrorPago(''); }}>
                Pagar todo ({formatearMonto(c.saldo)})
              </button>
            </div>

            <div className="cl-toggle">
              <button type="button" className={pagoMetodo === 'efectivo' ? 'active' : ''} onClick={() => setPagoMetodo('efectivo')}>
                Efectivo
              </button>
              <button type="button" className={pagoMetodo === 'qr' ? 'active' : ''} onClick={() => setPagoMetodo('qr')}>
                Transferencia
              </button>
            </div>
            {pagoMetodo === 'efectivo' && (
              <span className="cl-hint">El efectivo se suma a la caja abierta.</span>
            )}

            <label className="cl-field">
              <span>Nota (opcional)</span>
              <input
                value={pagoNota}
                onChange={(e) => setPagoNota(e.target.value)}
                onKeyDown={onEnter(registrarPago)}
                placeholder="Ej: pago parcial"
              />
            </label>

            {errorPago && <div className="cl-error">{errorPago}</div>}

            <div className="cl-form-actions">
              <button type="button" className="cl-btn ghost" onClick={() => setModalPago(false)}>Cancelar</button>
              <button type="button" className="cl-btn primary" onClick={registrarPago}>Registrar pago</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        abierto={!!confirmEliminar}
        titulo="Eliminar cliente"
        mensaje={
          confirmEliminar
            ? `¿Eliminar a "${confirmEliminar.nombre}"? Solo se puede si no tiene deuda. Su historial de ventas se conserva.`
            : ''
        }
        onConfirmar={confirmarEliminar}
        onCancelar={() => setConfirmEliminar(null)}
      />

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Clientes;