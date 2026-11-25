import { createContext, useCallback, useContext, useRef, useState } from 'react';

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const [text, setText] = useState('');
  const resolver = useRef(null);

  const open = useCallback(
    (config) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setText('');
        setDlg(config);
      }),
    []
  );

  const finish = (value) => {
    if (resolver.current) resolver.current(value);
    resolver.current = null;
    setDlg(null);
  };

  const confirm = useCallback(
    (message, opts = {}) => open({ kind: 'confirm', message, ...opts }),
    [open]
  );
  const prompt = useCallback(
    (message, opts = {}) => open({ kind: 'prompt', message, ...opts }),
    [open]
  );

  const isPrompt = dlg?.kind === 'prompt';
  const canOk = !isPrompt || text.trim().length > 0;

  const onOk = () => {
    if (!canOk) return;
    finish(isPrompt ? text.trim() : true);
  };
  const onCancel = () => finish(isPrompt ? null : false);

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {dlg && (
        <div className="dlg-overlay" onClick={onCancel}>
          <div className="dlg-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="dlg-title">{dlg.title || (isPrompt ? 'Enter details' : 'Please confirm')}</h3>
            <p className="dlg-msg">{dlg.message}</p>

            {isPrompt && (
              <input
                autoFocus
                className="dlg-input"
                type={dlg.inputType || 'text'}
                placeholder={dlg.placeholder || ''}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onOk()}
              />
            )}

            <div className="dlg-actions">
              <button onClick={onCancel}>Cancel</button>
              <button
                onClick={onOk}
                disabled={!canOk}
                className={dlg.danger ? 'dlg-ok danger' : 'dlg-ok'}
              >
                {dlg.okText || 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useDialog = () => useContext(DialogContext);