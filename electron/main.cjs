const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const db = require('./db/database.cjs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(async () => {
  await db.init();
  createWindow();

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

// --- STOCK ---
ipcMain.handle('stock:ajustar', envolver((e, data) => db.ajustarStock(data)));
ipcMain.handle('stock:bajo', () => db.productosStockBajo());

// --- VENTAS ---
ipcMain.handle('ventas:crear', envolver((e, data) => db.crearVenta(data)));
ipcMain.handle('ventas:listar', (e, rango) => db.listarVentas(rango));
ipcMain.handle('ventas:detalle', (e, ventaId) => db.detalleVenta(ventaId));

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