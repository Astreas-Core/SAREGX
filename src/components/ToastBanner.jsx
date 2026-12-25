import { createPortal } from 'react-dom';
import { usePlayer } from '../contexts/PlayerContext';

export default function ToastBanner() {
  const { toast } = usePlayer();
  if (!toast) return null;

  return createPortal(
    <div
      key={toast.id}
      style={{
        position: 'fixed',
        top: '20px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 20000,
        pointerEvents: 'none',
        background: 'var(--dock-surface)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        border: '1px solid var(--glass-border)',
        borderRadius: '999px',
        padding: '10px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        color: 'var(--text)',
        fontSize: '0.88rem',
        fontWeight: 600,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.52)',
        animation: 'toastEnter 0.34s var(--spring-bounce) both',
        maxWidth: 'calc(100vw - 32px)',
      }}
    >
      <span
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: 'var(--primary)',
          boxShadow: '0 0 10px var(--primary)',
          flexShrink: 0,
        }}
      />
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {toast.message}
      </span>
    </div>,
    document.body
  );
}
