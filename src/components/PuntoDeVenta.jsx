import { useState, useEffect, useRef } from 'react';
import Modal from './Modal';
import './PuntoDeVenta.css';

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function formatearNumero(n) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 3 });
}

function PuntoDeVenta({ usuario }) {
  const [productos, setProductos] = useState([]);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [metodoPago, setMetodoPago] = useState('efectivo');
  const [paid, setPaid] = useState('');
  const [ventaConfirmada, setVentaConfirmada] = useState(null);
  const [saleNo, setSaleNo] = useState(1);
  const [lastAddedId, setLastAddedId] = useState(null);
  const [aliasTransferencia, setAliasTransferencia] = useState('');

  const [pesoModal, setPesoModal] = useState(null);
  const [pesoInput, setPesoInput] = useState('');

  const searchRef = useRef(null);
  const amountRef = useRef(null);
  const listRef = useRef(null);
  const pesoRef = useRef(null);

  const cargarProductos = async () => {
    const data = await window.api.productos.listar();
    setProductos(data);
  };

  useEffect(() => {
    cargarProductos();
    window.api.config.obtener('alias_transferencia').then((valor) => {
      if (valor) setAliasTransferencia(valor);
    });
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (!modalAbierto && !pesoModal) searchRef.current?.focus();
      } else if (e.key === 'F12') {
        e.preventDefault();
        if (!modalAbierto && !pesoModal) abrirPago();
      } else if (e.key === 'Escape') {
        if (pesoModal) {
          cerrarPesoModal();
        } else if (modalAbierto) {
          ventaConfirmada ? nuevaVenta() : cerrarPago();
        } else {
          setQuery('');
        }
      } else if (e.key === 'Enter' && modalAbierto) {
        e.preventDefault();
        ventaConfirmada ? nuevaVenta() : confirmarVenta();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  const total = cart.reduce((s, it) => s + it.precio * it.qty, 0);

  const resultados = productos.filter((p) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      p.nombre.toLowerCase().includes(q) ||
      (p.codigo_barras && p.codigo_barras.startsWith(q))
    );
  });

  const agregarCantidadAlCarrito = (producto, cantidad) => {
    setCart((prev) => {
      const existente = prev.find((it) => it.id === producto.id);
      if (existente) {
        return prev.map((it) =>
          it.id === producto.id ? { ...it, qty: it.qty + cantidad } : it
        );
      }
      return [...prev, { id: producto.id, nombre: producto.nombre, precio: producto.precio, unidad: producto.unidad, qty: cantidad }];
    });
    setLastAddedId(producto.id);
  };

  const agregarAlCarrito = (producto) => {
    if (producto.unidad === 'kg') {
      abrirPesoModal(producto);
      return;
    }
    agregarCantidadAlCarrito(producto, 1);
    searchRef.current?.focus();
  };

  const abrirPesoModal = (producto) => {
    setPesoModal(producto);
    setPesoInput('');
    setTimeout(() => pesoRef.current?.focus(), 30);
  };

  const cerrarPesoModal = () => {
    setPesoModal(null);
    setPesoInput('');
    searchRef.current?.focus();
  };

  const confirmarPeso = () => {
    const cantidad = parseFloat(pesoInput.replace(',', '.'));
    if (isNaN(cantidad) || cantidad <= 0) return;
    agregarCantidadAlCarrito(pesoModal, cantidad);
    cerrarPesoModal();
  };

  const cambiarCantidad = (id, delta) => {
    setCart((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const vaciarCarrito = () => {
    setCart([]);
    setLastAddedId(null);
    searchRef.current?.focus();
  };

  const onSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const q = query.trim();
    if (!q) return;
    const exacto = productos.find((p) => p.codigo_barras === q);
    const pick = exacto || resultados[0];
    if (pick) {
      if (pick.unidad === 'kg') {
        abrirPesoModal(pick);
        setQuery('');
      } else {
        agregarAlCarrito(pick);
        setQuery('');
      }
    }
  };

  const abrirPago = () => {
    if (cart.length === 0) return;
    setPaid('');
    setMetodoPago('efectivo');
    setVentaConfirmada(null);
    setModalAbierto(true);
    setTimeout(() => amountRef.current?.focus(), 30);
  };

  const cerrarPago = () => {
    setModalAbierto(false);
    setVentaConfirmada(null);
    searchRef.current?.focus();
  };

  const paidNum = paid === '' ? total : parseInt(paid, 10);
  const puedeConfirmar = metodoPago === 'qr' || paidNum >= total;

  const confirmarVenta = async () => {
    if (!puedeConfirmar) return;

    const items = cart.map((it) => ({
      producto_id: it.id,
      cantidad: it.qty,
      precio_unitario: it.precio,
    }));

    const resultado = await window.api.ventas.crear({ items, metodo_pago: metodoPago, usuario_id: usuario?.id });

    if (!resultado.success) {
      alert('Error al registrar la venta: ' + resultado.error);
      return;
    }

    setVentaConfirmada({
      no: resultado.ventaId,
      total: resultado.total,
      metodo: metodoPago,
      vuelto: metodoPago === 'efectivo' ? paidNum - total : 0,
    });
    setSaleNo(resultado.ventaId + 1);
    cargarProductos();
    window.dispatchEvent(new Event('app:refrescar-turno'));
  };

  const nuevaVenta = () => {
    setModalAbierto(false);
    setVentaConfirmada(null);
    setCart([]);
    setQuery('');
    setLastAddedId(null);
    searchRef.current?.focus();
  };

  const presionarTecla = (k) => {
    setPaid((prev) => {
      if (k === '⌫') return prev.slice(0, -1);
      return (prev + k).replace(/^0+/, '').slice(0, 8);
    });
  };

  const diff = paidNum - total;
  const faltante = metodoPago === 'efectivo' && diff < 0;
  const montosRapidos = [2000, 5000, 10000, 20000].filter((v) => v > total);

  const totalPesoModal = pesoModal && pesoInput ? pesoModal.precio * parseFloat(pesoInput.replace(',', '.') || 0) : 0;

  return (
    <div className="pv-root">
      <main className="pv-main">
        <div className="pv-search-bar">
          <div className="pv-search-wrap">
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKeyDown}
              autoFocus
              placeholder="Escaneá el código o escribí el nombre"
              className="pv-search-input"
            />
            <span className="pv-kbd">F2</span>
          </div>
        </div>

        <div className="pv-results">
          {resultados.length === 0 && (
            <div className="pv-empty">No hay productos que coincidan con "{query}".</div>
          )}
          <div className="pv-grid">
            {resultados.map((p) => {
              const enCarrito = cart.find((it) => it.id === p.id);
              return (
                <button
                  key={p.id}
                  className={`pv-card ${enCarrito ? 'in-cart' : ''}`}
                  onClick={() => agregarAlCarrito(p)}
                >
                  <div className="pv-card-top">
                    <span className="pv-card-name">
                      {p.nombre}
                      {p.unidad === 'kg' && <span className="pv-card-kg">KG</span>}
                    </span>
                  </div>
                  <div className="pv-card-bottom">
                    <span className="pv-card-price">
                      {formatearPrecio(p.precio)}
                      {p.unidad === 'kg' && <span className="pv-card-price-suffix">/kg</span>}
                    </span>
                    {enCarrito && (
                      <span className="pv-card-qty">
                        ×{formatearNumero(enCarrito.qty)}{p.unidad === 'kg' ? 'kg' : ''}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <aside className="pv-cart">
        <div className="pv-cart-header">
          <div>
            <div className="pv-cart-title">Venta actual</div>
            <div className="pv-cart-subtitle">
              N° {String(saleNo).padStart(6, '0')} ·{' '}
              {cart.length} ítem{cart.length !== 1 ? 's' : ''}
            </div>
          </div>
          <button className="pv-cart-clear" onClick={vaciarCarrito}>
            Vaciar
          </button>
        </div>

        <div className="pv-cart-list" ref={listRef}>
          {cart.length === 0 && (
            <div className="pv-cart-empty">
              Escaneá un producto o tocalo en la lista para agregarlo.
            </div>
          )}
          {cart.map((it) => {
            const esKg = it.unidad === 'kg';
            return (
              <div
                key={it.id}
                className={`pv-cart-item ${it.id === lastAddedId ? 'highlight' : ''}`}
              >
                <div className="pv-cart-item-top">
                  <span className="pv-cart-item-name">{it.nombre}</span>
                  <button
                    className="pv-cart-item-remove"
                    onClick={() => cambiarCantidad(it.id, -it.qty)}
                    aria-label="Quitar"
                  >
                    ×
                  </button>
                </div>
                <div className="pv-cart-item-bottom">
                  {esKg ? (
                    <span className="pv-cart-item-peso">{formatearNumero(it.qty)} kg</span>
                  ) : (
                    <div className="pv-qty-control">
                      <button onClick={() => cambiarCantidad(it.id, -1)}>−</button>
                      <span>{it.qty}</span>
                      <button onClick={() => cambiarCantidad(it.id, 1)}>+</button>
                    </div>
                  )}
                  <span className="pv-cart-item-unit">
                    × {formatearPrecio(it.precio)}{esKg ? '/kg' : ''}
                  </span>
                  <span className="pv-cart-item-sub">{formatearPrecio(it.precio * it.qty)}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pv-cart-footer">
          <div className="pv-total-row">
            <span>Total</span>
            <span className="pv-total-value">{formatearPrecio(total)}</span>
          </div>
          <button
            className="pv-pay-btn"
            disabled={cart.length === 0}
            onClick={abrirPago}
          >
            Cobrar <span className="pv-kbd pv-kbd-light">F12</span>
          </button>
        </div>
      </aside>

      {/* Modal para ingresar cantidad de productos vendidos por peso */}
      <Modal abierto={!!pesoModal} titulo="" onCerrar={cerrarPesoModal} ancho={420}>
        {pesoModal && (
          <div className="pv-peso-modal">
            <span className="pv-peso-eyebrow">Ingresar peso</span>
            <span className="pv-peso-nombre">{pesoModal.nombre}</span>
            <span className="pv-peso-precio">{formatearPrecio(pesoModal.precio)}/kg</span>

            <div className="pv-peso-input-wrap">
              <input
                ref={pesoRef}
                value={pesoInput}
                onChange={(e) => setPesoInput(e.target.value.replace(/[^0-9,.]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && confirmarPeso()}
                placeholder="0,000"
                inputMode="decimal"
                className="pv-peso-input"
              />
              <span className="pv-peso-unidad">kg</span>
            </div>

            <div className="pv-peso-quick">
              {[0.25, 0.5, 1, 2].map((v) => (
                <button key={v} onClick={() => setPesoInput(String(v).replace('.', ','))}>
                  {String(v).replace('.', ',')} kg
                </button>
              ))}
            </div>

            <div className="pv-peso-total">
              <span>Subtotal</span>
              <span className="pv-peso-total-value">{formatearPrecio(totalPesoModal)}</span>
            </div>

            <div className="pv-peso-actions">
              <button className="pv-btn-cancel" onClick={cerrarPesoModal}>
                Cancelar
              </button>
              <button
                className="pv-btn-confirm"
                disabled={!pesoInput || parseFloat(pesoInput.replace(',', '.')) <= 0}
                onClick={confirmarPeso}
              >
                Agregar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {modalAbierto && (
        <div className="pv-modal-overlay" onClick={cerrarPago}>
          <div className="pv-modal" onClick={(e) => e.stopPropagation()}>
            {!ventaConfirmada ? (
              <>
                <div className="pv-modal-header">
                  <span>Cobrar venta</span>
                  <div className="pv-modal-total">
                    <span>Total</span>
                    <span className="pv-modal-total-value">{formatearPrecio(total)}</span>
                  </div>
                </div>

                <div className="pv-modal-body">
                  <div className="pv-method-toggle">
                    <button
                      className={metodoPago === 'efectivo' ? 'active' : ''}
                      onClick={() => setMetodoPago('efectivo')}
                    >
                      Efectivo
                    </button>
                    <button
                      className={metodoPago === 'qr' ? 'active' : ''}
                      onClick={() => setMetodoPago('qr')}
                    >
                      Transferencia / QR
                    </button>
                  </div>

                  {metodoPago === 'efectivo' ? (
                    <div className="pv-cash-grid">
                      <div className="pv-cash-left">
                        <label className="pv-paid-label">
                          <span>Paga con</span>
                          <input
                            ref={amountRef}
                            value={paid === '' ? '' : formatearPrecio(parseInt(paid, 10))}
                            onChange={(e) =>
                              setPaid(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 8))
                            }
                            inputMode="numeric"
                            placeholder={formatearPrecio(total)}
                            className="pv-paid-input"
                          />
                        </label>
                        <div className="pv-quick-amounts">
                          <button onClick={() => setPaid('')}>Exacto</button>
                          {montosRapidos.map((v) => (
                            <button key={v} onClick={() => setPaid(String(v))}>
                              {formatearPrecio(v)}
                            </button>
                          ))}
                        </div>
                        <div className={`pv-change-box ${faltante ? 'short' : ''}`}>
                          <span>{faltante ? 'Faltan' : 'Vuelto'}</span>
                          <span className="pv-change-value">
                            {formatearPrecio(Math.abs(diff))}
                          </span>
                        </div>
                      </div>
                      <div className="pv-numpad">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => (
                          <button key={k} onClick={() => presionarTecla(k)}>
                            {k}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="pv-qr-box">
                      <div className="pv-qr-placeholder">QR de cobro</div>
                      <div className="pv-qr-info">
                        <span>El cliente escanea el QR o transfiere al alias</span>
                        <span className="pv-qr-alias">{aliasTransferencia || 'Sin configurar'}</span>
                        <span>Confirmá cuando veas el pago acreditado de</span>
                        <span className="pv-qr-total">{formatearPrecio(total)}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pv-modal-actions">
                  <button className="pv-btn-cancel" onClick={cerrarPago}>
                    Cancelar <span className="pv-kbd">Esc</span>
                  </button>
                  <button
                    className="pv-btn-confirm"
                    disabled={!puedeConfirmar}
                    onClick={confirmarVenta}
                  >
                    Confirmar venta <span className="pv-kbd pv-kbd-light">Enter</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="pv-done">
                <div className="pv-done-icon">✓</div>
                <span className="pv-done-title">Venta registrada</span>
                <span className="pv-done-subtitle">
                  N° {String(ventaConfirmada.no).padStart(6, '0')} ·{' '}
                  {ventaConfirmada.metodo === 'qr' ? 'Transferencia / QR' : 'Efectivo'} ·{' '}
                  {formatearPrecio(ventaConfirmada.total)}
                </span>
                {ventaConfirmada.vuelto > 0 && (
                  <div className="pv-done-change">
                    <span>Vuelto a entregar</span>
                    <span className="pv-done-change-value">
                      {formatearPrecio(ventaConfirmada.vuelto)}
                    </span>
                  </div>
                )}
                <button className="pv-done-btn" onClick={nuevaVenta}>
                  Nueva venta <span className="pv-kbd pv-kbd-light">Enter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PuntoDeVenta;