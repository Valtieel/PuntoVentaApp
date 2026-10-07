import './ConfirmDialog.css';

function ConfirmDialog({ abierto, titulo, mensaje, onConfirmar, onCancelar }) {
  if (!abierto) return null;

  const cancelarSiEsFondo = (e) => {
    if (e.target === e.currentTarget) onCancelar();
  };

  return (
    <div className="confirm-overlay" onMouseDown={cancelarSiEsFondo}>
      <div className="confirm-box">
        {titulo && <h3 className="confirm-title">{titulo}</h3>}
        <p className="confirm-msg">{mensaje}</p>
        <div className="confirm-actions">
          <button className="confirm-btn-cancel" onClick={onCancelar}>
            Cancelar
          </button>
          <button className="confirm-btn-ok" onClick={onConfirmar}>
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;