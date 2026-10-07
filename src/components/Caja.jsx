import { Fragment, useState, useEffect, useCallback, useRef } from 'react';
import { parseMonto, formatearMonto } from '../utils/dinero';
import './Caja.css';

const pad = (n) => String(n).padStart(2, '0');

function hora(iso) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fechaCorta(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function fechaHora(iso) {
  return `${fechaCorta(iso)} ${hora(iso)}`;
}

function estadoDe(diferencia) {
  if (diferencia === 0) return 'ok';
  return diferencia > 0 ? 'sobra' : 'falta';
}

function textoDiferencia(diferencia) {
  if (diferencia === 0) return 'Correcta';
  return (diferencia > 0 ? '+ ' : '− ') + formatearMonto(Math.abs(diferencia));
}

const MOTIVOS = {
  entrada: ['Cambio', 'Aporte del dueño', 'Devolución de proveedor'],
  salida: ['Pago a proveedor', 'Retiro del dueño', 'Gasto del negocio'],
};

// ---------------- Modal: entrada / salida de efectivo ----------------

function ModalMovimiento({ tipo, usuario, onCancelar, onGuardado }) {
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const montoRef = useRef(null);

  useEffect(() => {
    montoRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCancelar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancelar]);

  const guardar = async () => {
    const importe = parseMonto(monto);
    if (Number.isNaN(importe) || importe <= 0) {
      setError('Ingresá un monto mayor a 0.');
      return;
    }
    if (!motivo.trim()) {
      setError('Escribí el motivo del movimiento.');
      return;
    }
    setGuardando(true);
    const res = await window.api.caja.movimiento({
      tipo,
      monto: importe,
      motivo: motivo.trim(),
      usuarioId: usuario.id,
    });
    setGuardando(false);
    if (res && res.success === false) {
      setError(res.error || 'No se pudo registrar el movimiento.');
      return;
    }
    onGuardado();
  };

  const onEnter = (e) => {
    if (e.key === 'Enter' && !guardando) guardar();
  };

  const esEntrada = tipo === 'entrada';

  return (
    <div className="cj-overlay" onMouseDown={onCancelar}>
      <div className="cj-modal" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="cj-modal-title">{esEntrada ? 'Registrar entrada de efectivo' : 'Registrar salida de efectivo'}</h2>
        <p className="cj-modal-sub">
          {esEntrada
            ? 'Plata que ponés en la caja (por ejemplo, para tener cambio).'
            : 'Plata que sacás de la caja (por ejemplo, pagarle a un proveedor).'}
        </p>

        <label className="cj-label">Monto</label>
        <input
          ref={montoRef}
          className="cj-input big"
          inputMode="decimal"
          placeholder="$ 0"
          value={monto}
          onChange={(e) => { setMonto(e.target.value); setError(''); }}
          onKeyDown={onEnter}
        />

        <label className="cj-label">Motivo</label>
        <input
          className="cj-input"
          placeholder="Ej: pago proveedor pan"
          value={motivo}
          onChange={(e) => { setMotivo(e.target.value); setError(''); }}
          onKeyDown={onEnter}
        />
        <div className="cj-chips">
          {MOTIVOS[tipo].map((m) => (
            <button key={m} type="button" className="cj-chip" onClick={() => { setMotivo(m); setError(''); }}>
              {m}
            </button>
          ))}
        </div>

        {error && <div className="cj-error">{error}</div>}

        <div className="cj-modal-actions">
          <button type="button" className="cj-btn ghost" onClick={onCancelar}>Cancelar</button>
          <button type="button" className="cj-btn primary" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Registrar'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Modal: cierre de caja ----------------

function ModalCierre({ usuario, onCancelar, onCerrada }) {
  const [texto, setTexto] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCancelar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancelar]);

  const contado = parseMonto(texto);
  const contadoValido = !Number.isNaN(contado) && contado >= 0;

  const cerrar = async () => {
    if (!contadoValido) {
      setError('Ingresá cuánto efectivo hay en la caja.');
      return;
    }
    setGuardando(true);
    const res = await window.api.caja.cerrar({
      efectivoContado: contado,
      usuarioId: usuario.id,
      notas,
    });
    setGuardando(false);
    if (res && res.success === false) {
      setError(res.error || 'No se pudo cerrar la caja.');
      return;
    }
    onCerrada(res);
  };

  return (
    <div className="cj-overlay" onMouseDown={onCancelar}>
      <div className="cj-modal" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="cj-modal-title">Cerrar caja</h2>
        <p className="cj-modal-sub">
          Contá todos los billetes y monedas que hay en la caja e ingresá el total. Después se compara con lo que debería haber.
        </p>

        <label className="cj-label">Efectivo contado</label>
        <input
          ref={inputRef}
          className="cj-input big"
          inputMode="decimal"
          placeholder="$ 0"
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !guardando) cerrar(); }}
        />
        {contadoValido && texto.trim() !== '' && (
          <div className="cj-preview">Vas a cerrar la caja con {formatearMonto(contado)} contados.</div>
        )}

        <label className="cj-label">Notas (opcional)</label>
        <input
          className="cj-input"
          placeholder="Ej: faltó cambio, billete roto…"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />

        {error && <div className="cj-error">{error}</div>}

        <div className="cj-modal-actions">
          <button type="button" className="cj-btn ghost" onClick={onCancelar}>Cancelar</button>
          <button type="button" className="cj-btn primary" onClick={cerrar} disabled={guardando}>
            {guardando ? 'Cerrando…' : 'Cerrar caja'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Pantalla principal ----------------

function FilaDesglose({ label, valor, signo }) {
  return (
    <div className="cj-fila">
      <span>{label}</span>
      <span className={`cj-fila-valor ${signo === '-' ? 'neg' : ''}`}>
        {signo === '-' ? '− ' : signo === '+' ? '+ ' : ''}
        {formatearMonto(valor)}
      </span>
    </div>
  );
}

function TablaMovimientos({ movimientos }) {
  if (movimientos.length === 0) {
    return <div className="cj-vacio">No hubo entradas ni salidas de efectivo en este turno.</div>;
  }
  return (
    <table className="cj-tabla">
      <thead>
        <tr>
          <th>Hora</th>
          <th>Tipo</th>
          <th>Motivo</th>
          <th>Usuario</th>
          <th className="der">Monto</th>
        </tr>
      </thead>
      <tbody>
        {movimientos.map((m) => (
          <tr key={m.id}>
            <td>{hora(m.fecha)}</td>
            <td>
              <span className={`cj-badge ${m.tipo}`}>{m.tipo === 'entrada' ? 'Entrada' : 'Salida'}</span>
            </td>
            <td>{m.motivo}</td>
            <td>{m.usuario_nombre || '—'}</td>
            <td className={`der cj-monto ${m.tipo}`}>
              {m.tipo === 'entrada' ? '+ ' : '− '}
              {formatearMonto(m.monto)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Caja({ usuario, esDueño, onCajaCambiada }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState('turno');
  const [modal, setModal] = useState(null); // 'entrada' | 'salida' | 'cierre' | null
  const [cierres, setCierres] = useState([]);
  const [expandido, setExpandido] = useState(null);
  const [movsExpandido, setMovsExpandido] = useState([]);
  const [cierreRecienHecho, setCierreRecienHecho] = useState(null);

  const cargar = useCallback(async () => {
    const res = await window.api.caja.resumen({ ocultarTotales: !esDueño });
    if (res && res.caja) setDatos(res);
    else setDatos(null);
    setCargando(false);
  }, [esDueño]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Si no hay caja abierta (y no estamos mostrando un cierre), que App muestre la apertura
  useEffect(() => {
    if (!cargando && !datos && !cierreRecienHecho) onCajaCambiada();
  }, [cargando, datos, cierreRecienHecho, onCajaCambiada]);

  useEffect(() => {
    if (tab === 'cierres' && esDueño) {
      window.api.caja.cierres({ limite: 60 }).then(setCierres);
    }
  }, [tab, esDueño]);

  const toggleCierre = async (id) => {
    if (expandido === id) {
      setExpandido(null);
      return;
    }
    const movs = await window.api.caja.movimientos(id);
    setMovsExpandido(movs);
    setExpandido(id);
  };

  const alCerrar = async () => {
    setModal(null);
    const lista = await window.api.caja.cierres({ limite: 1 });
    setCierreRecienHecho(lista[0] || null);
  };

  if (cargando) return null;

  // ----- Resultado del cierre recién hecho -----
  if (cierreRecienHecho) {
    const c = cierreRecienHecho;
    const estado = estadoDe(c.diferencia);
    return (
      <div className="cj-root">
        <div className="cj-resultado-wrap">
          <div className={`cj-resultado ${estado}`}>
            <span className="cj-resultado-label">Caja cerrada</span>
            <span className="cj-resultado-titulo">
              {estado === 'ok' && 'La caja cerró correcta'}
              {estado === 'sobra' && `Sobraron ${formatearMonto(c.diferencia)}`}
              {estado === 'falta' && `Faltaron ${formatearMonto(Math.abs(c.diferencia))}`}
            </span>
          </div>

          <div className="cj-card">
            <FilaDesglose label="Apertura" valor={c.monto_inicial} signo="+" />
            <FilaDesglose label="Ventas en efectivo" valor={c.ventas_efectivo} signo="+" />
            <FilaDesglose label="Abonos de clientes (efectivo)" valor={c.abonos_efectivo || 0} signo="+" />
            <FilaDesglose label="Entradas" valor={c.total_entradas} signo="+" />
            <FilaDesglose label="Salidas" valor={c.total_salidas} signo="-" />
            <div className="cj-fila total">
              <span>Efectivo esperado</span>
              <span className="cj-fila-valor">{formatearMonto(c.efectivo_esperado)}</span>
            </div>
            <div className="cj-fila total">
              <span>Efectivo contado</span>
              <span className="cj-fila-valor">{formatearMonto(c.efectivo_contado)}</span>
            </div>
            <div className={`cj-fila total dif ${estado}`}>
              <span>Diferencia</span>
              <span className="cj-fila-valor">{textoDiferencia(c.diferencia)}</span>
            </div>
            <p className="cj-nota">
              Fuera de la caja: {formatearMonto(c.ventas_transferencia)} por transferencia y{' '}
              {formatearMonto(c.ventas_fiado || 0)} a fiado.
            </p>
          </div>

          <button type="button" className="cj-btn primary grande" onClick={onCajaCambiada}>
            Continuar
          </button>
        </div>
      </div>
    );
  }

  if (!datos) return null;

  const { caja, movimientos, totales } = datos;
  const totalVendido = totales
    ? totales.ventasEfectivo + totales.ventasTransferencia + totales.ventasFiado
    : 0;

  return (
    <div className="cj-root">
      <div className="cj-header">
        <div>
          <h1 className="cj-title">Caja</h1>
          <p className="cj-sub">
            Abierta por {caja.usuario_apertura_nombre || '—'} · {fechaHora(caja.fecha_apertura)}
          </p>
        </div>
        <div className="cj-actions">
          <button type="button" className="cj-btn ghost" onClick={() => setModal('entrada')}>+ Registrar entrada</button>
          <button type="button" className="cj-btn ghost" onClick={() => setModal('salida')}>− Registrar salida</button>
          <button type="button" className="cj-btn primary" onClick={() => setModal('cierre')}>Cerrar caja</button>
        </div>
      </div>

      {esDueño && (
        <div className="cj-tabs">
          <button type="button" className={`cj-tab ${tab === 'turno' ? 'active' : ''}`} onClick={() => setTab('turno')}>
            Turno actual
          </button>
          <button type="button" className={`cj-tab ${tab === 'cierres' ? 'active' : ''}`} onClick={() => setTab('cierres')}>
            Cierres anteriores
          </button>
        </div>
      )}

      {tab === 'turno' && (
        <div className="cj-body">
          {totales ? (
            <div className="cj-grid">
              <div className="cj-card cj-esperado">
                <span className="cj-card-label">Efectivo esperado en caja</span>
                <span className="cj-esperado-valor">{formatearMonto(totales.esperado)}</span>
                <div className="cj-desglose">
                  <FilaDesglose label="Apertura" valor={caja.monto_inicial} signo="+" />
                  <FilaDesglose label="Ventas en efectivo" valor={totales.ventasEfectivo} signo="+" />
                  <FilaDesglose label="Abonos de clientes (efectivo)" valor={totales.abonosEfectivo} signo="+" />
                  <FilaDesglose label="Entradas" valor={totales.entradas} signo="+" />
                  <FilaDesglose label="Salidas" valor={totales.salidas} signo="-" />
                </div>
              </div>

              <div className="cj-card">
                <span className="cj-card-label">Ventas del turno ({totales.cantidadVentas})</span>
                <div className="cj-desglose">
                  <FilaDesglose label="En efectivo" valor={totales.ventasEfectivo} />
                  <FilaDesglose label="Por transferencia" valor={totales.ventasTransferencia} />
                  <FilaDesglose label="A fiado (cuenta corriente)" valor={totales.ventasFiado} />
                  <div className="cj-fila total">
                    <span>Total vendido</span>
                    <span className="cj-fila-valor">{formatearMonto(totalVendido)}</span>
                  </div>
                  {totales.abonosTransferencia > 0 && (
                    <FilaDesglose label="Abonos de clientes por transferencia" valor={totales.abonosTransferencia} />
                  )}
                </div>
                <p className="cj-nota">
                  Las transferencias y el fiado no suman al efectivo de la caja. Los abonos en efectivo sí.
                </p>
              </div>
            </div>
          ) : (
            <div className="cj-card cj-ciego">
              <span className="cj-card-label">Apertura</span>
              <span className="cj-esperado-valor">{formatearMonto(caja.monto_inicial)}</span>
              <p className="cj-nota">
                Al cerrar la caja, contá el efectivo que hay. El total esperado se muestra después de cerrar.
              </p>
            </div>
          )}

          <div className="cj-card">
            <span className="cj-card-label">Entradas y salidas de efectivo</span>
            <TablaMovimientos movimientos={movimientos} />
          </div>
        </div>
      )}

      {tab === 'cierres' && esDueño && (
        <div className="cj-body">
          <div className="cj-card">
            {cierres.length === 0 ? (
              <div className="cj-vacio">Todavía no hay cierres de caja.</div>
            ) : (
              <table className="cj-tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Abrió / Cerró</th>
                    <th className="der">Apertura</th>
                    <th className="der">Ventas efvo.</th>
                    <th className="der">Transf.</th>
                    <th className="der">Esperado</th>
                    <th className="der">Contado</th>
                    <th className="der">Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {cierres.map((c) => (
                    <Fragment key={c.id}>
                      <tr className="cj-fila-click" onClick={() => toggleCierre(c.id)}>
                        <td>
                          {fechaCorta(c.fecha_apertura)}
                          <span className="cj-hora"> {hora(c.fecha_apertura)}–{hora(c.fecha_cierre)}</span>
                        </td>
                        <td>{c.usuario_apertura_nombre || '—'} / {c.usuario_cierre_nombre || '—'}</td>
                        <td className="der">{formatearMonto(c.monto_inicial)}</td>
                        <td className="der">{formatearMonto(c.ventas_efectivo)}</td>
                        <td className="der">{formatearMonto(c.ventas_transferencia)}</td>
                        <td className="der">{formatearMonto(c.efectivo_esperado)}</td>
                        <td className="der">{formatearMonto(c.efectivo_contado)}</td>
                        <td className="der">
                          <span className={`cj-dif ${estadoDe(c.diferencia)}`}>{textoDiferencia(c.diferencia)}</span>
                        </td>
                      </tr>
                      {expandido === c.id && (
                        <tr className="cj-detalle">
                          <td colSpan={8}>
                            {c.notas && <p className="cj-notas-cierre"><strong>Notas:</strong> {c.notas}</p>}
                            <p className="cj-notas-cierre">
                              <strong>Fiado del turno:</strong> {formatearMonto(c.ventas_fiado || 0)} ·{' '}
                              <strong>Abonos en efectivo:</strong> {formatearMonto(c.abonos_efectivo || 0)}
                            </p>
                            <TablaMovimientos movimientos={movsExpandido} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {(modal === 'entrada' || modal === 'salida') && (
        <ModalMovimiento
          tipo={modal}
          usuario={usuario}
          onCancelar={() => setModal(null)}
          onGuardado={() => { setModal(null); cargar(); }}
        />
      )}

      {modal === 'cierre' && (
        <ModalCierre usuario={usuario} onCancelar={() => setModal(null)} onCerrada={alCerrar} />
      )}
    </div>
  );
}

export default Caja;