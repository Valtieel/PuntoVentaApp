import './Modal.css';

function Modal({ abierto, titulo, onCerrar, children, ancho = 640 }) {
  if (!abierto) return null;

  // Cierra solo si el mouse se APRETÓ sobre el fondo oscuro.
  // Así, seleccionar texto y soltar afuera del cuadro no cierra la ventana.
  const cerrarSiEsFondo = (e) => {
    if (e.target === e.currentTarget) onCerrar();
  };

  return (
    <div className="modal-overlay" onMouseDown={cerrarSiEsFondo}>
      <div className="modal-box" style={{ width: ancho }}>
        <div className="modal-header">
          <span className="modal-title">{titulo}</span>
          <button className="modal-close" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default Modal;