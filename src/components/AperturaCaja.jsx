import { useState, useEffect, useRef } from 'react';
import { parseMonto, formatearMonto } from '../utils/dinero';
import './AperturaCaja.css';

function fechaHoraLarga(iso) {
  const d = new Date(iso);
  const fecha = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return { fecha, hora };
}

function IconoCaja() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6 9.5v.01M18 14.5v.01" />
    </svg>
  );
}

// modo: 'cerrar' (hay una caja de un día anterior sin cerrar) → 'resultado' → 'abrir'
function AperturaCaja({ usuario, cajaPrevia, onListo, onCambiarUsuario }) {
  const [modo, setModo] = useState(cajaPrevia ? 'cerrar' : 'abrir');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [ultimoCierre, setUltimoCierre] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    window.api.caja.ultimoCierre().then(setUltimoCierre);
  }, []);

  useEffect(() => {
    if (modo !== 'resultado' && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [modo]);

  const cerrarPrevia = async () => {
    const contado = parseMonto(texto);
    if (Number.isNaN(contado) || contado < 0) {
      setError('Ingresá cuánto efectivo hay en la caja.');
      return;
    }
    setGuardando(true);
    setError('');
    const res = await window.api.caja.cerrar({ efectivoContado: contado, usuarioId: usuario.id });
    setGuardando(false);
    if (res && res.success === false) {
      setError(res.error || 'No se pudo cerrar la caja.');
      return;
    }
    setResultado(res);
    setTexto('');
    setModo('resultado');
    window.api.caja.ultimoCierre().then(setUltimoCierre);
  };

  const abrir = async () => {
    const monto = texto.trim() === '' ? 0 : parseMonto(texto);
    if (Number.isNaN(monto) || monto < 0) {
      setError('El monto no es válido.');
      return;
    }
    setGuardando(true);
    setError('');
    const res = await window.api.caja.abrir({ montoInicial: monto, usuarioId: usuario.id });
    setGuardando(false);
    if (res && res.success === false) {
      setError(res.error || 'No se pudo abrir la caja.');
      return;
    }
    onListo();
  };

  const accionPrincipal = modo === 'cerrar' ? cerrarPrevia : abrir;

  const handleKey = (e) => {
    if (e.key === 'Enter' && !guardando) accionPrincipal();
  };

  const diferencia = resultado ? resultado.diferencia : 0;
  const estadoResultado = diferencia === 0 ? 'ok' : diferencia > 0 ? 'sobra' : 'falta';

  const inicio = cajaPrevia ? fechaHoraLarga(cajaPrevia.fecha_apertura) : null;

  return (
    <div className="ap-root">
      <div className="ap-card">
        <div className="ap-icon">
          <IconoCaja />
        </div>

        {modo === 'cerrar' && (
          <>
            <h1 className="ap-title">Quedó una caja sin cerrar</h1>
            <p className="ap-subtitle">
              La caja del <strong>{inicio.fecha}</strong> (abierta a las {inicio.hora}
              {cajaPrevia.usuario_apertura_nombre ? ` por ${cajaPrevia.usuario_apertura_nombre}` : ''}) sigue abierta.
              Contá el efectivo que hay y cerrala antes de abrir la de hoy.
            </p>

            <label className="ap-label" htmlFor="ap-input">¿Cuánto efectivo hay en la caja ahora?</label>
            <input
              id="ap-input"
              ref={inputRef}
              className="ap-input"
              inputMode="decimal"
              placeholder="$ 0"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setError(''); }}
              onKeyDown={handleKey}
            />
          </>
        )}

        {modo === 'resultado' && resultado && (
          <>
            <h1 className="ap-title">Caja anterior cerrada</h1>
            <div className={`ap-resultado ${estadoResultado}`}>
              <span className="ap-resultado-titulo">
                {estadoResultado === 'ok' && 'Caja correcta'}
                {estadoResultado === 'sobra' && `Sobraron ${formatearMonto(diferencia)}`}
                {estadoResultado === 'falta' && `Faltaron ${formatearMonto(Math.abs(diferencia))}`}
              </span>
              <div className="ap-resultado-fila">
                <span>Esperado</span>
                <span>{formatearMonto(resultado.esperado)}</span>
              </div>
              <div className="ap-resultado-fila">
                <span>Contado</span>
                <span>{formatearMonto(resultado.contado)}</span>
              </div>
            </div>
          </>
        )}

        {modo === 'abrir' && (
          <>
            <h1 className="ap-title">Abrir caja</h1>
            <p className="ap-subtitle">
              Hola, <strong>{usuario.nombre}</strong>. Antes de empezar a vender, contá el efectivo con el que arrancás.
            </p>

            <label className="ap-label" htmlFor="ap-input">¿Con cuánto efectivo inicial abrís la caja?</label>
            <input
              id="ap-input"
              ref={inputRef}
              className="ap-input"
              inputMode="decimal"
              placeholder="$ 0"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setError(''); }}
              onKeyDown={handleKey}
            />

            {ultimoCierre && ultimoCierre.efectivo_contado > 0 && (
              <button
                type="button"
                className="ap-sugerencia"
                onClick={() => { setTexto(String(ultimoCierre.efectivo_contado).replace('.', ',')); setError(''); inputRef.current?.focus(); }}
              >
                La última caja cerró con {formatearMonto(ultimoCierre.efectivo_contado)} · usar ese monto
              </button>
            )}
          </>
        )}

        {error && <div className="ap-error">{error}</div>}

        {modo === 'cerrar' && (
          <button type="button" className="ap-btn" onClick={cerrarPrevia} disabled={guardando}>
            {guardando ? 'Cerrando…' : 'Cerrar caja anterior'}
          </button>
        )}
        {modo === 'resultado' && (
          <button
            type="button"
            className="ap-btn"
            onClick={() => { setError(''); setModo('abrir'); }}
          >
            Continuar y abrir la caja de hoy
          </button>
        )}
        {modo === 'abrir' && (
          <button type="button" className="ap-btn" onClick={abrir} disabled={guardando}>
            {guardando ? 'Abriendo…' : 'Abrir caja'}
          </button>
        )}

        <button type="button" className="ap-link" onClick={onCambiarUsuario}>
          Cambiar de usuario
        </button>
      </div>
    </div>
  );
}

export default AperturaCaja;