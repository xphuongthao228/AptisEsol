import { ReactNode, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function RapidDrawer({ titleId, onClose, busy, children }: {
  titleId: string; onClose: () => void; busy: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return createPortal(<dialog ref={ref} className="rapid-overlay" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="rapid-drawer card">{children}</div>
  </dialog>, document.body);
}
