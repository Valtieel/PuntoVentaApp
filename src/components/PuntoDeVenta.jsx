import { useState, useEffect, useRef } from 'react';
import Modal from './Modal';
import './PuntoDeVenta.css';

function formatearPrecio(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function formatearNumero(n) {
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: 3 });
}

function etiquetaMetodo(m) {
  if (m === 'qr') return 'Transferencia / QR';
  if (m === 'fiado') return 'Fiado';
  return 'Efectivo';
}

const SIN_DESCUENTOS = { porId: {}, total: 0 };

// Le pide al backend el descuento de cada línea del carrito (devuelve un mapa por producto)
async function calcularDescuentos(lineas) {
  if (lineas.length === 0) return SIN_DESCUENTOS;
  const r = await window.api.promociones.calcular({
    items: lineas.map((it) => ({
      producto_id: it.id,
      cantidad: it.qty,
      precio_unitario: it.precio,
    })),
  });
  if (!r || r.success === false) return SIN_DESCUENTOS;
  const porId = {};
  lineas.forEach((it, i) => {
    porId[it.id] = r.items[i];
  });
  return { porId, total: r.descuentoTotal };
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

  // Promociones
  const [vigentes, setVigentes] = useState([]);
  const [descuentos, setDescuentos] = useState(SIN_DESCUENTOS);

  // Fiado
  const [clientes, setClientes] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [clienteSel, setClienteSel] = useState(null);
  const [nuevoCliente, setNuevoCliente] = useState(null); // null | { nombre, telefono }
  const [errorCliente, setErrorCliente] = useState('');

  const searchRef = useRef(null);
  const amountRef = useRef(null);
  const listRef = useRef(null);
  const pesoRef = useRef(null);
  const clienteRef = useRef(null);
  const calcSeq = useRef(0);

  const cargarProductos = async () => {
    const data = await window.api.productos.listar();
    setProductos(data);
  };

  const cargarClientes = async () => {
    const data = await window.api.clientes.listar({});
    setClientes(data);
    return data;
  };

  useEffect(() => {
    cargarProductos();
    window.api.config.obtener('alias_transferencia').then((valor) => {
      if (valor) setAliasTransferencia(valor);
    });
    window.api.promociones.vigentes().then((lista) => {
      if (Array.isArray(lista)) setVigentes(lista);
    });
  }, []);

  // Cada vez que cambia el carrito, se recalculan las ofertas (el backend decide)
  useEffect(() => {
    const seq = ++calcSeq.current;
    calcularDescuentos(cart).then((d) => {
      if (seq === calcSeq.current) setDescuentos(d);
    });
  }, [cart]);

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
        // Los campos de búsqueda y alta de cliente manejan su propio Enter
        if (e.target && e.target.dataset && e.target.dataset.noEnter) return;
        e.preventDefault();
        ventaConfirmada ? nuevaVenta() : confirmarVenta();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // ----- Totales (con las ofertas ya aplicadas) -----

  const subtotal = cart.reduce((s, it) => s + it.precio * it.qty, 0);
  const descuentoTotal = Math.min(descuentos.total, subtotal);
  const total = subtotal - descuentoTotal;

  // Etiqueta de oferta por producto, para las tarjetas
  const ofertaPorProducto = {};
  vigentes.forEach((p) => {
    if (!ofertaPorProducto[p.producto_id]) ofertaPorProducto[p.producto_id] = p.descripcion;
  });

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

  const abrirPago = async () => {
    if (cart.length === 0) return;
    // Recalculamos justo antes de cobrar, por si el carrito cambió hace un instante
    const d = await calcularDescuentos(cart);
    setDescuentos(d);

    setPaid('');
    setMetodoPago('efectivo');
    setVentaConfirmada(null);
    setClienteSel(null);
    setBusquedaCliente('');
    setNuevoCliente(null);
    setErrorCliente('');
    setModalAbierto(true);
    setTimeout(() => amountRef.current?.focus(), 30);
  };

  const cerrarPago = () => {
    setModalAbierto(false);
    setVentaConfirmada(null);
    searchRef.current?.focus();
  };

  const elegirMetodo = (m) => {
    setMetodoPago(m);
    setErrorCliente('');
    if (m === 'fiado') {
      cargarClientes();
      setTimeout(() => clienteRef.current?.focus(), 60);
    } else if (m === 'efectivo') {
      setTimeout(() => amountRef.current?.focus(), 30);
    }
  };

  // ----- Fiado: elegir o crear cliente -----

  const clientesFiltrados = clientes.filter((c) => {
    if (!busquedaCliente.trim()) return true;
    const q = busquedaCliente.trim().toLowerCase();
    return c.nombre.toLowerCase().includes(q) || (c.telefono && c.telefono.toLowerCase().includes(q));
  });

  const elegirCliente = (c) => {
    setClienteSel(c);
    setErrorCliente('');
  };

  const onBuscarClienteKeyDown = (e) => {
    if (e.key === 'Enter' && clientesFiltrados.length === 1) {
      e.preventDefault();
      elegirCliente(clientesFiltrados[0]);
    }
  };

  const crearClienteRapido = async () => {
    const nombre = (nuevoCliente?.nombre || '').trim();
    if (!nombre) {
      setErrorCliente('Escribí el nombre del cliente.');
      return;
    }
    const res = await window.api.clientes.crear({ nombre, telefono: nuevoCliente.telefono });
    if (res && res.success === false) {
      setErrorCliente(res.error || 'No se pudo crear el cliente.');
      return;
    }
    const lista = await cargarClientes();
    const creado = lista.find((c) => c.id === res.id);
    setClienteSel(creado || null);
    setNuevoCliente(null);
    setBusquedaCliente('');
    setErrorCliente('');
  };

  // ----- Cálculos del cobro -----

  const paidNum = paid === '' ? total : parseInt(paid, 10);

  const saldoDespues = clienteSel ? clienteSel.saldo + total : 0;
  const limiteCliente =
    clienteSel && clienteSel.limite_credito !== null && clienteSel.limite_credito !== undefined
      ? clienteSel.limite_credito
      : null;
  const excedeLimite = limiteCliente !== null && saldoDespues > limiteCliente + 0.005;

  const puedeConfirmar =
    metodoPago === 'qr' ||
    (metodoPago === 'efectivo' && paidNum >= total) ||
    (metodoPago === 'fiado' && !!clienteSel && !excedeLimite);

  const confirmarVenta = async () => {
    if (!puedeConfirmar) return;

    const items = cart.map((it) => ({
      producto_id: it.id,
      cantidad: it.qty,
      precio_unitario: it.precio,
    }));

    const resultado = await window.api.ventas.crear({
      items,
      metodo_pago: metodoPago,
      usuario_id: usuario?.id,
      cliente_id: metodoPago === 'fiado' && clienteSel ? clienteSel.id : undefined,
    });

    if (!resultado.success) {
      alert('Error al registrar la venta: ' + resultado.error);
      return;
    }

    setVentaConfirmada({
      no: resultado.ventaId,
      total: resultado.total,
      descuento: resultado.descuentoTotal || 0,
      metodo: metodoPago,
      vuelto: metodoPago === 'efectivo' ? paidNum - total : 0,
      clienteNombre: metodoPago === 'fiado' && clienteSel ? clienteSel.nombre : null,
      saldoNuevo: metodoPago === 'fiado' ? saldoDespues : null,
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

  // Cierra el cobro solo si el mouse se APRETÓ sobre el fondo oscuro
  const cerrarSiEsFondo = (e) => {
    if (e.target !== e.currentTarget) return;
    ventaConfirmada ? nuevaVenta() : cerrarPago();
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
              const oferta = ofertaPorProducto[p.id];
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
                  {oferta && <span className="pv-card-oferta">OFERTA · {oferta}</span>}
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
            const d = descuentos.porId[it.id];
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
                {d && d.descuento > 0 && (
                  <div className="pv-cart-item-oferta">
                    <span>{d.promocion_nombre}</span>
                    <span>− {formatearPrecio(d.descuento)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="pv-cart-footer">
          {descuentoTotal > 0 && (
            <>
              <div className="pv-total-sub">
                <span>Subtotal</span>
                <span>{formatearPrecio(subtotal)}</span>
              </div>
              <div className="pv-total-desc">
                <span>Ofertas</span>
                <span>− {formatearPrecio(descuentoTotal)}</span>
              </div>
            </>
          )}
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
        <div className="pv-modal-overlay" onMouseDown={cerrarSiEsFondo}>
          <div className="pv-modal">
            {!ventaConfirmada ? (
              <>
                <div className="pv-modal-header">
                  <span>Cobrar venta</span>
                  <div className="pv-modal-total">
                    <span>Total</span>
                    <span className="pv-modal-total-value">{formatearPrecio(total)}</span>
                    {descuentoTotal > 0 && (
                      <span className="pv-modal-ahorro">Incluye ofertas: − {formatearPrecio(descuentoTotal)}</span>
                    )}
                  </div>
                </div>

                <div className="pv-modal-body">
                  <div className="pv-method-toggle">
                    <button
                      className={metodoPago === 'efectivo' ? 'active' : ''}
                      onClick={() => elegirMetodo('efectivo')}
                    >
                      Efectivo
                    </button>
                    <button
                      className={metodoPago === 'qr' ? 'active' : ''}
                      onClick={() => elegirMetodo('qr')}
                    >
                      Transferencia
                    </button>
                    <button
                      className={metodoPago === 'fiado' ? 'active' : ''}
                      onClick={() => elegirMetodo('fiado')}
                    >
                      Fiado
                    </button>
                  </div>

                  {metodoPago === 'efectivo' && (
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
                  )}

                  {metodoPago === 'qr' && (
                    <div className="pv-transfer-box">
                      <span className="pv-transfer-label">Transferí al alias</span>
                      <span className="pv-transfer-alias">{aliasTransferencia || 'Sin configurar'}</span>
                      <span className="pv-transfer-hint">Confirmá cuando veas el pago acreditado</span>
                      <span className="pv-transfer-total">{formatearPrecio(total)}</span>
                    </div>
                  )}

                  {metodoPago === 'fiado' && (
                    <div className="pv-fiado">
                      {!clienteSel ? (
                        nuevoCliente ? (
                          <div className="pv-fiado-nuevo">
                            <span className="pv-fiado-titulo">Nuevo cliente</span>
                            <input
                              autoFocus
                              data-no-enter="1"
                              className="pv-fiado-input"
                              placeholder="Nombre"
                              value={nuevoCliente.nombre}
                              onChange={(e) => { setNuevoCliente({ ...nuevoCliente, nombre: e.target.value }); setErrorCliente(''); }}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crearClienteRapido(); } }}
                            />
                            <input
                              data-no-enter="1"
                              className="pv-fiado-input"
                              placeholder="Teléfono (opcional)"
                              value={nuevoCliente.telefono}
                              onChange={(e) => setNuevoCliente({ ...nuevoCliente, telefono: e.target.value })}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crearClienteRapido(); } }}
                            />
                            <div className="pv-fiado-nuevo-actions">
                              <button className="pv-fiado-btn-sec" onClick={() => { setNuevoCliente(null); setErrorCliente(''); }}>
                                Cancelar
                              </button>
                              <button className="pv-fiado-btn-prim" onClick={crearClienteRapido}>
                                Crear y elegir
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="pv-fiado-top">
                              <input
                                ref={clienteRef}
                                data-no-enter="1"
                                className="pv-fiado-input"
                                placeholder="Buscar cliente por nombre o teléfono"
                                value={busquedaCliente}
                                onChange={(e) => setBusquedaCliente(e.target.value)}
                                onKeyDown={onBuscarClienteKeyDown}
                              />
                              <button
                                className="pv-fiado-btn-sec"
                                onClick={() => { setNuevoCliente({ nombre: busquedaCliente, telefono: '' }); setErrorCliente(''); }}
                              >
                                + Nuevo
                              </button>
                            </div>
                            <div className="pv-fiado-lista">
                              {clientesFiltrados.length === 0 && (
                                <div className="pv-fiado-vacio">
                                  {clientes.length === 0
                                    ? 'Todavía no hay clientes. Creá uno con "+ Nuevo".'
                                    : 'No hay clientes que coincidan. Podés crearlo con "+ Nuevo".'}
                                </div>
                              )}
                              {clientesFiltrados.map((c) => (
                                <button key={c.id} className="pv-fiado-item" onClick={() => elegirCliente(c)}>
                                  <span className="pv-fiado-item-nombre">{c.nombre}</span>
                                  <span className={`pv-fiado-item-saldo ${c.saldo > 0 ? 'debe' : ''}`}>
                                    {c.saldo > 0 ? `Debe ${formatearPrecio(c.saldo)}` : 'Al día'}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </>
                        )
                      ) : (
                        <div className="pv-fiado-sel">
                          <div className="pv-fiado-sel-head">
                            <div className="pv-fiado-sel-id">
                              <span className="pv-fiado-sel-nombre">{clienteSel.nombre}</span>
                              <span className="pv-fiado-sel-tel">{clienteSel.telefono || 'Sin teléfono'}</span>
                            </div>
                            <button className="pv-fiado-btn-sec" onClick={() => setClienteSel(null)}>
                              Cambiar
                            </button>
                          </div>
                          <div className="pv-fiado-filas">
                            <div>
                              <span>Debe actualmente</span>
                              <span>{formatearPrecio(clienteSel.saldo)}</span>
                            </div>
                            <div>
                              <span>Esta venta</span>
                              <span>+ {formatearPrecio(total)}</span>
                            </div>
                            <div className={`total ${excedeLimite ? 'excede' : ''}`}>
                              <span>Quedaría debiendo</span>
                              <span>{formatearPrecio(saldoDespues)}</span>
                            </div>
                            <div>
                              <span>Límite de crédito</span>
                              <span>{limiteCliente !== null ? formatearPrecio(limiteCliente) : 'Sin límite'}</span>
                            </div>
                          </div>
                          {excedeLimite && (
                            <div className="pv-fiado-aviso">
                              Esta venta supera el límite de crédito del cliente. Aumentá el límite desde Clientes o cobrá una parte aparte.
                            </div>
                          )}
                        </div>
                      )}

                      {errorCliente && <div className="pv-fiado-error">{errorCliente}</div>}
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
                  {etiquetaMetodo(ventaConfirmada.metodo)} ·{' '}
                  {formatearPrecio(ventaConfirmada.total)}
                </span>
                {ventaConfirmada.descuento > 0 && (
                  <span className="pv-done-ahorro">
                    Ahorro por ofertas: {formatearPrecio(ventaConfirmada.descuento)}
                  </span>
                )}
                {ventaConfirmada.vuelto > 0 && (
                  <div className="pv-done-change">
                    <span>Vuelto a entregar</span>
                    <span className="pv-done-change-value">
                      {formatearPrecio(ventaConfirmada.vuelto)}
                    </span>
                  </div>
                )}
                {ventaConfirmada.clienteNombre && (
                  <div className="pv-done-fiado">
                    <span>A cuenta de {ventaConfirmada.clienteNombre}</span>
                    <span className="pv-done-fiado-value">
                      Debe {formatearPrecio(ventaConfirmada.saldoNuevo)}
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