import { useState, useEffect, useCallback } from 'react';
import './Sidebar.css';

const NAV = [
  { id: 'venta', label: 'Punto de Venta', icon: 'pos', atajo: 'F1' },
  { id: 'caja', label: 'Caja', icon: 'caja', atajo: 'F3' },
  { id: 'clientes', label: 'Clientes', icon: 'cli', atajo: 'F4' },
  { id: 'stock', label: 'Stock', icon: 'stock', atajo: 'F5' },
  { id: 'productos', label: 'Productos', icon: 'prod', atajo: 'F6' },
  { id: 'promociones', label: 'Promociones', icon: 'promo', atajo: 'F7' },
  { id: 'proveedores', label: 'Proveedores', icon: 'prov', atajo: 'F8' },
  { id: 'reportes', label: 'Reportes', icon: 'rep', atajo: 'F9' },
  { id: 'historial', label: 'Historial', icon: 'hist', atajo: 'F10' },
  { id: 'config', label: 'Configuración', icon: 'conf', atajo: 'F11' },
];

const PANTALLAS_PARA_TODOS = ['venta', 'caja', 'clientes', 'stock'];

function inicioDeHoy() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function formatearHora(d) {
  if (!d) return '';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function iniciales(nombre) {
  return nombre.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

function Icono({ tipo }) {
  const props = {
    width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
  if (tipo === 'pos')
    return (
      <svg {...props}>
        <path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6" />
        <circle cx="9" cy="19" r="1.5" />
        <circle cx="17" cy="19" r="1.5" />
      </svg>
    );
  if (tipo === 'caja')
    return (
      <svg {...props}>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6 9.5v.01M18 14.5v.01" />
      </svg>
    );
  if (tipo === 'cli')
    return (
      <svg {...props}>
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
        <path d="M16 5.2a3 3 0 0 1 0 5.6" />
        <path d="M18 14c1.9.6 3 2.3 3 5" />
      </svg>
    );
  if (tipo === 'stock')
    return (
      <svg {...props}>
        <path d="M3 7l9-4 9 4-9 4-9-4z" />
        <path d="M3 7v10l9 4 9-4V7" />
        <path d="M3 7l9 4 9-4" />
      </svg>
    );
  if (tipo === 'prod')
    return (
      <svg {...props}>
        <path d="M21 8l-9-5-9 5 9 5 9-5z" />
        <path d="M3 8v8l9 5 9-5V8" />
        <path d="M12 13v8" />
      </svg>
    );
  if (tipo === 'promo')
    return (
      <svg {...props}>
        <path d="M3 12V4h8l9 9-8 8-9-9z" />
        <circle cx="7.5" cy="8.5" r="1.3" />
      </svg>
    );
  if (tipo === 'prov')
    return (
      <svg {...props}>
        <rect x="3" y="10" width="14" height="8" rx="1" />
        <path d="M17 13h2.5l1.5 3v2h-4" />
        <circle cx="7.5" cy="18.5" r="1.5" />
        <circle cx="17.5" cy="18.5" r="1.5" />
      </svg>
    );
  if (tipo === 'rep')
    return (
      <svg {...props}>
        <path d="M4 20h16" />
        <path d="M7 16v-5" />
        <path d="M12 16V7" />
        <path d="M17 16v-8" />
      </svg>
    );
  if (tipo === 'hist')
    return (
      <svg {...props}>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v4h4" />
        <path d="M12 7v5l3 3" />
      </svg>
    );
  return (
    <svg {...props}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

function Sidebar({ pantallaActiva, onCambiarPantalla, usuario, esDueño, onCerrarSesion, sesionDesde, caja }) {
  const [modoOscuro, setModoOscuro] = useState(false);
  const [turno, setTurno] = useState({ cantidad: 0, total: 0 });
  const [nombreNegocio, setNombreNegocio] = useState('');

  useEffect(() => {
    window.api.config.obtener('nombre_negocio').then((valor) => {
      if (valor) setNombreNegocio(valor);
    });
  }, []);

  const cargarTurno = useCallback(() => {
    window.api.reportes
      .resumen({ desde: inicioDeHoy(), hasta: new Date().toISOString() })
      .then(setTurno);
  }, []);

  useEffect(() => {
    cargarTurno();
    const interval = setInterval(cargarTurno, 15000);
    window.addEventListener('app:refrescar-turno', cargarTurno);
    return () => {
      clearInterval(interval);
      window.removeEventListener('app:refrescar-turno', cargarTurno);
    };
  }, [cargarTurno]);

  const toggleModoOscuro = () => {
    setModoOscuro(!modoOscuro);
    document.documentElement.setAttribute('data-theme', !modoOscuro ? 'dark' : 'light');
  };

  const secciones = NAV.filter((s) => PANTALLAS_PARA_TODOS.includes(s.id) || esDueño);

  const desdeCaja = caja && caja.fecha_apertura ? new Date(caja.fecha_apertura) : sesionDesde;

  return (
    <nav className="sb-root">
      <div className="sb-header">
        <div className="sb-brand">
          <div className="sb-brand-avatar">MA</div>
          <div className="sb-brand-info">
            <span className="sb-brand-name">{nombreNegocio}</span>
          </div>
        </div>
        <div className="sb-user-card">
          <div className="sb-user-avatar">{iniciales(usuario.nombre)}</div>
          <div className="sb-user-info">
            <span className="sb-user-name">{usuario.nombre}</span>
            <span className="sb-user-role">{usuario.rol === 'dueño' ? 'Dueño' : 'Empleado'}</span>
          </div>
        </div>
      </div>

      <div className="sb-nav">
        <span className="sb-nav-label">Menú</span>
        {secciones.map((s) => (
          <button
            key={s.id}
            className={`sb-nav-item ${pantallaActiva === s.id ? 'active' : ''}`}
            onClick={() => onCambiarPantalla(s.id)}
          >
            <Icono tipo={s.icon} />
            <span className="sb-nav-item-label">{s.label}</span>
            <span className="sb-nav-item-atajo">{s.atajo}</span>
          </button>
        ))}
      </div>

      <div className="sb-turno-wrap">
        <span className="sb-nav-label">Turno</span>
        <div className="sb-turno-card">
          <div className="sb-turno-top">
            <span className="sb-turno-dot" />
            <span className="sb-turno-status">Caja abierta</span>
            {desdeCaja && <span className="sb-turno-desde">desde {formatearHora(desdeCaja)}</span>}
          </div>
          <div className="sb-turno-stats">
            <div className="sb-turno-stat">
              <span className="sb-turno-stat-label">Ventas</span>
              <span className="sb-turno-stat-value">{turno.cantidad}</span>
            </div>
            <div className="sb-turno-stat">
              <span className="sb-turno-stat-label">Vendido hoy</span>
              <span className="sb-turno-stat-value">{formatearPrecio(turno.total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="sb-bottom">
        <button className="sb-bottom-item" onClick={toggleModoOscuro}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="sb-bottom-icon">
            <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
          </svg>
          <span className="sb-bottom-label">Modo oscuro</span>
          <span className={`sb-switch ${modoOscuro ? 'on' : ''}`}>
            <span className="sb-switch-knob" />
          </span>
        </button>
        <div className="sb-bottom-divider" />
        <button className="sb-bottom-item danger" onClick={onCerrarSesion}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="sb-bottom-icon">
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
            <path d="M10 16l-4-4 4-4" />
            <path d="M6 12h10" />
          </svg>
          <span className="sb-bottom-label">Cerrar sesión</span>
        </button>
      </div>
    </nav>
  );
}

export default Sidebar;