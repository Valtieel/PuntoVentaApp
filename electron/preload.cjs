const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('api', {
  ventana: {
    setZoom: (factor) => {
      try {
        webFrame.setZoomFactor(Number(factor) || 1);
      } catch (e) {
        // Si no se puede, la app queda en el tamaño normal
      }
    },
  },
  config: {
    obtener: (clave) => ipcRenderer.invoke('config:obtener', clave),
    guardar: (clave, valor) => ipcRenderer.invoke('config:guardar', { clave, valor }),
  },
  usuarios: {
    hay: () => ipcRenderer.invoke('usuarios:hay'),
    listar: () => ipcRenderer.invoke('usuarios:listar'),
    crear: (u) => ipcRenderer.invoke('usuarios:crear', u),
    actualizar: (u) => ipcRenderer.invoke('usuarios:actualizar', u),
    eliminar: (id) => ipcRenderer.invoke('usuarios:eliminar', id),
    validarPin: (data) => ipcRenderer.invoke('usuarios:validarPin', data),
  },
  productos: {
    listar: () => ipcRenderer.invoke('productos:listar'),
    categorias: () => ipcRenderer.invoke('productos:categorias'),
    buscarPorCodigo: (codigo) => ipcRenderer.invoke('productos:buscarPorCodigo', codigo),
    crear: (producto) => ipcRenderer.invoke('productos:crear', producto),
    actualizar: (producto) => ipcRenderer.invoke('productos:actualizar', producto),
    eliminar: (id) => ipcRenderer.invoke('productos:eliminar', id),
    actualizarPreciosPorcentaje: (data) => ipcRenderer.invoke('productos:actualizarPreciosPorcentaje', data),
    porVencer: (params) => ipcRenderer.invoke('productos:porVencer', params),
    pesoPorImporte: (data) => ipcRenderer.invoke('productos:pesoPorImporte', data),
  },
  stock: {
    ajustar: (data) => ipcRenderer.invoke('stock:ajustar', data),
    bajo: () => ipcRenderer.invoke('stock:bajo'),
  },
  clientes: {
    listar: (params) => ipcRenderer.invoke('clientes:listar', params),
    obtener: (id) => ipcRenderer.invoke('clientes:obtener', id),
    crear: (data) => ipcRenderer.invoke('clientes:crear', data),
    actualizar: (data) => ipcRenderer.invoke('clientes:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('clientes:eliminar', id),
    estadoCuenta: (id) => ipcRenderer.invoke('clientes:estadoCuenta', id),
    registrarPago: (data) => ipcRenderer.invoke('clientes:registrarPago', data),
    saldos: () => ipcRenderer.invoke('clientes:saldos'),
  },
  promociones: {
    listar: () => ipcRenderer.invoke('promociones:listar'),
    vigentes: () => ipcRenderer.invoke('promociones:vigentes'),
    crear: (data) => ipcRenderer.invoke('promociones:crear', data),
    actualizar: (data) => ipcRenderer.invoke('promociones:actualizar', data),
    cambiarEstado: (id, activa) => ipcRenderer.invoke('promociones:estado', { id, activa }),
    eliminar: (id) => ipcRenderer.invoke('promociones:eliminar', id),
    calcular: (data) => ipcRenderer.invoke('promociones:calcular', data),
  },
  ventas: {
    crear: (data) => ipcRenderer.invoke('ventas:crear', data),
    listar: (rango) => ipcRenderer.invoke('ventas:listar', rango),
    detalle: (ventaId) => ipcRenderer.invoke('ventas:detalle', ventaId),
  },
  caja: {
    actual: () => ipcRenderer.invoke('caja:actual'),
    ultimoCierre: () => ipcRenderer.invoke('caja:ultimoCierre'),
    abrir: (data) => ipcRenderer.invoke('caja:abrir', data),
    resumen: (params) => ipcRenderer.invoke('caja:resumen', params),
    movimiento: (data) => ipcRenderer.invoke('caja:movimiento', data),
    movimientos: (cajaId) => ipcRenderer.invoke('caja:movimientos', cajaId),
    cerrar: (data) => ipcRenderer.invoke('caja:cerrar', data),
    cierres: (params) => ipcRenderer.invoke('caja:cierres', params),
  },
  reportes: {
    resumen: (rango) => ipcRenderer.invoke('reportes:resumen', rango),
    masVendidos: (params) => ipcRenderer.invoke('reportes:masVendidos', params),
    porDia: (rango) => ipcRenderer.invoke('reportes:porDia', rango),
    comparar: (params) => ipcRenderer.invoke('reportes:comparar', params),
  },
  proveedores: {
    listar: () => ipcRenderer.invoke('proveedores:listar'),
    crear: (p) => ipcRenderer.invoke('proveedores:crear', p),
    eliminar: (id) => ipcRenderer.invoke('proveedores:eliminar', id),
  },
  compras: {
    registrar: (data) => ipcRenderer.invoke('compras:registrar', data),
    listar: (rango) => ipcRenderer.invoke('compras:listar', rango),
    detalle: (compraId) => ipcRenderer.invoke('compras:detalle', compraId),
  },
  backup: {
    exportar: () => ipcRenderer.invoke('backup:exportar'),
    importar: () => ipcRenderer.invoke('backup:importar'),
  },
  exportar: {
    ventasCSV: (rango) => ipcRenderer.invoke('export:ventasCSV', rango),
    productosCSV: () => ipcRenderer.invoke('export:productosCSV'),
  },
});