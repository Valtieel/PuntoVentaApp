import './Toast.css';

function Toast({ mensaje, tipo = 'error', onCerrar }) {
  if (!mensaje) return null;

  return (
    <div className={`toast toast-${tipo}`}>
      <span>{mensaje}</span>
      <button onClick={onCerrar} aria-label="Cerrar">×</button>
    </div>
  );
}

export default Toast;