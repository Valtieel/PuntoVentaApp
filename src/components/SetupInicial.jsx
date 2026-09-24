import { useState, useEffect, useRef } from 'react';
import './SetupInicial.css';

const NOMBRES_PASO = ['Tu negocio', 'El dueño', 'Tu PIN'];

const ANILLOS_IZQ = [
  { s: 320, x: -120, y: -80, d: 38, o: 0.10 },
  { s: 180, x: 260, y: 180, d: 30, o: 0.14 },
  { s: 420, x: 140, y: 520, d: 46, o: 0.08 },
  { s: 90, x: 60, y: 300, d: 24, o: 0.18 },
];
const PUNTOS_IZQ = [
  { x: 340, y: 90, s: 10, d: 5 },
  { x: 80, y: 640, s: 14, d: 7 },
  { x: 300, y: 420, s: 8, d: 6 },
  { x: 200, y: 120, s: 6, d: 4 },
  { x: 380, y: 700, s: 12, d: 8 },
];
const ANILLOS_DER = [
  { s: 520, x: 320, y: -220, d: 60 },
  { s: 340, x: -140, y: 400, d: 48 },
  { s: 160, x: 460, y: 460, d: 34 },
];
const ANILLOS_FINAL = [
  { s: 460, x: -160, y: -180, d: 52, a: 0.10 },
  { s: 230, x: 900, y: 60, d: 36, a: 0.14 },
  { s: 540, x: 780, y: 400, d: 64, a: 0.08 },
  { s: 180, x: 100, y: 500, d: 30, a: 0.14 },
  { s: 110, x: 940, y: 540, d: 26, a: 0.18 },
];
const PUNTOS_FINAL = [
  { x: 200, y: 140, s: 10, d: 5 },
  { x: 980, y: 260, s: 14, d: 7 },
  { x: 300, y: 600, s: 8, d: 6 },
  { x: 860, y: 120, s: 6, d: 4 },
  { x: 140, y: 380, s: 12, d: 8 },
];

function iniciales(nombre) {
  return nombre.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

function BgDecorativo({ anillos, puntos, claseAnillo }) {
  return (
    <div className="setup-bg" aria-hidden="true">
      {anillos.map((r, i) => (
        <span
          key={'r' + i}
          className={claseAnillo}
          style={{
            left: r.x, top: r.y, width: r.s, height: r.s,
            borderColor: r.o ? `rgba(255,255,255,${r.o})` : undefined,
            animationDuration: `${r.d}s`, animationDelay: `-${i * 7}s`,
          }}
        />
      ))}
      {puntos.map((p, i) => (
        <span
          key={'d' + i}
          className="setup-bg-dot"
          style={{
            left: p.x, top: p.y, width: p.s, height: p.s,
            animationDuration: `${p.d}s`, animationDelay: `-${i * 1.3}s`,
          }}
        />
      ))}
    </div>
  );
}

function BgRight() {
  return (
    <div className="setup-bg" aria-hidden="true">
      <div className="setup-bg-grid" />
      {ANILLOS_DER.map((r, i) => (
        <span
          key={i}
          className="setup-bg-ring-light"
          style={{
            left: r.x, top: r.y, width: r.s, height: r.s,
            animationDuration: `${r.d}s`, animationDelay: `-${i * 9}s`,
          }}
        />
      ))}
    </div>
  );
}

function PinDots({ valor, slots, opcionalDesde, estado }) {
  // estado: 'normal' | 'muted' | 'error' | 'ok'
  return (
    <div className={`setup-pin-dots ${estado === 'error' ? 'shake' : ''}`}>
      {Array.from({ length: slots }).map((_, i) => {
        const lleno = i < valor.length;
        const opcional = opcionalDesde != null && i >= opcionalDesde && !lleno;
        return (
          <span
            key={i}
            className={`setup-pin-dot ${lleno ? 'filled' : ''} ${estado} ${opcional ? 'optional' : ''}`}
          />
        );
      })}
    </div>
  );
}

function SetupInicial({ onCompletado }) {
  const [step, setStep] = useState(1);
  const [biz, setBiz] = useState('');
  const [owner, setOwner] = useState('');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [phase, setPhase] = useState('new'); // 'new' | 'confirm'
  const [err, setErr] = useState(false);
  const [ok, setOk] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [listo, setListo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const bizInputRef = useRef(null);
  const ownerInputRef = useRef(null);

  useEffect(() => {
    if (step === 1) bizInputRef.current?.focus();
    if (step === 2) ownerInputRef.current?.focus();
  }, [step]);

  const canNext = () => {
    if (step === 1) return biz.trim().length >= 2;
    if (step === 2) return owner.trim().length >= 2;
    if (step === 3) return phase === 'new' ? pin1.length >= 4 : pin2.length === pin1.length;
    return false;
  };

  const finalizarSetup = async (pinFinal) => {
    setGuardando(true);
    await window.api.config.guardar('nombre_negocio', biz.trim());
    const resultado = await window.api.usuarios.crear({ nombre: owner.trim(), pin: pinFinal, rol: 'dueño' });
    setGuardando(false);
    if (resultado && resultado.success === false) {
      setErr(true);
      setPin1('');
      setPin2('');
      setPhase('new');
      return;
    }
    setStep(4);
  };

  const checkPin = (valorPin2) => {
    if (valorPin2 === pin1) {
      setPin2(valorPin2);
      setOk(true);
      setErr(false);
      setTimeout(() => finalizarSetup(pin1), 700);
    } else {
      setPin2(valorPin2);
      setTimeout(() => {
        setPin2('');
        setErr(true);
        setShakeKey((k) => k + 1);
      }, 160);
    }
  };

  const next = () => {
    if (!canNext()) return;
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    if (phase === 'new') {
      setPhase('confirm');
      setPin2('');
      setErr(false);
      return;
    }
    checkPin(pin2);
  };

  const back = () => {
    if (step === 3 && phase === 'confirm') {
      setPhase('new');
      setPin2('');
      setErr(false);
      setOk(false);
      return;
    }
    if (step > 1) setStep(step - 1);
  };

  const presionarTecla = (k) => {
    if (ok || guardando) return;
    if (phase === 'new') {
      if (k === 'del') {
        setPin1((p) => p.slice(0, -1));
        return;
      }
      if (pin1.length < 6) setPin1(pin1 + k);
      return;
    }
    if (k === 'del') {
      setPin2((p) => p.slice(0, -1));
      setErr(false);
      return;
    }
    const nuevo = (err ? '' : pin2) + k;
    if (nuevo.length < pin1.length) {
      setPin2(nuevo);
      setErr(false);
      return;
    }
    checkPin(nuevo);
  };

  useEffect(() => {
    const handleKey = (e) => {
      if (step === 4) return;
      if (step === 3 && /^[0-9]$/.test(e.key)) presionarTecla(e.key);
      else if (step === 3 && e.key === 'Backspace') presionarTecla('del');
      else if (e.key === 'Enter') next();
      else if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, phase, pin1, pin2, err, biz, owner]);

  const first = owner.trim().split(/\s+/)[0] || '';
  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  const pasos = [
    { label: NOMBRES_PASO[0], value: biz.trim() || 'Nombre del local', done: step > 1, cur: step === 1 },
    { label: NOMBRES_PASO[1], value: owner.trim() || 'Quién administra', done: step > 2, cur: step === 2 },
    { label: NOMBRES_PASO[2], value: step > 3 || phase === 'confirm' ? 'PIN elegido' : 'Para entrar cada día', done: step > 3, cur: step === 3 },
  ];

  if (step === 4) {
    return (
      <div className="setup-final">
        <BgDecorativo anillos={ANILLOS_FINAL} puntos={PUNTOS_FINAL} claseAnillo="setup-bg-ring-final" />
        <div className="setup-final-hero">
          <div className="setup-final-icon-wrap">
            <span className="setup-ripple" />
            <span className="setup-ripple" style={{ animationDelay: '1s' }} />
            <span className="setup-ripple" style={{ animationDelay: '2s' }} />
            <div className="setup-final-icon">
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#6B3FD1" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </div>
          </div>
          <div className="setup-final-text">
            <span className="setup-final-title">¡Todo listo, {first}!</span>
            <span className="setup-final-sub">
              <strong>{biz.trim()}</strong> ya está preparado para vender.
            </span>
          </div>
        </div>

        <div className="setup-final-cards">
          <div className="setup-final-card">
            <span>Negocio</span>
            <span className="setup-final-card-value">{biz.trim()}</span>
          </div>
          <div className="setup-final-card">
            <span>Dueño</span>
            <span className="setup-final-card-value">{owner.trim()}</span>
          </div>
          <div className="setup-final-card">
            <span>PIN</span>
            <span className="setup-final-card-value">Guardado · {pin1.length} números</span>
          </div>
        </div>

        <div className="setup-final-actions">
          <button className="setup-final-btn" onClick={() => onCompletado({ nombreNegocio: biz.trim() })}>
            Empezar a vender
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
            </svg>
          </button>
          <span className="setup-final-hint">Tu PIN es personal. Los empleados se suman después desde Configuración.</span>
        </div>

        <span className="setup-final-footer">Desarrollado por <strong>Imanol Benitez</strong></span>
      </div>
    );
  }

  return (
    <div className="setup-root">
      <div className="setup-left">
        <BgDecorativo anillos={ANILLOS_IZQ} puntos={PUNTOS_IZQ} claseAnillo="setup-bg-ring" />

        <div className="setup-brand">
          <div className="setup-brand-icon">
            <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="#6B3FD1" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
              <path d="M5 12l2-6h18l2 6" />
              <path d="M5 12a3.7 3.7 0 0 0 7.3 0 3.7 3.7 0 0 0 7.4 0 3.7 3.7 0 0 0 7.3 0" />
              <path d="M7 16v10h18V16" />
              <path d="M13 26v-6h6v6" />
            </svg>
          </div>
          <span className="setup-brand-name">Mercantil+</span>
        </div>

        <div className="setup-left-body">
          <div className="setup-left-heading">
            <span className="setup-left-eyebrow">¡Bienvenido!</span>
            <span className="setup-left-title">Vamos a preparar tu caja.</span>
            <span className="setup-left-desc">Son tres pasos y te lleva menos de un minuto.</span>
          </div>

          <div className="setup-checklist">
            {pasos.map((p, i) => (
              <div key={i} className="setup-checklist-item" style={{ opacity: p.done || p.cur ? 1 : 0.6 }}>
                <span className={`setup-checklist-badge ${p.done || p.cur ? 'active' : ''}`}>
                  {p.done ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6B3FD1" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    <span className={p.cur ? 'setup-checklist-num-cur' : 'setup-checklist-num'}>{i + 1}</span>
                  )}
                </span>
                <span className="setup-checklist-text">
                  <span className="setup-checklist-label">{p.label}</span>
                  <span className="setup-checklist-value">{p.value}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <span className="setup-left-footer">Desarrollado por <strong>Imanol Benitez</strong></span>
      </div>

      <div className="setup-right">
        <BgRight />

        <div className="setup-progress-wrap">
          <div className="setup-progress-head">
            <span className="setup-progress-step">Paso {step} de 3</span>
            <span className="setup-progress-name">{NOMBRES_PASO[step - 1]}</span>
          </div>
          <div className="setup-progress-bar">
            {[1, 2, 3].map((n) => (
              <span key={n} className="setup-progress-seg">
                <span
                  className="setup-progress-fill"
                  style={{ width: n < step ? '100%' : n === step ? (n === 3 && phase === 'confirm' ? '66%' : '33%') : '0%' }}
                />
              </span>
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="setup-step-body">
            <div className="setup-step-heading">
              <span className="setup-step-title">¿Cómo se llama tu negocio?</span>
              <span className="setup-step-desc">Así va a aparecer en los tickets y en la pantalla de inicio.</span>
            </div>
            <input
              ref={bizInputRef}
              className="setup-big-input"
              value={biz}
              onChange={(e) => setBiz(e.target.value)}
              maxLength={40}
              placeholder="Ej: Almacén Don José"
            />
          </div>
        )}

        {step === 2 && (
          <div className="setup-step-body">
            <div className="setup-step-heading">
              <span className="setup-step-title">¿Quién va a ser el dueño?</span>
              <span className="setup-step-desc">Esta persona puede ver reportes, cargar productos y sumar empleados más adelante.</span>
            </div>
            <input
              ref={ownerInputRef}
              className="setup-big-input"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              maxLength={40}
              placeholder="Nombre y apellido"
            />
            <div className="setup-preview-wrap">
              <span className="setup-preview-label">Así vas a aparecer al entrar</span>
              <div className="setup-preview-card">
                <span className="setup-preview-avatar">{iniciales(owner)}</span>
                <span className="setup-preview-info">
                  <span className="setup-preview-name" style={{ color: owner.trim() ? 'var(--text)' : 'var(--muted)' }}>
                    {owner.trim() || 'Tu nombre'}
                  </span>
                  <span className="setup-preview-badge">Dueño</span>
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="setup-pin-body">
            <div className="setup-pin-left">
              <div className="setup-step-heading">
                <span className="setup-step-title">{phase === 'confirm' ? 'Repetí tu PIN' : 'Elegí un PIN'}</span>
                <span className="setup-step-desc">
                  {phase === 'confirm'
                    ? 'Escribilo otra vez para asegurarnos de que no hubo un error.'
                    : 'Lo vas a usar para entrar cada día. De 4 a 6 números, fácil de recordar.'}
                </span>
              </div>

              <div className="setup-pin-boxes">
                <div className={`setup-pin-box ${phase === 'new' ? 'active' : ''}`}>
                  <span className="setup-pin-box-info">
                    <span className="setup-pin-box-label">PIN nuevo</span>
                    <PinDots valor={pin1} slots={6} opcionalDesde={4} estado={phase === 'confirm' ? 'muted' : 'normal'} />
                  </span>
                  {phase === 'confirm' && (
                    <button className="setup-pin-cambiar" onClick={back}>Cambiar</button>
                  )}
                </div>

                <div className={`setup-pin-box ${phase === 'confirm' ? 'active' : ''} ${err ? 'error' : ''}`}>
                  <span className="setup-pin-box-label">Repetir PIN</span>
                  <PinDots
                    key={shakeKey}
                    valor={phase === 'confirm' ? pin2 : ''}
                    slots={Math.max(pin1.length, 4)}
                    estado={err ? 'error' : ok ? 'ok' : 'normal'}
                  />
                </div>

                <div className="setup-pin-msg">
                  {err && (
                    <div className="setup-pin-chip error">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                        <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5v.01" />
                      </svg>
                      No coinciden. Repetilo de nuevo.
                    </div>
                  )}
                  {ok && (
                    <div className="setup-pin-chip ok">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                      ¡Coinciden!
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="setup-numpad">
              {teclas.map((k, i) =>
                k === '' ? (
                  <span key={i} className="setup-numpad-blank" />
                ) : (
                  <button key={i} className={`setup-numpad-key ${k === 'del' ? 'del' : ''}`} onClick={() => presionarTecla(k)}>
                    {k === 'del' ? (
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5E5E6A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 5H9l-6 7 6 7h12z" /><path d="M17 9.5l-5 5M12 9.5l5 5" />
                      </svg>
                    ) : (
                      k
                    )}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        <div className="setup-nav">
          {step > 1 && (
            <button className="setup-btn-back" onClick={back}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
              Volver
            </button>
          )}
          <span style={{ flex: 1 }} />
          <button className="setup-btn-next" disabled={!canNext() || guardando} onClick={next}>
            {guardando ? 'Creando...' : step === 3 ? (phase === 'confirm' ? 'Crear mi usuario' : 'Continuar') : 'Siguiente'}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export default SetupInicial;