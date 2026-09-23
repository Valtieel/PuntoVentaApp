import { useState, useRef, useEffect } from 'react';
import './Dropdown.css';

function Dropdown({ opciones, valor, onChange, placeholder = 'Seleccionar...' }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClickAfuera = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickAfuera);
    return () => document.removeEventListener('mousedown', handleClickAfuera);
  }, []);

  const opcionActual = opciones.find((o) => o.value === valor);
  const label = opcionActual ? opcionActual.label : placeholder;

  const elegir = (op) => {
    onChange(op.value);
    setAbierto(false);
  };

  return (
    <div className="dropdown-root" ref={ref}>
      <button
        type="button"
        className={`dropdown-trigger ${abierto ? 'open' : ''}`}
        onClick={() => setAbierto((a) => !a)}
      >
        <span>{label}</span>
        <span className="dropdown-arrow">▾</span>
      </button>
      {abierto && (
        <div className="dropdown-menu">
          {opciones.map((op) => (
            <button
              type="button"
              key={op.value}
              className={`dropdown-item ${op.value === valor ? 'selected' : ''}`}
              onClick={() => elegir(op)}
            >
              {op.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default Dropdown;