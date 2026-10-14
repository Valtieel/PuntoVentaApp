const { app, BrowserWindow, ipcMain, dialog, Notification, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const db = require('./db/database.cjs');

const APP_ID = app.isPackaged ? 'com.mercantilplus.app' : 'com.mercantilplus.app.dev';
app.setAppUserModelId(APP_ID);

let mainWindow;

// ============ REGISTRO DE ERRORES ============
// Se guarda en la carpeta de datos de la app (en Windows: %APPDATA%\Mercantil+\errores.log).
// Si algo falla en la PC de un cliente, te manda este archivo.

const LOG_PATH = path.join(app.getPath('userData'), 'errores.log');
const LOG_MAX_BYTES = 1024 * 1024; // 1 MB

function registrarError(origen, err) {
  try {
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > LOG_MAX_BYTES) {
      fs.renameSync(LOG_PATH, LOG_PATH.replace('errores.log', 'errores.anterior.log'));
    }
    const detalle = err && err.stack ? err.stack : String(err);
    const encabezado = `[${new Date().toISOString()}] v${app.getVersion()} · ${origen}`;
    fs.appendFileSync(LOG_PATH, `${encabezado}\n${detalle}\n\n`);
  } catch (e) {
    // El registro nunca debe romper la app
  }
}

process.on('uncaughtException', (err) => registrarError('uncaughtException', err));
process.on('unhandledRejection', (err) => registrarError('unhandledRejection', err));

// ============ VENTANA ============

// Windows necesita el ícono como un archivo real. Dentro del instalador (app.asar)
// no puede leerlo, así que en la versión instalada lo copiamos a la carpeta de datos.
function rutaIcono() {
  try {
    const origen = path.join(__dirname, 'icon.ico');
    if (!fs.existsSync(origen)) return undefined;
    if (!app.isPackaged) return origen;

    const destino = path.join(app.getPath('userData'), 'icon.ico');
    fs.writeFileSync(destino, fs.readFileSync(origen));
    return destino;
  } catch (err) {
    registrarError('icono', err);
    return undefined;
  }
}

function createWindow() {
  const icono = rutaIcono();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    icon: icono,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Le pedimos a Windows ese ícono para el botón de la barra de tareas
  if (process.platform === 'win32' && icono) {
    try {
      mainWindow.setAppDetails({
        appId: APP_ID,
        appIconPath: icono,
        appIconIndex: 0,
      });
    } catch (err) {
      registrarError('setAppDetails', err);
    }
  }

  // Sin menú de ventana, los atajos de desarrollo se manejan a mano (solo en desarrollo):
  // Ctrl+R recarga la app y Ctrl+Shift+I abre las herramientas de desarrollo.
  if (!app.isPackaged) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || !input.control) return;
      const tecla = String(input.key).toLowerCase();
      if (tecla === 'r' && !input.shift) {
        mainWindow.webContents.reload();
        event.preventDefault();
      } else if (tecla === 'i' && input.shift) {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.on('render-process-gone', (e, detalles) => {
    registrarError('render-process-gone', JSON.stringify(detalles));
  });

  mainWindow.webContents.on('did-fail-load', (e, codigo, descripcion, url) => {
    registrarError('did-fail-load', `${codigo} ${descripcion} (${url})`);
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function mostrarNotificacionesInicio() {
  const stockBajo = db.productosStockBajo();
  const porVencer = db.productosPorVencer({ dias: 3 });

  if (stockBajo.length > 0) {
    new Notification({
      title: 'Stock bajo',
      body: stockBajo.length === 1
        ? `${stockBajo[0].nombre} tiene poco stock.`
        : `${stockBajo.length} productos tienen poco stock.`,
    }).show();
  }

  if (porVencer.length > 0) {
    new Notification({
      title: 'Productos por vencer',
      body: porVencer.length === 1
        ? `${porVencer[0].nombre} vence pronto.`
        : `${porVencer.length} productos vencen en los próximos días.`,
    }).show();
  }
}

app.whenReady().then(async () => {
  try {
    await db.init();
  } catch (err) {
    registrarError('db.init', err);
    dialog.showErrorBox(
      'Mercantil+',
      'No se pudo abrir la base de datos. Tus datos no se borraron.\n\nEnviá el archivo errores.log de la carpeta de datos de la app para poder ayudarte.'
    );
    app.quit();
    return;
  }

  // Sin barra de menú: un punto de venta no la necesita y además libera F10 y F11 para la app
  Menu.setApplicationMenu(null);
  createWindow();

  // Backup automático, en segundo plano, sin interrumpir el arranque
  try {
    db.backupAutomaticoSiCorresponde();
  } catch (err) {
    console.error('Error en backup automático:', err);
    registrarError('backup automático', err);
  }

  // Notificaciones de escritorio al abrir, con un pequeño delay
  setTimeout(() => {
    try {
      mostrarNotificacionesInicio();
    } catch (err) {
      console.error('Error mostrando notificaciones:', err);
      registrarError('notificaciones', err);
    }
  }, 2000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  db.save();
  if (process.platform !== 'darwin') app.quit();
});

function envolver(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      return { success: false, error: err.message };
    }
  };
}

// --- CONFIG ---
ipcMain.handle('config:obtener', (e, clave) => db.obtenerConfig(clave));
ipcMain.handle('config:guardar', envolver((e, { clave, valor }) => db.guardarConfig(clave, valor)));

// --- USUARIOS ---
ipcMain.handle('usuarios:hay', () => db.hayUsuarios());
ipcMain.handle('usuarios:listar', () => db.listarUsuarios());
ipcMain.handle('usuarios:crear', envolver((e, u) => db.crearUsuario(u)));
ipcMain.handle('usuarios:actualizar', envolver((e, u) => db.actualizarUsuario(u)));
ipcMain.handle('usuarios:eliminar', envolver((e, id) => db.eliminarUsuario(id)));
ipcMain.handle('usuarios:validarPin', (e, data) => db.validarPin(data));

// --- PRODUCTOS ---
ipcMain.handle('productos:listar', () => db.listarProductos());
ipcMain.handle('productos:categorias', () => db.listarCategorias());
ipcMain.handle('productos:buscarPorCodigo', (e, codigo) => db.buscarProductoPorCodigo(codigo));
ipcMain.handle('productos:crear', envolver((e, producto) => db.crearProducto(producto)));
ipcMain.handle('productos:actualizar', envolver((e, producto) => db.actualizarProducto(producto)));
ipcMain.handle('productos:eliminar', envolver((e, id) => db.eliminarProducto(id)));
ipcMain.handle('productos:actualizarPreciosPorcentaje', envolver((e, data) => db.actualizarPreciosPorPorcentaje(data)));
ipcMain.handle('productos:porVencer', (e, params) => db.productosPorVencer(params));
ipcMain.handle('productos:pesoPorImporte', envolver((e, data) => db.calcularPesoPorImporte(data)));

// --- STOCK ---
ipcMain.handle('stock:ajustar', envolver((e, data) => db.ajustarStock(data)));
ipcMain.handle('stock:bajo', () => db.productosStockBajo());

// --- CLIENTES / CUENTA CORRIENTE ---
ipcMain.handle('clientes:listar', (e, params) => db.listarClientes(params || {}));
ipcMain.handle('clientes:obtener', (e, id) => db.obtenerCliente(id));
ipcMain.handle('clientes:crear', envolver((e, data) => db.crearCliente(data)));
ipcMain.handle('clientes:actualizar', envolver((e, data) => db.actualizarCliente(data)));
ipcMain.handle('clientes:eliminar', envolver((e, id) => db.eliminarCliente(id)));
ipcMain.handle('clientes:estadoCuenta', envolver((e, id) => db.estadoCuenta(id)));
ipcMain.handle('clientes:registrarPago', envolver((e, data) => db.registrarPagoCliente(data)));
ipcMain.handle('clientes:saldos', () => db.reporteSaldos());

// --- PROMOCIONES ---
ipcMain.handle('promociones:listar', () => db.listarPromociones());
ipcMain.handle('promociones:vigentes', () => db.promocionesVigentes());
ipcMain.handle('promociones:crear', envolver((e, data) => db.crearPromocion(data)));
ipcMain.handle('promociones:actualizar', envolver((e, data) => db.actualizarPromocion(data)));
ipcMain.handle('promociones:estado', envolver((e, data) => db.cambiarEstadoPromocion(data)));
ipcMain.handle('promociones:eliminar', envolver((e, id) => db.eliminarPromocion(id)));
ipcMain.handle('promociones:calcular', envolver((e, data) => db.calcularDescuentosCarrito(data)));

// --- VENTAS ---
ipcMain.handle('ventas:crear', envolver((e, data) => db.crearVenta(data)));
ipcMain.handle('ventas:listar', (e, rango) => db.listarVentas(rango));
ipcMain.handle('ventas:detalle', (e, ventaId) => db.detalleVenta(ventaId));

// --- CAJA ---
ipcMain.handle('caja:actual', () => db.cajaActual());
ipcMain.handle('caja:ultimoCierre', () => db.ultimoCierre());
ipcMain.handle('caja:abrir', envolver((e, data) => db.abrirCaja(data)));
ipcMain.handle('caja:resumen', envolver((e, params) => db.resumenCaja(params || {})));
ipcMain.handle('caja:movimiento', envolver((e, data) => db.registrarMovimientoCaja(data)));
ipcMain.handle('caja:movimientos', (e, cajaId) => db.listarMovimientosCaja(cajaId));
ipcMain.handle('caja:cerrar', envolver((e, data) => db.cerrarCaja(data)));
ipcMain.handle('caja:cierres', (e, params) => db.listarCierres(params || {}));

// --- REPORTES ---
ipcMain.handle('reportes:resumen', (e, rango) => db.resumenVentas(rango));
ipcMain.handle('reportes:masVendidos', (e, params) => db.productosMasVendidos(params));
ipcMain.handle('reportes:porDia', (e, rango) => db.ventasPorDia(rango));
ipcMain.handle('reportes:comparar', (e, params) => db.compararPeriodos(params));

// --- PROVEEDORES Y COMPRAS ---
ipcMain.handle('proveedores:listar', () => db.listarProveedores());
ipcMain.handle('proveedores:crear', envolver((e, p) => db.crearProveedor(p)));
ipcMain.handle('proveedores:eliminar', envolver((e, id) => db.eliminarProveedor(id)));
ipcMain.handle('compras:registrar', envolver((e, data) => db.registrarCompra(data)));
ipcMain.handle('compras:listar', (e, rango) => db.listarCompras(rango));
ipcMain.handle('compras:detalle', (e, compraId) => db.detalleCompra(compraId));

// --- BACKUP ---
ipcMain.handle('backup:exportar', async () => {
  try {
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Guardar backup',
      defaultPath: `backup-pdv-${new Date().toISOString().slice(0, 10)}.sqlite`,
    });
    if (canceled || !filePath) return { success: false };
    return db.exportarDB(filePath);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('backup:importar', async () => {
  try {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Elegir backup a restaurar',
      properties: ['openFile'],
      filters: [{ name: 'SQLite DB', extensions: ['sqlite'] }],
    });
    if (canceled || !filePaths[0]) return { success: false };
    return db.importarDB(filePaths[0]);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- EXPORTAR CSV ---
ipcMain.handle('export:ventasCSV', async (e, rango) => {
  try {
    const csv = db.exportarVentasCSV(rango);
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Exportar ventas a CSV',
      defaultPath: `ventas-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { success: false };
    fs.writeFileSync(filePath, '\uFEFF' + csv, 'utf8'); // BOM para que Excel lea bien los acentos
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('export:productosCSV', async () => {
  try {
    const csv = db.exportarProductosCSV();
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Exportar productos a CSV',
      defaultPath: `productos-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { success: false };
    fs.writeFileSync(filePath, '\uFEFF' + csv, 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});