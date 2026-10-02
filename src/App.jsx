import { useState, useEffect } from 'react';
import SetupInicial from './components/SetupInicial';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import PuntoDeVenta from './components/PuntoDeVenta';
import Stock from './components/Stock';
import Productos from './components/Productos';
import Proveedores from './components/Proveedores';
import Reportes from './components/Reportes';
import Historial from './components/Historial';
import Config from './components/Config';
import './App.css';

const ATAJOS = {
  F1: 'venta',
  F3: 'stock',
  F4: 'productos',
  F5: 'proveedores',
  F6: 'reportes',
  F7: 'historial',
  F8: 'config',
};

function App() {
  const [cargandoInicio, setCargandoInicio] = useState(true);
  const [necesitaSetup, setNecesitaSetup] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [pantalla, setPantalla] = useState('venta');
  const [sesionDesde, setSesionDesde] = useState(null);

  useEffect(() => {
    window.api.usuarios.hay().then((hay) => {
      setNecesitaSetup(!hay);
      setCargandoInicio(false);
    });
  }, []);

  const handleSetupCompletado = () => {
    setNecesitaSetup(false);
  };

  const handleLogin = (u) => {
    setUsuario(u);
    setSesionDesde(new Date());
  };

  const cerrarSesion = () => {
    setUsuario(null);
    setSesionDesde(null);
    setPantalla('venta');
  };

  const esDueño = usuario?.rol === 'dueño';

  useEffect(() => {
    if (!usuario) return;

    const handleKey = (e) => {
      const destino = ATAJOS[e.key];
      if (!destino) return;
      if (destino !== 'venta' && destino !== 'stock' && !esDueño) return;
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

  return (
    <div className="app-root">
      <Sidebar
        pantallaActiva={pantalla}
        onCambiarPantalla={setPantalla}
        usuario={usuario}
        esDueño={esDueño}
        onCerrarSesion={cerrarSesion}
        sesionDesde={sesionDesde}
      />
      <div className="app-content">
        {pantalla === 'venta' && <PuntoDeVenta usuario={usuario} />}
        {pantalla === 'stock' && <Stock />}
        {pantalla === 'productos' && esDueño && <Productos />}
        {pantalla === 'proveedores' && esDueño && <Proveedores />}
        {pantalla === 'reportes' && esDueño && <Reportes />}
        {pantalla === 'historial' && esDueño && <Historial />}
        {pantalla === 'config' && esDueño && <Config />}
      </div>
    </div>
  );
}

export default App;