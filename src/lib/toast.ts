type ToastType = 'success' | 'error' | 'info';
interface ToastItem { id: string; msg: string; type: ToastType; }

let _toasts: ToastItem[] = [];
let _setToasts: React.Dispatch<React.SetStateAction<ToastItem[]>> | null = null;

export const registerToastSetter = (setter: typeof _setToasts) => { _setToasts = setter; };
export const unregisterToastSetter = () => { _setToasts = null; };
export const getToasts = () => _toasts;

export const toast = {
  show: (msg: string, type: ToastType = 'info') => {
    const t: ToastItem = { id: Date.now() + '_' + Math.random(), msg, type };
    _toasts = [..._toasts, t];
    if (_setToasts) _setToasts([..._toasts]);
    setTimeout(() => {
      _toasts = _toasts.filter(x => x.id !== t.id);
      if (_setToasts) _setToasts([..._toasts]);
    }, 3500);
  },
  success: (m: string) => toast.show(m, 'success'),
  error: (m: string) => toast.show(m, 'error'),
  info: (m: string) => toast.show(m, 'info'),
};

export type { ToastItem };
