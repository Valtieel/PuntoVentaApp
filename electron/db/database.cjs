const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let SQL;
let db;
const DB_PATH = path.join(app.getPath('userData'), 'pdv.sqlite');
const BACKUPS_DIR = path.join(app.getPath('userData'), 'backups');

async function init() {
  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);

    // Antes de tocar nada: si la app se actualizó, guardamos una copia de la base tal como estaba
    crearTablaConfig();
    respaldarSiCambioLaVersion();

    crearTablasVentas();
    crearTablaMovimientos();
    crearTablaUsuarios();
    crearTablasCompras();
    crearTablasCaja();
    crearTablasClientes();
    crearTablasPromociones();
    migrarVentasUsuarioId();
    migrarProductosCategoria();
    migrarProductosUnidad();
    migrarProductosVencimiento();
    migrarVentasCliente();
    migrarCajasFiado();
    migrarVentaItemsDescuento();
    save();
    guardarConfig('version_app', app.getVersion());
  } else {
    db = new SQL.Database();
    crearTablas();
    crearTablasVentas();
    crearTablaMovimientos();
    crearTablaUsuarios();
    crearTablasCompras();
    crearTablaConfig();
    crearTablasCaja();
    crearTablasClientes();
    crearTablasPromociones();
    migrarVentasCliente();
    migrarCajasFiado();
    migrarVentaItemsDescuento();
    save();
    guardarConfig('version_app', app.getVersion());
  }
}

// Si cambió la versión de la app desde la última vez, copia la base ANTES de migrarla.
// En este punto el archivo en disco todavía es el viejo (los cambios están solo en memoria).
function respaldarSiCambioLaVersion() {
  const versionActual = app.getVersion();
  const versionGuardada = obtenerConfig('version_app');
  if (versionGuardada === versionActual) return;

  try {
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });

    const sello = new Date().toISOString().replace(/[:.]/g, '-');
    const nombre = `pre-actualizacion-${versionGuardada || 'anterior'}-a-${versionActual}-${sello}.sqlite`;
    fs.copyFileSync(DB_PATH, path.join(BACKUPS_DIR, nombre));

    // Conservamos solo las últimas 5 copias de este tipo
    const copias = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('pre-actualizacion-'))
      .map((f) => ({ f, t: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
      .sort((a, b) => a.t - b.t);
    while (copias.length > 5) {
      fs.unlinkSync(path.join(BACKUPS_DIR, copias.shift().f));
    }
  } catch (err) {
    console.error('No se pudo crear la copia previa a la actualización:', err);
  }
}

function crearTablas() {
  db.run(`
    CREATE TABLE productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      codigo_barras TEXT,
      categoria TEXT,
      unidad TEXT NOT NULL DEFAULT 'unidad',
      precio REAL NOT NULL,
      costo REAL,
      stock REAL DEFAULT 0,
      stock_minimo REAL DEFAULT 0,
      fecha_vencimiento TEXT
    );
  `);
}

function crearTablasVentas() {
  db.run(`
    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT NOT NULL,
      total REAL NOT NULL,
      metodo_pago TEXT NOT NULL,
      usuario_id INTEGER
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS venta_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad REAL NOT NULL,
      precio_unitario REAL NOT NULL,
      costo_unitario REAL,
      FOREIGN KEY (venta_id) REFERENCES ventas(id),
      FOREIGN KEY (producto_id) REFERENCES productos(id)
    );
  `);
}

function crearTablaMovimientos() {
  db.run(`
    CREATE TABLE IF NOT EXISTS movimientos_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      producto_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      cantidad REAL NOT NULL,
      fecha TEXT NOT NULL,
      motivo TEXT,
      FOREIGN KEY (producto_id) REFERENCES productos(id)
    );
  `);
}

function crearTablaUsuarios() {
  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      pin TEXT NOT NULL UNIQUE,
      rol TEXT NOT NULL DEFAULT 'empleado'
    );
  `);
}

function crearTablasCompras() {
  db.run(`
    CREATE TABLE IF NOT EXISTS proveedores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS compras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proveedor_id INTEGER,
      fecha TEXT NOT NULL,
      FOREIGN KEY (proveedor_id) REFERENCES proveedores(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS compra_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      compra_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad REAL NOT NULL,
      costo_unitario REAL,
      FOREIGN KEY (compra_id) REFERENCES compras(id),
      FOREIGN KEY (producto_id) REFERENCES productos(id)
    );
  `);
}

function crearTablaConfig() {
  db.run(`
    CREATE TABLE IF NOT EXISTS config (
      clave TEXT PRIMARY KEY,
      valor TEXT
    );
  `);
}

function crearTablasCaja() {
  db.run(`
    CREATE TABLE IF NOT EXISTS cajas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha_apertura TEXT NOT NULL,
      usuario_apertura_id INTEGER,
      monto_inicial REAL NOT NULL DEFAULT 0,
      fecha_cierre TEXT,
      usuario_cierre_id INTEGER,
      ventas_efectivo REAL,
      ventas_transferencia REAL,
      total_entradas REAL,
      total_salidas REAL,
      efectivo_esperado REAL,
      efectivo_contado REAL,
      diferencia REAL,
      estado TEXT NOT NULL DEFAULT 'abierta',
      notas TEXT
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS caja_movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caja_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      monto REAL NOT NULL,
      motivo TEXT NOT NULL,
      usuario_id INTEGER,
      fecha TEXT NOT NULL,
      FOREIGN KEY (caja_id) REFERENCES cajas(id)
    );
  `);
}

function crearTablasClientes() {
  db.run(`
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT,
      domicilio TEXT,
      limite_credito REAL,
      notas TEXT,
      activo INTEGER NOT NULL DEFAULT 1
    );
  `);
  // tipo: 'cargo' (compra fiada) o 'pago' (abono del cliente)
  db.run(`
    CREATE TABLE IF NOT EXISTS cuenta_corriente (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      monto REAL NOT NULL,
      fecha TEXT NOT NULL,
      venta_id INTEGER,
      metodo_pago TEXT,
      caja_id INTEGER,
      usuario_id INTEGER,
      nota TEXT,
      FOREIGN KEY (cliente_id) REFERENCES clientes(id)
    );
  `);
}

function crearTablasPromociones() {
  // tipo: 'precio' (precio de oferta), 'nxm' (llevás N pagás M),
  //       'pack' (N por $ fijo), 'porcentaje' (% de descuento, opcionalmente desde N unidades)
  db.run(`
    CREATE TABLE IF NOT EXISTS promociones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      producto_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      cantidad_minima REAL,
      cantidad_paga REAL,
      valor REAL,
      fecha_desde TEXT,
      fecha_hasta TEXT,
      activa INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (producto_id) REFERENCES productos(id)
    );
  `);
}

function columnaExiste(tabla, columna) {
  const stmt = db.prepare(`PRAGMA table_info(${tabla})`);
  let existe = false;
  while (stmt.step()) {
    if (stmt.getAsObject().name === columna) existe = true;
  }
  stmt.free();
  return existe;
}

function migrarVentasUsuarioId() {
  if (!columnaExiste('ventas', 'usuario_id')) {
    db.run('ALTER TABLE ventas ADD COLUMN usuario_id INTEGER');
  }
}

function migrarProductosCategoria() {
  if (!columnaExiste('productos', 'categoria')) {
    db.run('ALTER TABLE productos ADD COLUMN categoria TEXT');
  }
}

function migrarProductosUnidad() {
  if (!columnaExiste('productos', 'unidad')) {
    db.run("ALTER TABLE productos ADD COLUMN unidad TEXT NOT NULL DEFAULT 'unidad'");
  }
  if (!columnaExiste('venta_items', 'costo_unitario')) {
    db.run('ALTER TABLE venta_items ADD COLUMN costo_unitario REAL');
  }
}

function migrarProductosVencimiento() {
  if (!columnaExiste('productos', 'fecha_vencimiento')) {
    db.run('ALTER TABLE productos ADD COLUMN fecha_vencimiento TEXT');
  }
}

function migrarVentasCliente() {
  if (!columnaExiste('ventas', 'cliente_id')) {
    db.run('ALTER TABLE ventas ADD COLUMN cliente_id INTEGER');
  }
}

function migrarCajasFiado() {
  if (!columnaExiste('cajas', 'ventas_fiado')) {
    db.run('ALTER TABLE cajas ADD COLUMN ventas_fiado REAL');
  }
  if (!columnaExiste('cajas', 'abonos_efectivo')) {
    db.run('ALTER TABLE cajas ADD COLUMN abonos_efectivo REAL');
  }
}

function migrarVentaItemsDescuento() {
  if (!columnaExiste('venta_items', 'descuento')) {
    db.run('ALTER TABLE venta_items ADD COLUMN descuento REAL NOT NULL DEFAULT 0');
  }
  if (!columnaExiste('venta_items', 'promocion_nombre')) {
    db.run('ALTER TABLE venta_items ADD COLUMN promocion_nombre TEXT');
  }
}

function save() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

// ============ CONFIG (clave/valor) ============

function obtenerConfig(clave) {
  const stmt = db.prepare('SELECT valor FROM config WHERE clave = ?');
  stmt.bind([clave]);
  let valor = null;
  if (stmt.step()) valor = stmt.getAsObject().valor;
  stmt.free();
  return valor;
}

function guardarConfig(clave, valor) {
  db.run('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor', [clave, valor]);
  save();
  return { success: true };
}

// ============ USUARIOS ============

function hayUsuarios() {
  const stmt = db.prepare('SELECT COUNT(*) as c FROM usuarios');
  stmt.step();
  const cantidad = stmt.getAsObject().c;
  stmt.free();
  return cantidad > 0;
}

function listarUsuarios() {
  const stmt = db.prepare('SELECT id, nombre, rol FROM usuarios ORDER BY nombre');
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function pinYaExiste(pin, excluirId = null) {
  const stmt = db.prepare(
    excluirId ? 'SELECT id FROM usuarios WHERE pin = ? AND id != ?' : 'SELECT id FROM usuarios WHERE pin = ?'
  );
  stmt.bind(excluirId ? [pin, excluirId] : [pin]);
  const existe = stmt.step();
  stmt.free();
  return existe;
}

function crearUsuario({ nombre, pin, rol }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  if (!/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener entre 4 y 6 números');
  if (pinYaExiste(pin)) throw new Error('Ese PIN ya está en uso por otro usuario');
  db.run('INSERT INTO usuarios (nombre, pin, rol) VALUES (?, ?, ?)', [nombre, pin, rol || 'empleado']);
  save();
  const idStmt = db.prepare('SELECT last_insert_rowid() as id');
  idStmt.step();
  const id = idStmt.getAsObject().id;
  idStmt.free();
  return { success: true, id };
}

function actualizarUsuario({ id, nombre, pin, rol }) {
  if (pin) {
    if (!/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener entre 4 y 6 números');
    if (pinYaExiste(pin, id)) throw new Error('Ese PIN ya está en uso por otro usuario');
    db.run('UPDATE usuarios SET nombre = ?, pin = ?, rol = ? WHERE id = ?', [nombre, pin, rol, id]);
  } else {
    db.run('UPDATE usuarios SET nombre = ?, rol = ? WHERE id = ?', [nombre, rol, id]);
  }
  save();
  return { success: true };
}

function eliminarUsuario(id) {
  db.run('DELETE FROM usuarios WHERE id = ?', [id]);
  save();
  return { success: true };
}

function validarPin({ usuario_id, pin }) {
  const stmt = db.prepare('SELECT id, nombre, rol FROM usuarios WHERE id = ? AND pin = ?');
  stmt.bind([usuario_id, pin]);
  let resultado = null;
  if (stmt.step()) resultado = stmt.getAsObject();
  stmt.free();
  return resultado;
}

// ============ PRODUCTOS ============

function listarProductos() {
  const stmt = db.prepare('SELECT * FROM productos ORDER BY nombre');
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function obtenerProducto(id) {
  const stmt = db.prepare('SELECT * FROM productos WHERE id = ?');
  stmt.bind([id]);
  let producto = null;
  if (stmt.step()) producto = stmt.getAsObject();
  stmt.free();
  return producto;
}

function listarCategorias() {
  const stmt = db.prepare('SELECT DISTINCT categoria FROM productos WHERE categoria IS NOT NULL ORDER BY categoria');
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject().categoria);
  stmt.free();
  return resultados;
}

function buscarProductoPorCodigo(codigo_barras) {
  const stmt = db.prepare('SELECT * FROM productos WHERE codigo_barras = ?');
  stmt.bind([codigo_barras]);
  let resultado = null;
  if (stmt.step()) resultado = stmt.getAsObject();
  stmt.free();
  return resultado;
}

function crearProducto({ nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo, fecha_vencimiento }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  if (!precio || precio <= 0) throw new Error('El precio debe ser mayor a 0');

  if (codigo_barras) {
    const existente = buscarProductoPorCodigo(codigo_barras);
    if (existente) throw new Error(`Ya existe un producto con el código ${codigo_barras}`);
  }

  db.run(
    'INSERT INTO productos (nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo, fecha_vencimiento) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [nombre, codigo_barras || null, categoria || null, unidad || 'unidad', precio, costo || null, stock || 0, stock_minimo || 0, fecha_vencimiento || null]
  );
  save();
  return { success: true };
}

function actualizarProducto({ id, nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo, fecha_vencimiento }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  if (!precio || precio <= 0) throw new Error('El precio debe ser mayor a 0');

  if (codigo_barras) {
    const existente = buscarProductoPorCodigo(codigo_barras);
    if (existente && existente.id !== id) {
      throw new Error(`Ya existe un producto con el código ${codigo_barras}`);
    }
  }

  db.run(
    `UPDATE productos SET nombre = ?, codigo_barras = ?, categoria = ?, unidad = ?, precio = ?, costo = ?, stock = ?, stock_minimo = ?, fecha_vencimiento = ?
     WHERE id = ?`,
    [nombre, codigo_barras || null, categoria || null, unidad || 'unidad', precio, costo || null, stock || 0, stock_minimo || 0, fecha_vencimiento || null, id]
  );
  save();
  return { success: true };
}

function eliminarProducto(id) {
  db.run('DELETE FROM promociones WHERE producto_id = ?', [id]);
  db.run('DELETE FROM productos WHERE id = ?', [id]);
  save();
  return { success: true };
}

function actualizarPreciosPorPorcentaje({ categoria, porcentaje }) {
  const factor = 1 + porcentaje / 100;
  if (categoria) {
    db.run('UPDATE productos SET precio = ROUND(precio * ?, 2) WHERE categoria = ?', [factor, categoria]);
  } else {
    db.run('UPDATE productos SET precio = ROUND(precio * ?, 2)', [factor]);
  }
  save();
  return { success: true };
}

function productosPorVencer({ dias = 7 } = {}) {
  const hoy = new Date();
  const limite = new Date(hoy.getTime() + dias * 24 * 60 * 60 * 1000);
  const hoyStr = hoy.toISOString().slice(0, 10);
  const limiteStr = limite.toISOString().slice(0, 10);

  const stmt = db.prepare(`
    SELECT * FROM productos
    WHERE fecha_vencimiento IS NOT NULL AND fecha_vencimiento != ''
    ORDER BY fecha_vencimiento ASC
  `);
  const todos = [];
  while (stmt.step()) todos.push(stmt.getAsObject());
  stmt.free();

  return todos
    .filter((p) => p.fecha_vencimiento <= limiteStr)
    .map((p) => ({ ...p, vencido: p.fecha_vencimiento < hoyStr }));
}

// ============ STOCK ============

function ajustarStock({ producto_id, cantidad, motivo }) {
  const stmt = db.prepare('SELECT stock FROM productos WHERE id = ?');
  stmt.bind([producto_id]);
  if (!stmt.step()) {
    stmt.free();
    throw new Error('Producto no encontrado');
  }
  const stockActual = stmt.getAsObject().stock;
  stmt.free();

  if (stockActual + cantidad < 0) throw new Error('El ajuste dejaría el stock en negativo');

  const fecha = new Date().toISOString();
  const tipo = cantidad >= 0 ? 'ingreso' : 'egreso';

  db.run('UPDATE productos SET stock = stock + ? WHERE id = ?', [cantidad, producto_id]);
  db.run(
    'INSERT INTO movimientos_stock (producto_id, tipo, cantidad, fecha, motivo) VALUES (?, ?, ?, ?, ?)',
    [producto_id, tipo, Math.abs(cantidad), fecha, motivo || null]
  );
  save();
  return { success: true };
}

function productosStockBajo() {
  const stmt = db.prepare('SELECT * FROM productos WHERE stock <= stock_minimo ORDER BY stock ASC');
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ============ CLIENTES Y CUENTA CORRIENTE ============

function redondear(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function fmtMonto(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function saldoCliente(clienteId) {
  const stmt = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN tipo = 'cargo' THEN monto WHEN tipo = 'pago' THEN -monto ELSE 0 END), 0) as saldo
    FROM cuenta_corriente
    WHERE cliente_id = ?
  `);
  stmt.bind([clienteId]);
  stmt.step();
  const saldo = stmt.getAsObject().saldo;
  stmt.free();
  return redondear(saldo);
}

function obtenerCliente(id) {
  const stmt = db.prepare('SELECT * FROM clientes WHERE id = ? AND activo = 1');
  stmt.bind([id]);
  let cliente = null;
  if (stmt.step()) cliente = stmt.getAsObject();
  stmt.free();
  if (!cliente) return null;
  cliente.saldo = saldoCliente(id);
  return cliente;
}

function listarClientes({ busqueda } = {}) {
  let query = `
    SELECT c.id, c.nombre, c.telefono, c.domicilio, c.limite_credito, c.notas,
           COALESCE(SUM(CASE WHEN cc.tipo = 'cargo' THEN cc.monto WHEN cc.tipo = 'pago' THEN -cc.monto ELSE 0 END), 0) as saldo,
           MAX(cc.fecha) as ultimo_movimiento
    FROM clientes c
    LEFT JOIN cuenta_corriente cc ON cc.cliente_id = c.id
    WHERE c.activo = 1
  `;
  const params = [];
  if (busqueda && busqueda.trim()) {
    query += ' AND (c.nombre LIKE ? OR c.telefono LIKE ?)';
    const like = `%${busqueda.trim()}%`;
    params.push(like, like);
  }
  query += ' GROUP BY c.id ORDER BY c.nombre COLLATE NOCASE';

  const stmt = db.prepare(query);
  stmt.bind(params);
  const resultados = [];
  while (stmt.step()) {
    const fila = stmt.getAsObject();
    fila.saldo = redondear(fila.saldo);
    resultados.push(fila);
  }
  stmt.free();
  return resultados;
}

function normalizarLimite(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  if (Number.isNaN(n) || n <= 0) {
    throw new Error('El límite de crédito debe ser mayor a 0 (dejalo vacío para no poner límite)');
  }
  return redondear(n);
}

function nombreClienteExiste(nombre, excluirId = null) {
  const stmt = db.prepare(
    excluirId
      ? 'SELECT id FROM clientes WHERE activo = 1 AND LOWER(nombre) = LOWER(?) AND id != ?'
      : 'SELECT id FROM clientes WHERE activo = 1 AND LOWER(nombre) = LOWER(?)'
  );
  stmt.bind(excluirId ? [nombre, excluirId] : [nombre]);
  const existe = stmt.step();
  stmt.free();
  return existe;
}

function crearCliente({ nombre, telefono, domicilio, limite_credito, notas } = {}) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  const nombreLimpio = nombre.trim();
  if (nombreClienteExiste(nombreLimpio)) throw new Error('Ya existe un cliente con ese nombre');
  const limite = normalizarLimite(limite_credito);

  db.run(
    'INSERT INTO clientes (nombre, telefono, domicilio, limite_credito, notas) VALUES (?, ?, ?, ?, ?)',
    [nombreLimpio, (telefono || '').trim() || null, (domicilio || '').trim() || null, limite, (notas || '').trim() || null]
  );
  const idStmt = db.prepare('SELECT last_insert_rowid() as id');
  idStmt.step();
  const id = idStmt.getAsObject().id;
  idStmt.free();
  save();
  return { success: true, id };
}

function actualizarCliente({ id, nombre, telefono, domicilio, limite_credito, notas } = {}) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  const nombreLimpio = nombre.trim();
  if (nombreClienteExiste(nombreLimpio, id)) throw new Error('Ya existe un cliente con ese nombre');
  const limite = normalizarLimite(limite_credito);

  db.run(
    'UPDATE clientes SET nombre = ?, telefono = ?, domicilio = ?, limite_credito = ?, notas = ? WHERE id = ?',
    [nombreLimpio, (telefono || '').trim() || null, (domicilio || '').trim() || null, limite, (notas || '').trim() || null, id]
  );
  save();
  return { success: true };
}

function eliminarCliente(id) {
  const saldo = saldoCliente(id);
  if (saldo !== 0) {
    throw new Error(`No se puede eliminar: el cliente tiene un saldo de ${fmtMonto(saldo)}. Dejalo en $ 0 primero.`);
  }
  // Baja lógica: se conserva el historial de sus movimientos y ventas
  db.run('UPDATE clientes SET activo = 0 WHERE id = ?', [id]);
  save();
  return { success: true };
}

function estadoCuenta(clienteId) {
  const cliente = obtenerCliente(clienteId);
  if (!cliente) throw new Error('Cliente no encontrado');

  const stmt = db.prepare(`
    SELECT cc.*, u.nombre as usuario_nombre
    FROM cuenta_corriente cc
    LEFT JOIN usuarios u ON u.id = cc.usuario_id
    WHERE cc.cliente_id = ?
    ORDER BY cc.fecha ASC, cc.id ASC
  `);
  stmt.bind([clienteId]);
  const movimientos = [];
  let acumulado = 0;
  while (stmt.step()) {
    const m = stmt.getAsObject();
    acumulado = redondear(acumulado + (m.tipo === 'cargo' ? m.monto : -m.monto));
    m.saldo_despues = acumulado;
    movimientos.push(m);
  }
  stmt.free();
  movimientos.reverse(); // más recientes primero

  return { cliente, movimientos, saldo: cliente.saldo };
}

function registrarPagoCliente({ cliente_id, monto, metodo_pago, usuario_id, nota } = {}) {
  const cliente = obtenerCliente(cliente_id);
  if (!cliente) throw new Error('Cliente no encontrado');

  const importe = Number(monto);
  if (Number.isNaN(importe) || importe <= 0) throw new Error('El monto debe ser mayor a 0');
  if (metodo_pago !== 'efectivo' && metodo_pago !== 'qr') throw new Error('Método de pago inválido');

  if (cliente.saldo <= 0) throw new Error('Este cliente no tiene deuda');
  if (redondear(importe) > cliente.saldo) {
    throw new Error(`El pago supera la deuda actual (${fmtMonto(cliente.saldo)})`);
  }

  let cajaId = null;
  if (metodo_pago === 'efectivo') {
    const caja = cajaActual();
    if (!caja) throw new Error('Abrí la caja para registrar un pago en efectivo');
    cajaId = caja.id;
  }

  db.run(
    `INSERT INTO cuenta_corriente (cliente_id, tipo, monto, fecha, metodo_pago, caja_id, usuario_id, nota)
     VALUES (?, 'pago', ?, ?, ?, ?, ?, ?)`,
    [cliente_id, redondear(importe), new Date().toISOString(), metodo_pago, cajaId, usuario_id || null, (nota || '').trim() || null]
  );
  save();
  return { success: true, saldo: saldoCliente(cliente_id) };
}

function reporteSaldos() {
  const clientes = listarClientes({}).filter((c) => c.saldo > 0);
  clientes.sort((a, b) => b.saldo - a.saldo);
  const total = redondear(clientes.reduce((s, c) => s + c.saldo, 0));
  return { clientes, total };
}

// ============ PROMOCIONES ============

const TIPOS_PROMO = ['precio', 'nxm', 'pack', 'porcentaje'];

function describirPromocion(p) {
  if (p.tipo === 'precio') return `Oferta ${fmtMonto(p.valor)}`;
  if (p.tipo === 'nxm') return `${p.cantidad_minima}x${p.cantidad_paga}`;
  if (p.tipo === 'pack') return `${p.cantidad_minima} por ${fmtMonto(p.valor)}`;
  const pct = `${p.valor}% off`;
  return p.cantidad_minima && p.cantidad_minima > 1 ? `${pct} llevando ${p.cantidad_minima} o más` : pct;
}

// 'apagada' | 'programada' (todavía no empieza) | 'vencida' | 'vigente'
function estadoPromocion(p, hoy = fechaLocalStr(new Date())) {
  if (!p.activa) return 'apagada';
  if (p.fecha_desde && hoy < p.fecha_desde) return 'programada';
  if (p.fecha_hasta && hoy > p.fecha_hasta) return 'vencida';
  return 'vigente';
}

function listarPromociones() {
  const stmt = db.prepare(`
    SELECT pr.*, p.nombre as producto_nombre, p.unidad as producto_unidad, p.precio as producto_precio
    FROM promociones pr
    JOIN productos p ON p.id = pr.producto_id
    ORDER BY pr.id DESC
  `);
  const hoy = fechaLocalStr(new Date());
  const resultados = [];
  while (stmt.step()) {
    const fila = stmt.getAsObject();
    fila.estado = estadoPromocion(fila, hoy);
    fila.descripcion = describirPromocion(fila);
    resultados.push(fila);
  }
  stmt.free();
  return resultados;
}

function promocionesVigentes() {
  return listarPromociones().filter((p) => p.estado === 'vigente');
}

function aNumeroONull(x) {
  if (x === '' || x === null || x === undefined) return null;
  return Number(x);
}

function normalizarPromocion({ producto_id, tipo, nombre, cantidad_minima, cantidad_paga, valor, fecha_desde, fecha_hasta } = {}) {
  const producto = obtenerProducto(producto_id);
  if (!producto) throw new Error('Elegí un producto para la promoción');
  if (!TIPOS_PROMO.includes(tipo)) throw new Error('Tipo de promoción inválido');

  const esKg = producto.unidad === 'kg';
  if (esKg && (tipo === 'nxm' || tipo === 'pack')) {
    throw new Error('Las ofertas "llevás N pagás M" y de pack solo sirven para productos que se venden por unidad.');
  }

  const n = aNumeroONull(cantidad_minima);
  const m = aNumeroONull(cantidad_paga);
  const v = aNumeroONull(valor);
  const datos = { cantidad_minima: null, cantidad_paga: null, valor: null };

  if (tipo === 'precio') {
    if (v === null || Number.isNaN(v) || v <= 0) throw new Error('El precio de oferta debe ser mayor a 0');
    if (v >= producto.precio) {
      throw new Error(`El precio de oferta tiene que ser menor al precio actual (${fmtMonto(producto.precio)})`);
    }
    datos.valor = redondear(v);
  }

  if (tipo === 'nxm') {
    if (!Number.isInteger(n) || n < 2) throw new Error('"Llevás" tiene que ser un número entero de 2 o más');
    if (!Number.isInteger(m) || m < 1 || m >= n) {
      throw new Error('"Pagás" tiene que ser un número entero menor que "llevás" (por ejemplo, llevás 3 y pagás 2)');
    }
    datos.cantidad_minima = n;
    datos.cantidad_paga = m;
  }

  if (tipo === 'pack') {
    if (!Number.isInteger(n) || n < 2) throw new Error('La cantidad del pack tiene que ser un número entero de 2 o más');
    if (v === null || Number.isNaN(v) || v <= 0) throw new Error('El precio del pack debe ser mayor a 0');
    if (v >= n * producto.precio) {
      throw new Error(`El pack tiene que costar menos que comprar ${n} sueltos (${fmtMonto(n * producto.precio)})`);
    }
    datos.cantidad_minima = n;
    datos.valor = redondear(v);
  }

  if (tipo === 'porcentaje') {
    if (v === null || Number.isNaN(v) || v <= 0 || v >= 100) throw new Error('El descuento tiene que estar entre 0 y 100%');
    if (n !== null && (Number.isNaN(n) || n <= 0)) throw new Error('La cantidad mínima debe ser mayor a 0 (o dejala vacía)');
    datos.cantidad_minima = n;
    datos.valor = redondear(v);
  }

  const reFecha = /^\d{4}-\d{2}-\d{2}$/;
  const desde = fecha_desde ? String(fecha_desde) : null;
  const hasta = fecha_hasta ? String(fecha_hasta) : null;
  if (desde && !reFecha.test(desde)) throw new Error('La fecha de inicio no es válida');
  if (hasta && !reFecha.test(hasta)) throw new Error('La fecha de fin no es válida');
  if (desde && hasta && desde > hasta) throw new Error('La fecha de fin no puede ser anterior a la de inicio');

  const nombreFinal = (nombre || '').trim() || describirPromocion({ tipo, ...datos });

  return { producto_id, tipo, nombre: nombreFinal, ...datos, fecha_desde: desde, fecha_hasta: hasta };
}

function crearPromocion(entrada) {
  const p = normalizarPromocion(entrada);
  db.run(
    `INSERT INTO promociones (nombre, producto_id, tipo, cantidad_minima, cantidad_paga, valor, fecha_desde, fecha_hasta, activa)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [p.nombre, p.producto_id, p.tipo, p.cantidad_minima, p.cantidad_paga, p.valor, p.fecha_desde, p.fecha_hasta]
  );
  const idStmt = db.prepare('SELECT last_insert_rowid() as id');
  idStmt.step();
  const id = idStmt.getAsObject().id;
  idStmt.free();
  save();
  return { success: true, id };
}

function actualizarPromocion(entrada) {
  const p = normalizarPromocion(entrada);
  db.run(
    `UPDATE promociones SET nombre = ?, producto_id = ?, tipo = ?, cantidad_minima = ?, cantidad_paga = ?, valor = ?,
       fecha_desde = ?, fecha_hasta = ?
     WHERE id = ?`,
    [p.nombre, p.producto_id, p.tipo, p.cantidad_minima, p.cantidad_paga, p.valor, p.fecha_desde, p.fecha_hasta, entrada.id]
  );
  save();
  return { success: true };
}

function cambiarEstadoPromocion({ id, activa } = {}) {
  db.run('UPDATE promociones SET activa = ? WHERE id = ?', [activa ? 1 : 0, id]);
  save();
  return { success: true };
}

// Elimina la promoción. Las ventas ya hechas conservan su descuento y el nombre de la oferta.
function eliminarPromocion(id) {
  db.run('DELETE FROM promociones WHERE id = ?', [id]);
  save();
  return { success: true };
}

// Cuánto se descuenta si se llevan `cantidad` unidades a `precio` cada una con la promoción p
function descuentoDePromocion(p, cantidad, precio) {
  let d = 0;
  if (p.tipo === 'precio') {
    if (precio > p.valor) d = cantidad * (precio - p.valor);
  } else if (p.tipo === 'nxm') {
    const grupos = Math.floor(cantidad / p.cantidad_minima);
    d = grupos * (p.cantidad_minima - p.cantidad_paga) * precio;
  } else if (p.tipo === 'pack') {
    const grupos = Math.floor(cantidad / p.cantidad_minima);
    const ahorroPorPack = p.cantidad_minima * precio - p.valor;
    if (ahorroPorPack > 0) d = grupos * ahorroPorPack;
  } else if (p.tipo === 'porcentaje') {
    if (cantidad >= (p.cantidad_minima || 0)) d = cantidad * precio * (p.valor / 100);
  }
  return redondear(Math.max(0, d));
}

// Para cada ítem devuelve { descuento, promocion_id, promocion_nombre }.
// Si un producto tiene varias ofertas vigentes se aplica solo la que más descuenta.
// Si el mismo producto aparece en varias líneas, el descuento se calcula sobre el total y va en la primera.
function calcularDescuentos(items) {
  const vigentes = promocionesVigentes();
  const resultado = items.map(() => ({ descuento: 0, promocion_id: null, promocion_nombre: null }));
  const procesados = new Set();

  items.forEach((item, idx) => {
    if (procesados.has(item.producto_id)) return;
    procesados.add(item.producto_id);

    const cantidadTotal = items
      .filter((i) => i.producto_id === item.producto_id)
      .reduce((s, i) => s + Number(i.cantidad), 0);

    let mejor = null;
    for (const p of vigentes.filter((x) => x.producto_id === item.producto_id)) {
      const d = descuentoDePromocion(p, cantidadTotal, Number(item.precio_unitario));
      if (d > 0 && (!mejor || d > mejor.descuento)) {
        mejor = { descuento: d, promocion_id: p.id, promocion_nombre: p.nombre };
      }
    }
    if (mejor) resultado[idx] = mejor;
  });

  return resultado;
}

function calcularDescuentosCarrito({ items } = {}) {
  const lista = calcularDescuentos(items || []);
  const descuentoTotal = redondear(lista.reduce((s, d) => s + d.descuento, 0));
  return { items: lista, descuentoTotal };
}

// ============ VENTAS ============

const METODOS_PAGO = ['efectivo', 'qr', 'fiado'];

function crearVenta({ items, metodo_pago, usuario_id, cliente_id }) {
  if (!items || items.length === 0) throw new Error('La venta no tiene productos');
  if (!METODOS_PAGO.includes(metodo_pago)) throw new Error('Método de pago inválido');

  if (!cajaActual()) throw new Error('Tenés que abrir la caja antes de vender');

  const productosInfo = {};
  for (const item of items) {
    const stmt = db.prepare('SELECT stock, nombre, costo FROM productos WHERE id = ?');
    stmt.bind([item.producto_id]);
    if (!stmt.step()) {
      stmt.free();
      throw new Error(`Producto ${item.producto_id} no existe`);
    }
    const row = stmt.getAsObject();
    stmt.free();
    if (row.stock < item.cantidad) {
      throw new Error(`Stock insuficiente para "${row.nombre}" (hay ${row.stock})`);
    }
    productosInfo[item.producto_id] = row;
  }

  // Promociones: se calculan acá, no se confía en lo que mande la pantalla
  const descuentos = calcularDescuentos(items);
  const descuentoTotal = redondear(descuentos.reduce((s, d) => s + d.descuento, 0));
  const subtotal = items.reduce((s, it) => s + it.precio_unitario * it.cantidad, 0);
  const total = redondear(subtotal - descuentoTotal);

  // Validaciones de fiado
  let clienteVenta = null;
  if (metodo_pago === 'fiado') {
    if (!cliente_id) throw new Error('Elegí a qué cliente se le fía la venta');
    clienteVenta = obtenerCliente(cliente_id);
    if (!clienteVenta) throw new Error('El cliente no existe');
    if (clienteVenta.limite_credito !== null && clienteVenta.limite_credito !== undefined) {
      if (clienteVenta.saldo + total > clienteVenta.limite_credito + 0.005) {
        throw new Error(
          `Supera el límite de crédito de ${clienteVenta.nombre} (límite ${fmtMonto(clienteVenta.limite_credito)}, debe ${fmtMonto(clienteVenta.saldo)})`
        );
      }
    }
  }

  const fecha = new Date().toISOString();

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      'INSERT INTO ventas (fecha, total, metodo_pago, usuario_id, cliente_id) VALUES (?, ?, ?, ?, ?)',
      [fecha, total, metodo_pago, usuario_id || null, clienteVenta ? clienteVenta.id : null]
    );
    const idStmt = db.prepare('SELECT last_insert_rowid() as id');
    idStmt.step();
    const ventaId = idStmt.getAsObject().id;
    idStmt.free();

    items.forEach((item, idx) => {
      const costoUnitario = productosInfo[item.producto_id].costo;
      db.run(
        `INSERT INTO venta_items (venta_id, producto_id, cantidad, precio_unitario, costo_unitario, descuento, promocion_nombre)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [ventaId, item.producto_id, item.cantidad, item.precio_unitario, costoUnitario, descuentos[idx].descuento, descuentos[idx].promocion_nombre]
      );
      db.run('UPDATE productos SET stock = stock - ? WHERE id = ?', [item.cantidad, item.producto_id]);
    });

    if (clienteVenta) {
      db.run(
        `INSERT INTO cuenta_corriente (cliente_id, tipo, monto, fecha, venta_id, usuario_id)
         VALUES (?, 'cargo', ?, ?, ?, ?)`,
        [clienteVenta.id, total, fecha, ventaId, usuario_id || null]
      );
    }

    db.run('COMMIT');
    save();
    return { success: true, ventaId, total, descuentoTotal };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

function listarVentas({ desde, hasta } = {}) {
  let query = `
    SELECT v.*, u.nombre as usuario_nombre, cl.nombre as cliente_nombre
    FROM ventas v
    LEFT JOIN usuarios u ON u.id = v.usuario_id
    LEFT JOIN clientes cl ON cl.id = v.cliente_id
  `;
  const params = [];
  if (desde && hasta) {
    query += ' WHERE v.fecha BETWEEN ? AND ?';
    params.push(desde, hasta);
  }
  query += ' ORDER BY v.fecha DESC';

  const stmt = db.prepare(query);
  stmt.bind(params);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function detalleVenta(venta_id) {
  const stmt = db.prepare(`
    SELECT vi.*, p.nombre as producto_nombre
    FROM venta_items vi
    JOIN productos p ON p.id = vi.producto_id
    WHERE vi.venta_id = ?
  `);
  stmt.bind([venta_id]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ============ CAJA (apertura, movimientos, cierre) ============

// En ventas: 'qr' = transferencia, 'fiado' = a cuenta corriente (no entra plata),
// cualquier otro valor se toma como efectivo. ventas.total ya viene con las promociones aplicadas.

function fechaLocalStr(fecha) {
  const d = new Date(fecha);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function cajaActual() {
  const stmt = db.prepare(`
    SELECT c.*, u.nombre as usuario_apertura_nombre
    FROM cajas c
    LEFT JOIN usuarios u ON u.id = c.usuario_apertura_id
    WHERE c.estado = 'abierta'
    ORDER BY c.id DESC
    LIMIT 1
  `);
  let caja = null;
  if (stmt.step()) caja = stmt.getAsObject();
  stmt.free();
  if (!caja) return null;
  caja.de_dia_anterior = fechaLocalStr(caja.fecha_apertura) !== fechaLocalStr(new Date());
  return caja;
}

function ultimoCierre() {
  const stmt = db.prepare(`
    SELECT * FROM cajas WHERE estado = 'cerrada' ORDER BY id DESC LIMIT 1
  `);
  let caja = null;
  if (stmt.step()) caja = stmt.getAsObject();
  stmt.free();
  return caja;
}

function abrirCaja({ montoInicial, usuarioId } = {}) {
  if (cajaActual()) throw new Error('Ya hay una caja abierta');
  const monto = Number(montoInicial);
  if (Number.isNaN(monto) || monto < 0) throw new Error('El monto inicial no es válido');

  const fecha = new Date().toISOString();
  db.run(
    "INSERT INTO cajas (fecha_apertura, usuario_apertura_id, monto_inicial, estado) VALUES (?, ?, ?, 'abierta')",
    [fecha, usuarioId || null, redondear(monto)]
  );
  save();
  return { success: true, caja: cajaActual() };
}

function calcularTotalesCaja(caja) {
  const hasta = caja.fecha_cierre || new Date().toISOString();

  const stmtVentas = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN metodo_pago IN ('qr', 'fiado') THEN 0 ELSE total END), 0) as efectivo,
      COALESCE(SUM(CASE WHEN metodo_pago = 'qr' THEN total ELSE 0 END), 0) as transferencia,
      COALESCE(SUM(CASE WHEN metodo_pago = 'fiado' THEN total ELSE 0 END), 0) as fiado,
      COUNT(*) as cantidad
    FROM ventas
    WHERE fecha >= ? AND fecha <= ?
  `);
  stmtVentas.bind([caja.fecha_apertura, hasta]);
  stmtVentas.step();
  const v = stmtVentas.getAsObject();
  stmtVentas.free();

  const stmtMov = db.prepare(`
    SELECT tipo, COALESCE(SUM(monto), 0) as total
    FROM caja_movimientos
    WHERE caja_id = ?
    GROUP BY tipo
  `);
  stmtMov.bind([caja.id]);
  let entradas = 0;
  let salidas = 0;
  while (stmtMov.step()) {
    const row = stmtMov.getAsObject();
    if (row.tipo === 'entrada') entradas = row.total;
    if (row.tipo === 'salida') salidas = row.total;
  }
  stmtMov.free();

  // Abonos de clientes (cobros de cuenta corriente)
  const stmtAbonoEfvo = db.prepare(`
    SELECT COALESCE(SUM(monto), 0) as total
    FROM cuenta_corriente
    WHERE tipo = 'pago' AND metodo_pago = 'efectivo' AND caja_id = ?
  `);
  stmtAbonoEfvo.bind([caja.id]);
  stmtAbonoEfvo.step();
  const abonosEfectivo = stmtAbonoEfvo.getAsObject().total;
  stmtAbonoEfvo.free();

  const stmtAbonoQr = db.prepare(`
    SELECT COALESCE(SUM(monto), 0) as total
    FROM cuenta_corriente
    WHERE tipo = 'pago' AND metodo_pago = 'qr' AND fecha >= ? AND fecha <= ?
  `);
  stmtAbonoQr.bind([caja.fecha_apertura, hasta]);
  stmtAbonoQr.step();
  const abonosTransferencia = stmtAbonoQr.getAsObject().total;
  stmtAbonoQr.free();

  const ventasEfectivo = redondear(v.efectivo);
  const ventasTransferencia = redondear(v.transferencia);
  const ventasFiado = redondear(v.fiado);
  const abonosEfvo = redondear(abonosEfectivo);
  const esperado = redondear(caja.monto_inicial + ventasEfectivo + abonosEfvo + entradas - salidas);

  return {
    ventasEfectivo,
    ventasTransferencia,
    ventasFiado,
    abonosEfectivo: abonosEfvo,
    abonosTransferencia: redondear(abonosTransferencia),
    cantidadVentas: v.cantidad,
    entradas: redondear(entradas),
    salidas: redondear(salidas),
    esperado,
  };
}

function listarMovimientosCaja(cajaId) {
  const stmt = db.prepare(`
    SELECT m.*, u.nombre as usuario_nombre
    FROM caja_movimientos m
    LEFT JOIN usuarios u ON u.id = m.usuario_id
    WHERE m.caja_id = ?
    ORDER BY m.fecha DESC
  `);
  stmt.bind([cajaId]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ocultarTotales = true -> cierre "ciego": no devuelve ventas ni efectivo esperado
function resumenCaja({ ocultarTotales = false } = {}) {
  const caja = cajaActual();
  if (!caja) return null;

  const movimientos = listarMovimientosCaja(caja.id);

  if (ocultarTotales) {
    return { caja, movimientos, totales: null };
  }
  return { caja, movimientos, totales: calcularTotalesCaja(caja) };
}

function registrarMovimientoCaja({ tipo, monto, motivo, usuarioId } = {}) {
  const caja = cajaActual();
  if (!caja) throw new Error('No hay una caja abierta');
  if (tipo !== 'entrada' && tipo !== 'salida') throw new Error('Tipo de movimiento inválido');

  const importe = Number(monto);
  if (Number.isNaN(importe) || importe <= 0) throw new Error('El monto debe ser mayor a 0');
  if (!motivo || !motivo.trim()) throw new Error('El motivo es obligatorio');

  db.run(
    'INSERT INTO caja_movimientos (caja_id, tipo, monto, motivo, usuario_id, fecha) VALUES (?, ?, ?, ?, ?, ?)',
    [caja.id, tipo, redondear(importe), motivo.trim(), usuarioId || null, new Date().toISOString()]
  );
  save();
  return { success: true };
}

function cerrarCaja({ efectivoContado, usuarioId, notas } = {}) {
  const caja = cajaActual();
  if (!caja) throw new Error('No hay una caja abierta para cerrar');

  const contado = Number(efectivoContado);
  if (Number.isNaN(contado) || contado < 0) throw new Error('El efectivo contado no es válido');

  const totales = calcularTotalesCaja(caja);
  const contadoRedondeado = redondear(contado);
  const diferencia = redondear(contadoRedondeado - totales.esperado);
  const fechaCierre = new Date().toISOString();

  db.run(
    `UPDATE cajas SET
       fecha_cierre = ?, usuario_cierre_id = ?,
       ventas_efectivo = ?, ventas_transferencia = ?, ventas_fiado = ?, abonos_efectivo = ?,
       total_entradas = ?, total_salidas = ?,
       efectivo_esperado = ?, efectivo_contado = ?, diferencia = ?,
       estado = 'cerrada', notas = ?
     WHERE id = ?`,
    [
      fechaCierre, usuarioId || null,
      totales.ventasEfectivo, totales.ventasTransferencia, totales.ventasFiado, totales.abonosEfectivo,
      totales.entradas, totales.salidas,
      totales.esperado, contadoRedondeado, diferencia,
      notas && notas.trim() ? notas.trim() : null,
      caja.id,
    ]
  );
  save();

  return {
    success: true,
    cajaId: caja.id,
    esperado: totales.esperado,
    contado: contadoRedondeado,
    diferencia,
  };
}

function listarCierres({ limite = 60 } = {}) {
  const stmt = db.prepare(`
    SELECT c.*,
           ua.nombre as usuario_apertura_nombre,
           uc.nombre as usuario_cierre_nombre
    FROM cajas c
    LEFT JOIN usuarios ua ON ua.id = c.usuario_apertura_id
    LEFT JOIN usuarios uc ON uc.id = c.usuario_cierre_id
    WHERE c.estado = 'cerrada'
    ORDER BY c.id DESC
    LIMIT ?
  `);
  stmt.bind([limite]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ============ REPORTES ============

function resumenVentas({ desde, hasta }) {
  const stmt = db.prepare(`
    SELECT COUNT(*) as cantidad, COALESCE(SUM(total), 0) as total
    FROM ventas
    WHERE fecha BETWEEN ? AND ?
  `);
  stmt.bind([desde, hasta]);
  stmt.step();
  const base = stmt.getAsObject();
  stmt.free();

  // La ganancia descuenta las promociones aplicadas
  const stmtGanancia = db.prepare(`
    SELECT COALESCE(SUM((vi.precio_unitario - COALESCE(vi.costo_unitario, 0)) * vi.cantidad - COALESCE(vi.descuento, 0)), 0) as ganancia
    FROM venta_items vi
    JOIN ventas v ON v.id = vi.venta_id
    WHERE v.fecha BETWEEN ? AND ?
  `);
  stmtGanancia.bind([desde, hasta]);
  stmtGanancia.step();
  const ganancia = stmtGanancia.getAsObject().ganancia;
  stmtGanancia.free();

  return { cantidad: base.cantidad, total: base.total, ganancia };
}

function ventasPorDia({ desde, hasta }) {
  const stmt = db.prepare(`
    SELECT date(fecha) as dia, COUNT(*) as cantidad, SUM(total) as total
    FROM ventas
    WHERE fecha BETWEEN ? AND ?
    GROUP BY date(fecha)
    ORDER BY dia ASC
  `);
  stmt.bind([desde, hasta]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function compararPeriodos({ desde, hasta, desdeAnterior, hastaAnterior }) {
  const actual = resumenVentas({ desde, hasta });
  const anterior = resumenVentas({ desde: desdeAnterior, hasta: hastaAnterior });

  const calcularDelta = (act, ant) => {
    if (ant === 0) return act > 0 ? 100 : 0;
    return Math.round(((act - ant) / ant) * 100);
  };

  return {
    actual,
    anterior,
    deltaVentas: calcularDelta(actual.cantidad, anterior.cantidad),
    deltaTotal: calcularDelta(actual.total, anterior.total),
    deltaGanancia: calcularDelta(actual.ganancia, anterior.ganancia),
  };
}

function productosMasVendidos({ desde, hasta, limite = 10 }) {
  const stmt = db.prepare(`
    SELECT p.id, p.nombre, p.unidad, SUM(vi.cantidad) as cantidad_vendida,
           SUM(vi.cantidad * vi.precio_unitario - COALESCE(vi.descuento, 0)) as total_vendido
    FROM venta_items vi
    JOIN ventas v ON v.id = vi.venta_id
    JOIN productos p ON p.id = vi.producto_id
    WHERE v.fecha BETWEEN ? AND ?
    GROUP BY p.id
    ORDER BY cantidad_vendida DESC
    LIMIT ?
  `);
  stmt.bind([desde, hasta, limite]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ============ EXPORTAR CSV ============

function escaparCSV(valor) {
  if (valor === null || valor === undefined) return '';
  const str = String(valor);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function etiquetaMetodo(metodo) {
  if (metodo === 'qr') return 'Transferencia';
  if (metodo === 'fiado') return 'Fiado';
  return 'Efectivo';
}

function exportarVentasCSV({ desde, hasta }) {
  const ventas = listarVentas({ desde, hasta });
  const filas = [['N°', 'Fecha', 'Hora', 'Usuario', 'Método de pago', 'Cliente', 'Total']];

  for (const v of ventas) {
    const d = new Date(v.fecha);
    const fecha = d.toLocaleDateString('es-AR');
    const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    filas.push([
      v.id,
      fecha,
      hora,
      v.usuario_nombre || '',
      etiquetaMetodo(v.metodo_pago),
      v.cliente_nombre || '',
      v.total,
    ]);
  }

  return filas.map((fila) => fila.map(escaparCSV).join(',')).join('\n');
}

function exportarProductosCSV() {
  const productos = listarProductos();
  const filas = [['Nombre', 'Categoría', 'Código de barras', 'Unidad', 'Precio', 'Costo', 'Stock', 'Stock mínimo', 'Vencimiento']];

  for (const p of productos) {
    filas.push([
      p.nombre,
      p.categoria || '',
      p.codigo_barras || '',
      p.unidad,
      p.precio,
      p.costo || '',
      p.stock,
      p.stock_minimo,
      p.fecha_vencimiento || '',
    ]);
  }

  return filas.map((fila) => fila.map(escaparCSV).join(',')).join('\n');
}

// ============ PROVEEDORES Y COMPRAS ============

function listarProveedores() {
  const stmt = db.prepare('SELECT * FROM proveedores ORDER BY nombre');
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function crearProveedor({ nombre, telefono }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre del proveedor es obligatorio');
  db.run('INSERT INTO proveedores (nombre, telefono) VALUES (?, ?)', [nombre, telefono || null]);
  save();
  return { success: true };
}

function eliminarProveedor(id) {
  db.run('DELETE FROM proveedores WHERE id = ?', [id]);
  save();
  return { success: true };
}

function registrarCompra({ proveedor_id, items, actualizarCosto }) {
  if (!items || items.length === 0) throw new Error('La compra no tiene productos');

  const fecha = new Date().toISOString();

  db.run('BEGIN TRANSACTION');
  try {
    db.run('INSERT INTO compras (proveedor_id, fecha) VALUES (?, ?)', [proveedor_id || null, fecha]);
    const idStmt = db.prepare('SELECT last_insert_rowid() as id');
    idStmt.step();
    const compraId = idStmt.getAsObject().id;
    idStmt.free();

    for (const item of items) {
      db.run(
        'INSERT INTO compra_items (compra_id, producto_id, cantidad, costo_unitario) VALUES (?, ?, ?, ?)',
        [compraId, item.producto_id, item.cantidad, item.costo_unitario || null]
      );
      db.run('UPDATE productos SET stock = stock + ? WHERE id = ?', [item.cantidad, item.producto_id]);

      if (actualizarCosto && item.costo_unitario) {
        db.run('UPDATE productos SET costo = ? WHERE id = ?', [item.costo_unitario, item.producto_id]);
      }

      if (item.fecha_vencimiento) {
        db.run('UPDATE productos SET fecha_vencimiento = ? WHERE id = ?', [item.fecha_vencimiento, item.producto_id]);
      }

      db.run(
        'INSERT INTO movimientos_stock (producto_id, tipo, cantidad, fecha, motivo) VALUES (?, ?, ?, ?, ?)',
        [item.producto_id, 'ingreso', item.cantidad, fecha, 'Compra a proveedor']
      );
    }

    db.run('COMMIT');
    save();
    return { success: true, compraId };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

function listarCompras({ desde, hasta } = {}) {
  let query = `
    SELECT c.id, c.fecha, p.nombre as proveedor_nombre,
           SUM(ci.cantidad * COALESCE(ci.costo_unitario, 0)) as total
    FROM compras c
    LEFT JOIN proveedores p ON p.id = c.proveedor_id
    LEFT JOIN compra_items ci ON ci.compra_id = c.id
  `;
  const params = [];
  if (desde && hasta) {
    query += ' WHERE c.fecha BETWEEN ? AND ?';
    params.push(desde, hasta);
  }
  query += ' GROUP BY c.id ORDER BY c.fecha DESC';

  const stmt = db.prepare(query);
  stmt.bind(params);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

function detalleCompra(compra_id) {
  const stmt = db.prepare(`
    SELECT ci.*, p.nombre as producto_nombre
    FROM compra_items ci
    JOIN productos p ON p.id = ci.producto_id
    WHERE ci.compra_id = ?
  `);
  stmt.bind([compra_id]);
  const resultados = [];
  while (stmt.step()) resultados.push(stmt.getAsObject());
  stmt.free();
  return resultados;
}

// ============ BACKUP ============

function exportarDB(destino) {
  fs.copyFileSync(DB_PATH, destino);
  return { success: true };
}

function importarDB(origen) {
  fs.copyFileSync(origen, DB_PATH);
  return { success: true, mensaje: 'Reiniciá la app para aplicar los cambios' };
}

function backupAutomaticoSiCorresponde() {
  const ultimoStr = obtenerConfig('ultimo_backup_automatico');
  const ahora = new Date();

  if (ultimoStr) {
    const ultimo = new Date(ultimoStr);
    const horasPasadas = (ahora - ultimo) / (1000 * 60 * 60);
    if (horasPasadas < 24) return { hecho: false };
  }

  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }

  const nombreArchivo = `backup-auto-${ahora.toISOString().slice(0, 10)}.sqlite`;
  const destino = path.join(BACKUPS_DIR, nombreArchivo);
  fs.copyFileSync(DB_PATH, destino);

  // Conservamos solo los últimos 7 backups automáticos
  const archivos = fs.readdirSync(BACKUPS_DIR)
    .filter((f) => f.startsWith('backup-auto-'))
    .sort();
  while (archivos.length > 7) {
    const viejo = archivos.shift();
    fs.unlinkSync(path.join(BACKUPS_DIR, viejo));
  }

  guardarConfig('ultimo_backup_automatico', ahora.toISOString());
  return { hecho: true, archivo: nombreArchivo };
}

module.exports = {
  init, save,
  obtenerConfig, guardarConfig,
  hayUsuarios, listarUsuarios, crearUsuario, actualizarUsuario, eliminarUsuario, validarPin,
  listarProductos, listarCategorias, buscarProductoPorCodigo, crearProducto, actualizarProducto, eliminarProducto,
  actualizarPreciosPorPorcentaje, productosPorVencer,
  ajustarStock, productosStockBajo,
  listarClientes, obtenerCliente, crearCliente, actualizarCliente, eliminarCliente,
  estadoCuenta, registrarPagoCliente, reporteSaldos,
  listarPromociones, promocionesVigentes, crearPromocion, actualizarPromocion,
  cambiarEstadoPromocion, eliminarPromocion, calcularDescuentosCarrito,
  crearVenta, listarVentas, detalleVenta,
  cajaActual, ultimoCierre, abrirCaja, resumenCaja, registrarMovimientoCaja, listarMovimientosCaja, cerrarCaja, listarCierres,
  resumenVentas, productosMasVendidos, ventasPorDia, compararPeriodos,
  listarProveedores, crearProveedor, eliminarProveedor,
  registrarCompra, listarCompras, detalleCompra,
  exportarDB, importarDB, backupAutomaticoSiCorresponde,
  exportarVentasCSV, exportarProductosCSV,
};