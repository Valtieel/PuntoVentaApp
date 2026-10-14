import { useState, useEffect, useCallback } from 'react';
import SetupInicial from './components/SetupInicial';
import Login from './components/Login';
import AperturaCaja from './components/AperturaCaja';
import Sidebar from './components/Sidebar';
import PuntoDeVenta from './components/PuntoDeVenta';
import Caja from './components/Caja';
import Clientes from './components/Clientes';
import Stock from './components/Stock';
import Productos from './components/Productos';
import Promociones from './components/Promociones';
import Proveedores from './components/Proveedores';
import Reportes from './components/Reportes';
import Historial from './components/Historial';
import Config from './components/Config';
import { aplicarTamano } from './utils/tamano';
import './App.css';

const ATAJOS = {
  F1: 'venta',
  F3: 'caja',
  F4: 'clientes',
  F5: 'stock',
  F6: 'productos',
  F7: 'promociones',
  F8: 'proveedores',
  F9: 'reportes',
  F10: 'historial',
  F11: 'config',
};

const PANTALLAS_PARA_TODOS = ['venta', 'caja', 'clientes', 'stock'];

function App() {
  const [cargandoInicio, setCargandoInicio] = useState(true);
  const [necesitaSetup, setNecesitaSetup] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [pantalla, setPantalla] = useState('venta');
  const [sesionDesde, setSesionDesde] = useState(null);
  // undefined = cargando, null = no hay caja abierta, objeto = caja abierta
  const [caja, setCaja] = useState(undefined);

  useEffect(() => {
    window.api.usuarios.hay().then((hay) => {
      setNecesitaSetup(!hay);
      setCargandoInicio(false);
    });
  }, []);

  // Tamaño de letra elegido en Configuración (se aplica desde el arranque, también en el login)
  useEffect(() => {
    window.api.config.obtener('tamano_letra').then((v) => aplicarTamano(v));
  }, []);

  const recargarCaja = useCallback(() => {
    return window.api.caja.actual().then((c) => {
      setCaja(c);
      // Al abrir una caja nueva volvemos al punto de venta
      if (!c) setPantalla('venta');
    });
  }, []);

  const handleSetupCompletado = () => {
    setNecesitaSetup(false);
  };

  const handleLogin = (u) => {
    setUsuario(u);
    setSesionDesde(new Date());
    recargarCaja();
  };

  const cerrarSesion = () => {
    setUsuario(null);
    setSesionDesde(null);
    setCaja(undefined);
    setPantalla('venta');
  };

  const esDueño = usuario?.rol === 'dueño';

  useEffect(() => {
    if (!usuario) return;

    const handleKey = (e) => {
      const destino = ATAJOS[e.key];
      if (!destino) return;
      if (!PANTALLAS_PARA_TODOS.includes(destino) && !esDueño) return;
      e.preventDefault();
      setPantalla(destino);
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [usuario, esDueño]);

  if (cargandoInicio) {
    return null;
  }

  if (necesitaSetup) {
    return <SetupInicial onCompletado={handleSetupCompletado} />;
  }

  if (!usuario) {
    return <Login onLogin={handleLogin} />;
  }

  // Esperando saber si hay caja abierta
  if (caja === undefined) {
    return null;
  }

  // Sin caja abierta, o quedó una de un día anterior sin cerrar
  if (!caja || caja.de_dia_anterior) {
    return (
      <AperturaCaja
        usuario={usuario}
        cajaPrevia={caja || null}
        onListo={recargarCaja}
        onCambiarUsuario={cerrarSesion}
      />
    );
  }

  return (
    <div className="app-root">
      <Sidebar
        pantallaActiva={pantalla}
        onCambiarPantalla={setPantalla}
        usuario={usuario}
        esDueño={esDueño}
        onCerrarSesion={cerrarSesion}
        sesionDesde={sesionDesde}
        caja={caja}
      />
      <div className="app-content">
        {pantalla === 'venta' && <PuntoDeVenta usuario={usuario} />}
        {pantalla === 'caja' && (
          <Caja usuario={usuario} esDueño={esDueño} onCajaCambiada={recargarCaja} />
        )}
        {pantalla === 'clientes' && <Clientes usuario={usuario} />}
        {pantalla === 'stock' && <Stock />}
        {pantalla === 'productos' && esDueño && <Productos />}
        {pantalla === 'promociones' && esDueño && <Promociones />}
        {pantalla === 'proveedores' && esDueño && <Proveedores />}
        {pantalla === 'reportes' && esDueño && <Reportes />}
        {pantalla === 'historial' && esDueño && <Historial />}
        {pantalla === 'config' && esDueño && <Config />}
      </div>
    </div>
  );
}

export default App;