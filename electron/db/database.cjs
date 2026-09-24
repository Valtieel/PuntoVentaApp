const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let SQL;
let db;
const DB_PATH = path.join(app.getPath('userData'), 'pdv.sqlite');

async function init() {
  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
    crearTablasVentas();
    crearTablaMovimientos();
    crearTablaUsuarios();
    crearTablasCompras();
    crearTablaConfig();
    migrarVentasUsuarioId();
    migrarProductosCategoria();
    migrarProductosUnidad();
  } else {
    db = new SQL.Database();
    crearTablas();
    crearTablasVentas();
    crearTablaMovimientos();
    crearTablaUsuarios();
    crearTablasCompras();
    crearTablaConfig();
    save();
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
      stock_minimo REAL DEFAULT 0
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

function crearProducto({ nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  if (!precio || precio <= 0) throw new Error('El precio debe ser mayor a 0');

  if (codigo_barras) {
    const existente = buscarProductoPorCodigo(codigo_barras);
    if (existente) throw new Error(`Ya existe un producto con el código ${codigo_barras}`);
  }

  db.run(
    'INSERT INTO productos (nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [nombre, codigo_barras || null, categoria || null, unidad || 'unidad', precio, costo || null, stock || 0, stock_minimo || 0]
  );
  save();
  return { success: true };
}

function actualizarProducto({ id, nombre, codigo_barras, categoria, unidad, precio, costo, stock, stock_minimo }) {
  if (!nombre || !nombre.trim()) throw new Error('El nombre es obligatorio');
  if (!precio || precio <= 0) throw new Error('El precio debe ser mayor a 0');

  if (codigo_barras) {
    const existente = buscarProductoPorCodigo(codigo_barras);
    if (existente && existente.id !== id) {
      throw new Error(`Ya existe un producto con el código ${codigo_barras}`);
    }
  }

  db.run(
    `UPDATE productos SET nombre = ?, codigo_barras = ?, categoria = ?, unidad = ?, precio = ?, costo = ?, stock = ?, stock_minimo = ?
     WHERE id = ?`,
    [nombre, codigo_barras || null, categoria || null, unidad || 'unidad', precio, costo || null, stock || 0, stock_minimo || 0, id]
  );
  save();
  return { success: true };
}

function eliminarProducto(id) {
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

// ============ VENTAS ============

function crearVenta({ items, metodo_pago, usuario_id }) {
  if (!items || items.length === 0) throw new Error('La venta no tiene productos');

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

  const total = items.reduce((s, it) => s + it.precio_unitario * it.cantidad, 0);
  const fecha = new Date().toISOString();

  db.run('BEGIN TRANSACTION');
  try {
    db.run('INSERT INTO ventas (fecha, total, metodo_pago, usuario_id) VALUES (?, ?, ?, ?)', [fecha, total, metodo_pago, usuario_id || null]);
    const idStmt = db.prepare('SELECT last_insert_rowid() as id');
    idStmt.step();
    const ventaId = idStmt.getAsObject().id;
    idStmt.free();

    for (const item of items) {
      const costoUnitario = productosInfo[item.producto_id].costo;
      db.run(
        'INSERT INTO venta_items (venta_id, producto_id, cantidad, precio_unitario, costo_unitario) VALUES (?, ?, ?, ?, ?)',
        [ventaId, item.producto_id, item.cantidad, item.precio_unitario, costoUnitario]
      );
      db.run('UPDATE productos SET stock = stock - ? WHERE id = ?', [item.cantidad, item.producto_id]);
    }

    db.run('COMMIT');
    save();
    return { success: true, ventaId, total };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

function listarVentas({ desde, hasta } = {}) {
  let query = 'SELECT v.*, u.nombre as usuario_nombre FROM ventas v LEFT JOIN usuarios u ON u.id = v.usuario_id';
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

// ============ REPORTES ============

function resumenVentas({ desde, hasta }) {
  const stmt = db.prepare(`
    SELECT COUNT(DISTINCT v.id) as cantidad, COALESCE(SUM(v.total), 0) as total,
           COALESCE(SUM((vi.precio_unitario - COALESCE(vi.costo_unitario, 0)) * vi.cantidad), 0) as ganancia
    FROM ventas v
    LEFT JOIN venta_items vi ON vi.venta_id = v.id
    WHERE v.fecha BETWEEN ? AND ?
  `);
  stmt.bind([desde, hasta]);
  stmt.step();
  const resultado = stmt.getAsObject();
  stmt.free();
  return resultado;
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
    SELECT p.id, p.nombre, p.unidad, SUM(vi.cantidad) as cantidad_vendida, SUM(vi.cantidad * vi.precio_unitario) as total_vendido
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

module.exports = {
  init, save,
  obtenerConfig, guardarConfig,
  hayUsuarios, listarUsuarios, crearUsuario, actualizarUsuario, eliminarUsuario, validarPin,
  listarProductos, listarCategorias, buscarProductoPorCodigo, crearProducto, actualizarProducto, eliminarProducto,
  actualizarPreciosPorPorcentaje,
  ajustarStock, productosStockBajo,
  crearVenta, listarVentas, detalleVenta,
  resumenVentas, productosMasVendidos, ventasPorDia, compararPeriodos,
  listarProveedores, crearProveedor, eliminarProveedor,
  registrarCompra, listarCompras, detalleCompra,
  exportarDB, importarDB,
};