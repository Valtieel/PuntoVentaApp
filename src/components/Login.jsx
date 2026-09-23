import { useState, useEffect, useRef } from 'react';
import './Login.css';

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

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

function Login({ onLogin }) {
  const [usuarios, setUsuarios] = useState([]);
  const [usuarioSeleccionado, setUsuarioSeleccionado] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [ahora, setAhora] = useState(new Date());

  const bloqueado = useRef(false); // evita doble submit mientras valida

  useEffect(() => {
    window.api.usuarios.listar().then(setUsuarios);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setAhora(new Date()), 15000);
    return () => clearInterval(interval);
  }, []);

  const elegirUsuario = (u) => {
    setUsuarioSeleccionado(u);
    setPin('');
    setError(false);
  };

  const volverAtras = () => {
    setUsuarioSeleccionado(null);
    setPin('');
    setError(false);
  };

  const confirmarPin = async (pinActual) => {
    bloqueado.current = true;
    const resultado = await window.api.usuarios.validarPin({
      usuario_id: usuarioSeleccionado.id,
      pin: pinActual,
    });
    if (resultado) {
      onLogin(resultado);
    } else {
      setTimeout(() => {
        setPin('');
        setError(true);
        setShakeKey((k) => k + 1);
        bloqueado.current = false;
      }, 160);
    }
  };

  const presionarTecla = (k) => {
    if (bloqueado.current) return;
    if (k === 'del') {
      setPin((p) => p.slice(0, -1));
      setError(false);
      return;
    }
    const nuevoPin = (error ? '' : pin) + k;
    setError(false);
    if (nuevoPin.length < 4) {
      setPin(nuevoPin);
      return;
    }
    setPin(nuevoPin);
    confirmarPin(nuevoPin);
  };

  // Atajos de teclado físico
  useEffect(() => {
    const handleKey = (e) => {
      if (!usuarioSeleccionado) return;
      if (/^[0-9]$/.test(e.key)) presionarTecla(e.key);
      else if (e.key === 'Backspace') presionarTecla('del');
      else if (e.key === 'Escape') volverAtras();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioSeleccionado, pin, error]);

  const hora = ahora.getHours();
  const saludo = hora < 13 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
  const horaLabel = String(hora).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
  const fechaLabel = `${DAYS[ahora.getDay()]} ${ahora.getDate()} de ${MONTHS[ahora.getMonth()]}`;

  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <div className="login-root">
      <div className="login-panel">
        <div className="login-left">
          <div className="login-brand">
            <div className="login-brand-icon">
              <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="#6B3FD1" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
                <path d="M5 12l2-6h18l2 6" />
                <path d="M5 12a3.7 3.7 0 0 0 7.3 0 3.7 3.7 0 0 0 7.4 0 3.7 3.7 0 0 0 7.3 0" />
                <path d="M7 16v10h18V16" />
                <path d="M13 26v-6h6v6" />
              </svg>
            </div>
            <div className="login-brand-text">
              <span className="login-brand-name">Mi Almacén</span>
              <span className="login-brand-sub">Caja 1</span>
            </div>
          </div>

          <div className="login-clock">
            <span className="login-greeting">{saludo}</span>
            <span className="login-time">{horaLabel}</span>
            <span className="login-date">{fechaLabel}</span>
          </div>

          <div className="login-status">
            <span className="login-status-dot" />
            Sistema listo
          </div>
        </div>

        <div className="login-right">
          {!usuarioSeleccionado ? (
            <div className="login-users-wrap">
              <div className="login-users-header">
                <span className="login-users-title">¿Quién atiende?</span>
                <span className="login-users-subtitle">Tocá tu nombre para entrar.</span>
              </div>
              <div className="login-users-grid">
                {usuarios.map((u) => {
                  const color = colorPara(u.id);
                  return (
                    <button key={u.id} className="login-user-card" onClick={() => elegirUsuario(u)}>
                      <span className="login-user-avatar" style={{ background: color.bg, color: color.fg }}>
                        {iniciales(u.nombre)}
                      </span>
                      <span className="login-user-info">
                        <span className="login-user-name">{u.nombre}</span>
                        <span className={`login-user-role ${u.rol === 'dueño' ? 'owner' : ''}`}>
                          {u.rol === 'dueño' ? 'Dueño' : 'Empleado'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="login-pin-wrap">
              <button className="login-back" onClick={volverAtras}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Volver
              </button>

              <div className="login-pin-center">
                <div className="login-pin-header">
                  <span
                    className="login-pin-avatar"
                    style={{
                      background: colorPara(usuarioSeleccionado.id).bg,
                      color: colorPara(usuarioSeleccionado.id).fg,
                    }}
                  >
                    {iniciales(usuarioSeleccionado.nombre)}
                  </span>
                  <span className="login-pin-hello">Hola, {usuarioSeleccionado.nombre.split(' ')[0]}</span>
                  <span className="login-pin-instruction">Ingresá tu PIN</span>
                </div>

                <div className="login-pin-dots-wrap">
                  <div key={shakeKey} className={`login-pin-dots ${error ? 'shake' : ''}`}>
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={`login-pin-dot ${i < pin.length ? 'filled' : ''} ${error ? 'error' : ''}`}
                      />
                    ))}
                  </div>
                  {error && (
                    <div className="login-pin-error">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7.5v5.5" />
                        <path d="M12 16.5v.01" />
                      </svg>
                      PIN incorrecto. Probá de nuevo.
                    </div>
                  )}
                </div>

                <div className="login-numpad">
                  {teclas.map((k, i) =>
                    k === '' ? (
                      <span key={i} className="login-numpad-blank" />
                    ) : (
                      <button
                        key={i}
                        className={`login-numpad-key ${k === 'del' ? 'del' : ''}`}
                        onClick={() => presionarTecla(k)}
                      >
                        {k === 'del' ? (
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5E5E6A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 5H9l-6 7 6 7h12z" />
                            <path d="M17 9.5l-5 5M12 9.5l5 5" />
                          </svg>
                        ) : (
                          k
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Login;