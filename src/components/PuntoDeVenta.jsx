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

// La descripción de la oferta viene como "Oferta $ 8.000": sacamos el "Oferta" repetido
function textoOferta(desc) {
  return String(desc || '').replace(/^Oferta\s+/i, '');
}

// Peso: gramos si es menos de 1 kg, kilos si es más
function textoPeso(kg) {
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${formatearNumero(kg)} kg`;
}

function textoEquivalencia(kg) {
  const g = Math.round(kg * 1000);
  if (kg < 1) return `${g} g`;
  return `${formatearNumero(kg)} kg (${g.toLocaleString('es-AR')} g)`;
}

function parseNumero(txt) {
  const n = parseFloat(String(txt).replace(',', '.'));
  return Number.isNaN(n) ? null : n;
}

// Lo escrito en el campo Cantidad, convertido a kilos (redondeado a gramos). null si no sirve.
function cantidadEnKg(txt, unidad) {
  const n = parseNumero(txt);
  if (n === null || n <= 0) return null;
  const kg = Math.round((unidad === 'g' ? n / 1000 : n) * 1000) / 1000;
  return kg >= 0.001 ? kg : null;
}

// Un peso en kilos, escrito en la unidad elegida ('g' o 'kg')
function textoCantidad(kg, unidad) {
  if (unidad === 'g') return String(Math.round(kg * 1000));
  return String(kg).replace('.', ',');
}

const RAPIDOS_PESO = [
  { kg: 0.25, label: '250 g' },
  { kg: 0.5, label: '500 g' },
  { kg: 1, label: '1 kg' },
  { kg: 2, label: '2 kg' },
];

const RAPIDOS_IMPORTE = [500, 1000, 2000, 5000];

function itemParaBackend(it) {
  return it.importe
    ? { producto_id: it.id, importe: it.importe }
    : { producto_id: it.id, cantidad: it.qty, precio_unitario: it.precio };
}

// Le pide al backend la cuenta de cada línea del carrito (peso, oferta, ajuste y total).
// Devuelve un mapa por línea, o null si el backend no pudo calcular.
async function calcularLineas(lineas) {
  if (lineas.length === 0) return { porKey: {}, total: 0, descuentoTotal: 0 };
  const r = await window.api.promociones.calcular({ items: lineas.map(itemParaBackend) });
  if (!r || r.success === false) return null;
  const porKey = {};
  lineas.forEach((it, i) => {
    porKey[it.key] = r.items[i];
  });
  return { porKey, total: r.total, descuentoTotal: r.descuentoTotal };
}

function PuntoDeVenta({ usuario }) {
  const esDueño = usuario?.rol === 'dueño';

  const [productos, setProductos] = useState([]);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [metodoPago, setMetodoPago] = useState('efectivo');
  const [paid, setPaid] = useState('');
  const [ventaConfirmada, setVentaConfirmada] = useState(null);
  const [saleNo, setSaleNo] = useState(1);
  const [lastAddedKey, setLastAddedKey] = useState(null);
  const [aliasTransferencia, setAliasTransferencia] = useState('');

  // Venta por peso
  const [pesoModal, setPesoModal] = useState(null); // producto que se está pesando
  const [pesoUnidad, setPesoUnidad] = useState('g'); // 'g' | 'kg': unidad con la que se escribe la cantidad
  const [pesoCampo, setPesoCampo] = useState('importe'); // último campo usado: 'cantidad' | 'importe'
  const [cantidadTxt, setCantidadTxt] = useState('');
  const [importeTxt, setImporteTxt] = useState('');
  const [pesoCalc, setPesoCalc] = useState(null);

  // Lector de códigos: cartel de aviso y alta rápida de producto
  const [aviso, setAviso] = useState(null); // null | { tipo: 'noRegistrado' | 'info', titulo, texto, codigo }
  const [avisoSegundos, setAvisoSegundos] = useState(6);
  const [lectorActivo, setLectorActivo] = useState(true);
  const [nuevoProd, setNuevoProd] = useState(null);

  // Promociones y cuenta de cada línea (la hace el backend)
  const [vigentes, setVigentes] = useState([]);
  const [calc, setCalc] = useState({ cart: [], data: null });

  // Fiado
  const [clientes, setClientes] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [clienteSel, setClienteSel] = useState(null);
  const [nuevoCliente, setNuevoCliente] = useState(null); // null | { nombre, telefono }
  const [errorCliente, setErrorCliente] = useState('');

  const searchRef = useRef(null);
  const amountRef = useRef(null);
  const listRef = useRef(null);
  const cantidadRef = useRef(null);
  const importeRef = useRef(null);
  const clienteRef = useRef(null);
  const nombreNuevoRef = useRef(null);
  const calcSeq = useRef(0);
  const pesoSeq = useRef(0);
  const keySeq = useRef(0);

  const cargarProductos = async () => {
    const data = await window.api.productos.listar();
    setProductos(data);
    return data;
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
    window.api.config.obtener('peso_unidad').then((v) => {
      if (v === 'g' || v === 'kg') setPesoUnidad(v);
    });
    window.api.config.obtener('peso_campo').then((v) => {
      if (v === 'cantidad' || v === 'importe') setPesoCampo(v);
    });
    window.api.config.obtener('lector_siempre_activo').then((v) => {
      if (v === '0') setLectorActivo(false);
    });
    window.api.config.obtener('aviso_codigo_segundos').then((v) => {
      const n = Number(v);
      if (n >= 2 && n <= 30) setAvisoSegundos(n);
    });
    window.api.promociones.vigentes().then((lista) => {
      if (Array.isArray(lista)) setVigentes(lista);
    });
  }, []);

  // Cada vez que cambia el carrito, el backend recalcula pesos, ofertas y totales
  useEffect(() => {
    const seq = ++calcSeq.current;
    calcularLineas(cart).then((data) => {
      if (seq === calcSeq.current) setCalc({ cart, data });
    });
  }, [cart]);

  // El cartel de aviso se va solo después de unos segundos
  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), avisoSegundos * 1000);
    return () => clearTimeout(t);
  }, [aviso, avisoSegundos]);

  useEffect(() => {
    const handleKey = (e) => {
      const esCaracter = e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey;

      // Escanear o escribir algo nuevo cierra el cartel de aviso
      if (aviso && esCaracter) setAviso(null);

      if (e.key === 'F2') {
        e.preventDefault();
        if (!modalAbierto && !pesoModal && !nuevoProd) searchRef.current?.focus();
      } else if (e.key === 'F12') {
        e.preventDefault();
        if (!modalAbierto && !pesoModal && !nuevoProd) abrirPago();
      } else if (e.key === 'Escape') {
        if (pesoModal) {
          cerrarPesoModal();
        } else if (nuevoProd) {
          cerrarNuevoProducto();
        } else if (modalAbierto) {
          ventaConfirmada ? nuevaVenta() : cerrarPago();
        } else if (aviso) {
          setAviso(null);
        } else {
          setQuery('');
        }
      } else if (e.key === 'Enter' && modalAbierto) {
        // Los campos de búsqueda y alta de cliente manejan su propio Enter
        if (e.target && e.target.dataset && e.target.dataset.noEnter) return;
        e.preventDefault();
        ventaConfirmada ? nuevaVenta() : confirmarVenta();
      } else if (esCaracter && e.key !== ' ' && lectorActivo && !modalAbierto && !pesoModal && !nuevoProd) {
        // Lector siempre activo: si el foco no está en un campo, el código va al buscador
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          searchRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // ----- Totales (los calcula el backend; mientras responde, una cuenta simple) -----

  const datos = calc.cart === cart ? calc.data : null;
  const totalLocal = cart.reduce((s, it) => s + (it.importe ? it.importe : it.precio * it.qty), 0);
  const total = datos ? datos.total : totalLocal;
  const descuentoTotal = datos ? datos.descuentoTotal : 0;
  const subtotal = total + descuentoTotal;

  // Etiqueta de oferta por producto, para las tarjetas
  const ofertaPorProducto = {};
  vigentes.forEach((p) => {
    if (!ofertaPorProducto[p.producto_id]) ofertaPorProducto[p.producto_id] = textoOferta(p.descripcion);
  });

  // Cuánto hay de cada producto en el carrito (sumando todas sus líneas)
  const cantidadPorProducto = {};
  cart.forEach((it) => {
    cantidadPorProducto[it.id] = (cantidadPorProducto[it.id] || 0) + it.qty;
  });

  const resultados = productos.filter((p) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      p.nombre.toLowerCase().includes(q) ||
      (p.codigo_barras && p.codigo_barras.startsWith(q))
    );
  });

  // Productos por unidad: una sola línea por producto, se suman las cantidades
  const agregarUnidad = (producto, cantidad) => {
    const key = `u-${producto.id}`;
    setCart((prev) => {
      const existente = prev.find((it) => it.key === key);
      if (existente) {
        return prev.map((it) => (it.key === key ? { ...it, qty: it.qty + cantidad } : it));
      }
      return [
        ...prev,
        { key, id: producto.id, nombre: producto.nombre, precio: producto.precio, unidad: producto.unidad, qty: cantidad, importe: null },
      ];
    });
    setLastAddedKey(key);
  };

  // Productos por kg: cada pesada es una línea separada (como cada corte en el mostrador)
  const agregarPesada = (producto, cantidad, importe) => {
    const key = `k-${++keySeq.current}`;
    setCart((prev) => [
      ...prev,
      { key, id: producto.id, nombre: producto.nombre, precio: producto.precio, unidad: 'kg', qty: cantidad, importe: importe || null },
    ]);
    setLastAddedKey(key);
  };

  const agregarAlCarrito = (producto) => {
    if (producto.unidad === 'kg') {
      abrirPesoModal(producto);
      return;
    }
    agregarUnidad(producto, 1);
    searchRef.current?.focus();
  };

  // ----- Código no registrado y alta rápida de producto -----

  const abrirNuevoProducto = (codigo) => {
    setAviso(null);
    setNuevoProd({ codigo, nombre: '', precio: '', costo: '', stock: '', unidad: 'unidad', error: '', guardando: false });
    setTimeout(() => nombreNuevoRef.current?.focus(), 30);
  };

  const cerrarNuevoProducto = () => {
    setNuevoProd(null);
    searchRef.current?.focus();
  };

  const cambiarNuevoProd = (cambios) => {
    setNuevoProd((p) => ({ ...p, ...cambios, error: '' }));
  };

  const errorNuevoProd = (mensaje) => {
    setNuevoProd((p) => ({ ...p, error: mensaje, guardando: false }));
  };

  const guardarNuevoProducto = async () => {
    if (!nuevoProd || nuevoProd.guardando) return;
    const n = nuevoProd;
    const nombre = n.nombre.trim();
    const precio = parseNumero(n.precio);
    const costo = n.costo === '' ? null : parseNumero(n.costo);
    const stock = n.stock === '' ? 0 : parseNumero(n.stock);

    if (!nombre) return errorNuevoProd('Escribí el nombre del producto.');
    if (precio === null || precio <= 0) return errorNuevoProd('El precio tiene que ser mayor a 0.');
    if (n.costo !== '' && (costo === null || costo < 0)) return errorNuevoProd('El costo no es válido.');
    if (stock === null || stock < 0) return errorNuevoProd('El stock no es válido.');

    setNuevoProd((p) => ({ ...p, guardando: true, error: '' }));
    const res = await window.api.productos.crear({
      nombre,
      codigo_barras: n.codigo,
      categoria: null,
      unidad: n.unidad,
      precio,
      costo,
      stock,
      stock_minimo: 0,
      fecha_vencimiento: null,
    });
    if (res && res.success === false) {
      errorNuevoProd(res.error || 'No se pudo crear el producto.');
      return;
    }

    const lista = await cargarProductos();
    const creado = lista.find((p) => p.codigo_barras === n.codigo);
    setNuevoProd(null);

    if (creado && stock > 0) {
      agregarAlCarrito(creado);
    } else {
      setAviso({
        tipo: 'info',
        titulo: 'Producto creado',
        texto: `${nombre} todavía no tiene stock. Cargalo desde Stock para poder venderlo.`,
      });
      searchRef.current?.focus();
    }
  };

  // ----- Cuadro de peso -----

  const importeNum = importeTxt === '' ? null : parseInt(importeTxt, 10);
  const kgCantidad = cantidadEnKg(cantidadTxt, pesoUnidad);

  // Identifica qué se está pidiendo ahora; sirve para saber si el cálculo que tenemos es el vigente
  let claveActual = null;
  if (pesoModal) {
    if (pesoCampo === 'importe') claveActual = importeNum ? `i|${importeNum}` : null;
    else claveActual = kgCantidad ? `c|${kgCantidad}` : null;
  }

  const pesoVigente = !!(claveActual && pesoCalc && pesoCalc.clave === claveActual);
  const pesoListo = pesoVigente && !pesoCalc.error;
  const pesoError = pesoVigente && pesoCalc.error ? pesoCalc.error : '';

  // El campo que no se está escribiendo muestra lo que calculó el backend
  const cantidadMostrada =
    pesoCampo === 'cantidad' ? cantidadTxt : pesoListo ? textoCantidad(pesoCalc.cantidad, pesoUnidad) : '';
  const importeMostrado =
    pesoCampo === 'importe' ? importeTxt : pesoListo ? String(pesoCalc.total) : '';

  const stockLibre = pesoModal
    ? Math.max(0, Math.round(((pesoModal.stock || 0) - (cantidadPorProducto[pesoModal.id] || 0)) * 1000) / 1000)
    : 0;
  const sinStock = pesoListo && pesoCalc.cantidad > stockLibre + 0.0005;

  useEffect(() => {
    if (!pesoModal || !claveActual) return;
    const seq = ++pesoSeq.current;
    const producto = pesoModal;
    const clave = claveActual;
    const porImporte = pesoCampo === 'importe';
    const imp = importeNum;
    const kg = kgCantidad;

    (async () => {
      let resultado;
      if (porImporte) {
        const r = await window.api.productos.pesoPorImporte({ producto_id: producto.id, importe: imp });
        if (!r || r.success === false) {
          resultado = { error: (r && r.error) || 'No se pudo calcular el peso.' };
        } else {
          resultado = {
            cantidad: r.cantidad,
            total: r.total,
            descuento: r.descuento,
            promocion_nombre: r.promocion_nombre,
          };
        }
      } else {
        const r = await window.api.promociones.calcular({
          items: [{ producto_id: producto.id, cantidad: kg, precio_unitario: producto.precio }],
        });
        if (!r || r.success === false) {
          resultado = { error: (r && r.error) || 'No se pudo calcular el total.' };
        } else {
          const l = r.items[0];
          resultado = {
            cantidad: l.cantidad,
            total: l.total,
            descuento: l.descuento,
            promocion_nombre: l.promocion_nombre,
          };
        }
      }
      if (seq === pesoSeq.current) setPesoCalc({ ...resultado, clave });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pesoModal, claveActual]);

  const abrirPesoModal = (producto) => {
    setPesoModal(producto);
    setCantidadTxt('');
    setImporteTxt('');
    setPesoCalc(null);
    // El foco va al último campo que se usó
    const ref = pesoCampo === 'importe' ? importeRef : cantidadRef;
    setTimeout(() => ref.current?.focus(), 30);
  };

  const cerrarPesoModal = () => {
    setPesoModal(null);
    setCantidadTxt('');
    setImporteTxt('');
    setPesoCalc(null);
    searchRef.current?.focus();
  };

  const onCambiarCantidad = (e) => {
    const v = e.target.value;
    const limpio =
      pesoUnidad === 'g' ? v.replace(/\D/g, '').slice(0, 6) : v.replace(/[^0-9,.]/g, '').slice(0, 7);
    setPesoCampo('cantidad');
    setCantidadTxt(limpio);
  };

  const onCambiarImporte = (e) => {
    const limpio = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7);
    setPesoCampo('importe');
    setImporteTxt(limpio);
  };

  const cambiarUnidad = (u) => {
    if (u === pesoUnidad) return;
    if (pesoCampo === 'cantidad') {
      const kg = cantidadEnKg(cantidadTxt, pesoUnidad);
      setCantidadTxt(kg ? textoCantidad(kg, u) : '');
    }
    setPesoUnidad(u);
  };

  const elegirCantidadRapida = (kg) => {
    setPesoCampo('cantidad');
    setCantidadTxt(textoCantidad(kg, pesoUnidad));
    cantidadRef.current?.focus();
  };

  const elegirImporteRapido = (v) => {
    setPesoCampo('importe');
    setImporteTxt(String(v));
    importeRef.current?.focus();
  };

  const confirmarPeso = () => {
    if (!pesoListo || sinStock) return;
    agregarPesada(pesoModal, pesoCalc.cantidad, pesoCampo === 'importe' ? importeNum : null);
    // Recordamos cómo lo pidió esta vez
    window.api.config.guardar('peso_campo', pesoCampo);
    window.api.config.guardar('peso_unidad', pesoUnidad);
    cerrarPesoModal();
  };

  const onPesoKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmarPeso();
    }
  };

  // ----- Carrito -----

  const cambiarCantidad = (key, delta) => {
    setCart((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const quitarLinea = (key) => {
    setCart((prev) => prev.filter((it) => it.key !== key));
  };

  const vaciarCarrito = () => {
    setCart([]);
    setLastAddedKey(null);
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
    } else if (/^\d{2,}$/.test(q)) {
      // Parece un código y no existe: cartel grande, y el dueño puede darlo de alta ahí mismo
      setQuery('');
      setAviso({ tipo: 'noRegistrado', titulo: 'Producto no encontrado', texto: `Código ${q}`, codigo: q });
    }
  };

  const abrirPago = async () => {
    if (cart.length === 0) return;
    // Recalculamos justo antes de cobrar, por si el carrito cambió hace un instante
    const data = await calcularLineas(cart);
    setCalc({ cart, data });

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

    const items = cart.map(itemParaBackend);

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
    setLastAddedKey(null);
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
              const enCarrito = cantidadPorProducto[p.id] || 0;
              const oferta = ofertaPorProducto[p.id];
              return (
                <button
                  key={p.id}
                  className={`pv-card ${enCarrito > 0 ? 'in-cart' : ''}`}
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
                    {enCarrito > 0 && (
                      <span className="pv-card-qty">
                        {p.unidad === 'kg' ? textoPeso(enCarrito) : `×${formatearNumero(enCarrito)}`}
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
            const d = datos ? datos.porKey[it.key] : null;
            const cant = d ? d.cantidad : it.qty;
            // Importe de la línea antes de la oferta (así "importe − oferta = lo que se cobra")
            const bruto = d ? d.total + d.descuento : it.importe ? it.importe : it.precio * it.qty;
            return (
              <div
                key={it.key}
                className={`pv-cart-item ${it.key === lastAddedKey ? 'highlight' : ''}`}
              >
                <div className="pv-cart-item-top">
                  <span className="pv-cart-item-name">{it.nombre}</span>
                  <button
                    className="pv-cart-item-remove"
                    onClick={() => quitarLinea(it.key)}
                    aria-label="Quitar"
                  >
                    ×
                  </button>
                </div>
                <div className="pv-cart-item-bottom">
                  {esKg ? (
                    <span className="pv-cart-item-peso">{textoPeso(cant)}</span>
                  ) : (
                    <div className="pv-qty-control">
                      <button onClick={() => cambiarCantidad(it.key, -1)}>−</button>
                      <span>{it.qty}</span>
                      <button onClick={() => cambiarCantidad(it.key, 1)}>+</button>
                    </div>
                  )}
                  <span className="pv-cart-item-unit">
                    × {formatearPrecio(it.precio)}{esKg ? '/kg' : ''}
                  </span>
                  <span className="pv-cart-item-sub">{formatearPrecio(bruto)}</span>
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

      {/* Cuadro para vender productos por peso: cantidad e importe enlazados */}
      <Modal abierto={!!pesoModal} titulo="" onCerrar={cerrarPesoModal} ancho={480}>
        {pesoModal && (
          <div className="pv-peso-modal">
            <span className="pv-peso-eyebrow">Venta por peso</span>
            <span className="pv-peso-nombre">{pesoModal.nombre}</span>
            <span className="pv-peso-precio">{formatearPrecio(pesoModal.precio)}/kg</span>
            {ofertaPorProducto[pesoModal.id] && (
              <span className="pv-peso-oferta">OFERTA · {ofertaPorProducto[pesoModal.id]}</span>
            )}

            <div className="pv-peso-unidad-fila">
              <span>Cantidad en</span>
              <div className="pv-peso-toggle">
                <button
                  type="button"
                  className={pesoUnidad === 'g' ? 'active' : ''}
                  onClick={() => cambiarUnidad('g')}
                >
                  Gramos
                </button>
                <button
                  type="button"
                  className={pesoUnidad === 'kg' ? 'active' : ''}
                  onClick={() => cambiarUnidad('kg')}
                >
                  Kilos
                </button>
              </div>
            </div>

            <div className="pv-peso-campos">
              <label className={`pv-peso-campo ${pesoCampo === 'cantidad' ? 'activo' : ''}`}>
                <span className="pv-peso-campo-label">Cantidad</span>
                <div className="pv-peso-input-wrap">
                  <input
                    ref={cantidadRef}
                    value={cantidadMostrada}
                    onChange={onCambiarCantidad}
                    onKeyDown={onPesoKeyDown}
                    onFocus={(e) => e.target.select()}
                    placeholder={pesoUnidad === 'g' ? '0' : '0,000'}
                    inputMode="decimal"
                    className="pv-peso-input"
                  />
                  <span className="pv-peso-unidad">{pesoUnidad === 'g' ? 'g' : 'kg'}</span>
                </div>
              </label>

              <label className={`pv-peso-campo ${pesoCampo === 'importe' ? 'activo' : ''}`}>
                <span className="pv-peso-campo-label">Importe</span>
                <div className="pv-peso-input-wrap">
                  <span className="pv-peso-prefijo">$</span>
                  <input
                    ref={importeRef}
                    value={importeMostrado}
                    onChange={onCambiarImporte}
                    onKeyDown={onPesoKeyDown}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    inputMode="numeric"
                    className="pv-peso-input con-prefijo"
                  />
                </div>
              </label>
            </div>

            <div className="pv-peso-equiv">
              {pesoListo ? (
                <>
                  Equivale a <strong>{textoEquivalencia(pesoCalc.cantidad)}</strong>
                </>
              ) : (
                <span className="pv-peso-equiv-vacio">Escribí el peso o el importe</span>
              )}
            </div>

            <span className="pv-peso-quick-label">Cantidad rápida</span>
            <div className="pv-peso-quick">
              {RAPIDOS_PESO.map((r) => (
                <button key={r.kg} type="button" onClick={() => elegirCantidadRapida(r.kg)}>
                  {r.label}
                </button>
              ))}
            </div>

            <span className="pv-peso-quick-label">Importe rápido</span>
            <div className="pv-peso-quick">
              {RAPIDOS_IMPORTE.map((v) => (
                <button key={v} type="button" onClick={() => elegirImporteRapido(v)}>
                  {formatearPrecio(v)}
                </button>
              ))}
            </div>

            {pesoError && <div className="pv-peso-error">{pesoError}</div>}
            {sinStock && (
              <div className="pv-peso-error">
                Solo quedan {textoPeso(stockLibre)} en stock (descontando lo que ya está en la venta).
              </div>
            )}

            <div className="pv-peso-total">
              <span>Total</span>
              <span className="pv-peso-total-value">{pesoListo ? formatearPrecio(pesoCalc.total) : '$ 0'}</span>
            </div>
            {pesoListo && pesoCalc.descuento > 0 && (
              <div className="pv-peso-ahorro">
                Incluye oferta {pesoCalc.promocion_nombre}: − {formatearPrecio(pesoCalc.descuento)}
              </div>
            )}

            <div className="pv-peso-actions">
              <button className="pv-btn-cancel" onClick={cerrarPesoModal}>
                Cancelar
              </button>
              <button
                className="pv-btn-confirm"
                disabled={!pesoListo || sinStock}
                onClick={confirmarPeso}
              >
                Agregar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Alta rápida de un producto con el código que se escaneó */}
      <Modal abierto={!!nuevoProd} titulo="" onCerrar={cerrarNuevoProducto} ancho={480}>
        {nuevoProd && (
          <div className="pv-nuevo">
            <span className="pv-peso-eyebrow">Producto nuevo</span>
            <span className="pv-nuevo-codigo">Código {nuevoProd.codigo}</span>

            <label className="pv-nuevo-campo">
              <span>Nombre</span>
              <input
                ref={nombreNuevoRef}
                value={nuevoProd.nombre}
                onChange={(e) => cambiarNuevoProd({ nombre: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && guardarNuevoProducto()}
                placeholder="Ej: Yerba Taragüi 1kg"
              />
            </label>

            <div className="pv-nuevo-campo">
              <span>Se vende</span>
              <div className="pv-peso-toggle pv-nuevo-toggle">
                <button
                  type="button"
                  className={nuevoProd.unidad === 'unidad' ? 'active' : ''}
                  onClick={() => cambiarNuevoProd({ unidad: 'unidad' })}
                >
                  Por unidad
                </button>
                <button
                  type="button"
                  className={nuevoProd.unidad === 'kg' ? 'active' : ''}
                  onClick={() => cambiarNuevoProd({ unidad: 'kg' })}
                >
                  Por peso (kg)
                </button>
              </div>
            </div>

            <div className="pv-nuevo-fila">
              <label className="pv-nuevo-campo">
                <span>Precio de venta{nuevoProd.unidad === 'kg' ? ' (por kg)' : ''}</span>
                <input
                  value={nuevoProd.precio}
                  onChange={(e) => cambiarNuevoProd({ precio: e.target.value.replace(/[^0-9,.]/g, '') })}
                  onKeyDown={(e) => e.key === 'Enter' && guardarNuevoProducto()}
                  inputMode="decimal"
                  placeholder="0"
                />
              </label>
              <label className="pv-nuevo-campo">
                <span>Costo (opcional)</span>
                <input
                  value={nuevoProd.costo}
                  onChange={(e) => cambiarNuevoProd({ costo: e.target.value.replace(/[^0-9,.]/g, '') })}
                  onKeyDown={(e) => e.key === 'Enter' && guardarNuevoProducto()}
                  inputMode="decimal"
                  placeholder="0"
                />
              </label>
            </div>

            <label className="pv-nuevo-campo">
              <span>Stock actual{nuevoProd.unidad === 'kg' ? ' (kg)' : ''} (opcional)</span>
              <input
                value={nuevoProd.stock}
                onChange={(e) => cambiarNuevoProd({ stock: e.target.value.replace(/[^0-9,.]/g, '') })}
                onKeyDown={(e) => e.key === 'Enter' && guardarNuevoProducto()}
                inputMode="decimal"
                placeholder="0"
              />
            </label>

            {nuevoProd.error && <div className="pv-peso-error">{nuevoProd.error}</div>}

            <div className="pv-peso-actions">
              <button className="pv-btn-cancel" onClick={cerrarNuevoProducto}>
                Cancelar
              </button>
              <button className="pv-btn-confirm" disabled={nuevoProd.guardando} onClick={guardarNuevoProducto}>
                {nuevoProd.guardando ? 'Creando…' : 'Crear y agregar'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cartel grande de aviso (código no registrado) */}
      {aviso && (
        <div className="pv-aviso-overlay" onMouseDown={() => setAviso(null)}>
          <div
            className={`pv-aviso ${aviso.tipo === 'info' ? 'info' : ''}`}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="pv-aviso-icono">{aviso.tipo === 'info' ? '✓' : '!'}</div>
            <span className="pv-aviso-titulo">{aviso.titulo}</span>
            {aviso.texto && <span className="pv-aviso-texto">{aviso.texto}</span>}
            {aviso.tipo === 'noRegistrado' && esDueño && (
              <button className="pv-aviso-btn" onClick={() => abrirNuevoProducto(aviso.codigo)}>
                Crear producto con este código
              </button>
            )}
          </div>
        </div>
      )}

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