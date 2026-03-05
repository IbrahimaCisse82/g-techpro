import React, { useState, useEffect } from 'react';
import { registerToastSetter, unregisterToastSetter, getToasts, type ToastItem } from '@/lib/toast';

const Toasts: React.FC = () => {
  const [ts, setTs] = useState<ToastItem[]>([]);

  useEffect(() => {
    registerToastSetter(setTs);
    setTs(getToasts());
    return () => unregisterToastSetter();
  }, []);

  return (
    <div className="toast-container">
      {ts.map(t => (
        <div key={t.id} className={`toast toast-${t.type}`}>{t.msg}</div>
      ))}
    </div>
  );
};

export default Toasts;
