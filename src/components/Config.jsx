import { useState, useEffect } from 'react';
import Toast from './Toast';
import ConfirmDialog from './ConfirmDialog';
import './Config.css';

const FORM_VACIO = { id: null, nombre: '', pin: '', rol: 'empleado' };

const COLORES_AVATAR = [
  { bg: '#EEE9FB', fg: '#5530B0' },
  { bg: '#FCEFD9', fg: '#8A5A08' },
  { bg: '#DDF3EC', fg: '#1B6B53' },
  { bg: '#FBE4EA', fg: '#9C2F4E' },
];

function iniciales(nombre) {
  return nombre.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

function colorPara(id) {
  return COLORES_AVATAR[id % COLORES_AVATAR.length];
}

function Config() {
  const [mensajeBackup, setMensajeBackup] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [form, setForm] = useState(FORM_VACIO);
  const [editando, setEditando] = useState(false);
  const [mostrarPin, setMostrarPin] = useState(false);
  const [toast, setToast] = useState(null);

  const [confirmEliminarUsuario, setConfirmEliminarUsuario] = useState(null);
  const [confirmImportar, setConfirmImportar] = useState(false);

  const [nombreNegocio, setNombreNegocio] = useState('');
  const [aliasTransferencia, setAliasTransferencia] = useState('');
  const [guardandoDatos, setGuardandoDatos] = useState(false);

  const mostrarToast = (msg, tipo = 'error') => {
    setToast({ mensaje: msg, tipo });
    setTimeout(() => setToast(null), 4000);
  };

  const cargarUsuarios = async () => {
    const data = await window.api.usuarios.listar();
    setUsuarios(data);
  };

  const cargarDatosNegocio = async () => {
    const nombre = await window.api.config.obtener('nombre_negocio');
    const alias = await window.api.config.obtener('alias_transferencia');
    setNombreNegocio(nombre || '');
    setAliasTransferencia(alias || '');
  };

  useEffect(() => {
    cargarUsuarios();
    cargarDatosNegocio();
  }, []);

  const guardarDatosNegocio = async (e) => {
    e.preventDefault();
    if (!nombreNegocio.trim()) {
      mostrarToast('El nombre del negocio no puede quedar vacío');
      return;
    }
    setGuardandoDatos(true);
    await window.api.config.guardar('nombre_negocio', nombreNegocio.trim());
    await window.api.config.guardar('alias_transferencia', aliasTransferencia.trim());
    setGuardandoDatos(false);
    mostrarToast('Datos del negocio actualizados.', 'ok');
  };

  const exportarBackup = async () => {
    setMensajeBackup(null);
    const resultado = await window.api.backup.exportar();
    if (resultado.success) {
      mostrarToast('Backup guardado correctamente.', 'ok');
    } else if (resultado.error) {
      mostrarToast(resultado.error);
    }
  };

  const pedirImportarBackup = () => setConfirmImportar(true);

  const confirmarImportarBackup = async () => {
    setConfirmImportar(false);
    const resultado = await window.api.backup.importar();
    if (resultado.success) {
      mostrarToast(resultado.mensaje || 'Backup restaurado correctamente.', 'ok');
    } else if (resultado.error) {
      mostrarToast(resultado.error);
    }
  };

  const handleChangeUsuario = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmitUsuario = async (e) => {
    e.preventDefault();

    if (!form.nombre || (!editando && !form.pin)) {
      mostrarToast('Nombre y PIN son obligatorios');
      return;
    }

    const resultado = editando
      ? await window.api.usuarios.actualizar({ id: form.id, nombre: form.nombre, pin: form.pin || null, rol: form.rol })
      : await window.api.usuarios.crear({ nombre: form.nombre, pin: form.pin, rol: form.rol });

    if (resultado && resultado.success === false) {
      mostrarToast(resultado.error);
      return;
    }

    setForm(FORM_VACIO);
    setEditando(false);
    setMostrarPin(false);
    cargarUsuarios();
  };

  const editarUsuario = (u) => {
    setForm({ id: u.id, nombre: u.nombre, pin: '', rol: u.rol });
    setEditando(true);
    setMostrarPin(false);
  };

  const cancelarEdicionUsuario = () => {
    setForm(FORM_VACIO);
    setEditando(false);
    setMostrarPin(false);
  };

  const pedirEliminarUsuario = (u) => {
    if (u.rol === 'dueño' && usuarios.filter((x) => x.rol === 'dueño').length <= 1) {
      mostrarToast('No podés eliminar al único dueño de la cuenta.');
      return;
    }
    setConfirmEliminarUsuario(u);
  };

  const confirmarEliminarUsuario = async () => {
    await window.api.usuarios.eliminar(confirmEliminarUsuario.id);
    setConfirmEliminarUsuario(null);
    cargarUsuarios();
  };

  return (
    <div className="cfg-root">
      <div className="cfg-header">
        <span className="cfg-title">Configuración</span>
        <div className="cfg-backup-actions">
          <button className="cfg-btn-backup" onClick={exportarBackup}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" />
            </svg>
            Exportar
          </button>
          <button className="cfg-btn-backup" onClick={pedirImportarBackup}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 15V4" /><path d="M7 9l5-5 5 5" /><path d="M5 20h14" />
            </svg>
            Importar
          </button>
        </div>
      </div>

      <span className="cfg-section-title">Datos del negocio</span>

      <form onSubmit={guardarDatosNegocio} className="cfg-negocio-card">
        <div className="cfg-negocio-fields">
          <label className="cfg-field">
            <span>Nombre del negocio</span>
            <input
              value={nombreNegocio}
              onChange={(e) => setNombreNegocio(e.target.value)}
              placeholder="Ej: Almacén Don José"
            />
          </label>
          <label className="cfg-field">
            <span>Alias de transferencia (para cobros por QR)</span>
            <input
              value={aliasTransferencia}
              onChange={(e) => setAliasTransferencia(e.target.value)}
              placeholder="Ej: mi.almacen.mp"
            />
          </label>
        </div>
        <button type="submit" className="cfg-btn-crear" disabled={guardandoDatos}>
          {guardandoDatos ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </form>

      <span className="cfg-section-title">Usuarios</span>

      <div className="cfg-grid">
        <div className="cfg-users-table-wrap">
          <div className="cfg-users-cols">
            <span>Nombre</span><span>Rol</span><span></span>
          </div>
          {usuarios.map((u) => {
            const color = colorPara(u.id);
            const esUnicoDueño = u.rol === 'dueño' && usuarios.filter((x) => x.rol === 'dueño').length <= 1;
            return (
              <div key={u.id} className="cfg-user-row">
                <span className="cfg-user-cell">
                  <span className="cfg-user-avatar" style={{ background: color.bg, color: color.fg }}>
                    {iniciales(u.nombre)}
                  </span>
                  {u.nombre}
                </span>
                <span>
                  <span className={`cfg-role-badge ${u.rol === 'dueño' ? 'owner' : ''}`}>
                    {u.rol === 'dueño' ? 'Dueño' : 'Empleado'}
                  </span>
                </span>
                <span className="cfg-user-actions">
                  <button className="cfg-icon-btn" onClick={() => editarUsuario(u)} aria-label="Editar">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" />
                    </svg>
                  </button>
                  <button
                    className={`cfg-icon-btn ${esUnicoDueño ? '' : 'danger'}`}
                    onClick={() => pedirEliminarUsuario(u)}
                    aria-label="Eliminar"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />
                    </svg>
                  </button>
                </span>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSubmitUsuario} className="cfg-form-card">
          <span className="cfg-form-title">{editando ? 'Editar usuario' : 'Nuevo usuario'}</span>

          <label className="cfg-field">
            <span>Nombre</span>
            <input name="nombre" value={form.nombre} onChange={handleChangeUsuario} />
          </label>

          <label className="cfg-field">
            <span>PIN</span>
            <div className="cfg-pin-wrap">
              <input
                name="pin"
                type={mostrarPin ? 'text' : 'password'}
                placeholder={editando ? 'Dejar en blanco para no cambiar' : ''}
                value={form.pin}
                onChange={handleChangeUsuario}
                inputMode="numeric"
                maxLength={6}
              />
              <button type="button" className="cfg-pin-toggle" onClick={() => setMostrarPin(!mostrarPin)}>
                {mostrarPin ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            <span className="cfg-field-hint">Entre 4 y 6 números.</span>
          </label>

          <div className="cfg-field">
            <span>Rol</span>
            <div className="cfg-rol-toggle">
              <button
                type="button"
                className={form.rol === 'empleado' ? 'active' : ''}
                onClick={() => setForm({ ...form, rol: 'empleado' })}
              >
                Empleado
              </button>
              <button
                type="button"
                className={form.rol === 'dueño' ? 'active' : ''}
                onClick={() => setForm({ ...form, rol: 'dueño' })}
              >
                Dueño
              </button>
            </div>
            <span className="cfg-field-hint">
              {form.rol === 'dueño' ? 'Ve todas las secciones.' : 'Ve Punto de Venta y Stock.'}
            </span>
          </div>

          <button type="submit" className="cfg-btn-crear">
            {editando ? 'Guardar cambios' : 'Crear usuario'}
          </button>
          {editando && (
            <button type="button" className="cfg-btn-cancelar-inline" onClick={cancelarEdicionUsuario}>
              Cancelar edición
            </button>
          )}
        </form>
      </div>

      <ConfirmDialog
        abierto={!!confirmEliminarUsuario}
        titulo={confirmEliminarUsuario ? `¿Eliminar a ${confirmEliminarUsuario.nombre}?` : ''}
        mensaje="Ya no va a poder entrar a la caja. Sus ventas anteriores quedan en los reportes."
        onConfirmar={confirmarEliminarUsuario}
        onCancelar={() => setConfirmEliminarUsuario(null)}
      />

      <ConfirmDialog
        abierto={confirmImportar}
        titulo="Importar backup"
        mensaje="Esto va a REEMPLAZAR todos los datos actuales por los del backup que elijas. Esta acción no se puede deshacer."
        onConfirmar={confirmarImportarBackup}
        onCancelar={() => setConfirmImportar(false)}
      />

      <Toast mensaje={toast?.mensaje} tipo={toast?.tipo} onCerrar={() => setToast(null)} />
    </div>
  );
}

export default Config;