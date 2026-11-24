import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function Autocomplete({ kind, value, onChange, placeholder, disabled }) {
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || !value.trim()) return;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/catalog/options', { params: { kind, q: value.trim() } });
        setOptions(data.options);
      } catch {
        setOptions([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [value, kind, open]);

  const shown = open && value.trim() ? options : [];

  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
      <input
        style={{ width: '100%' }}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {shown.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 10,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            maxHeight: 200,
            overflowY: 'auto',
          }}
        >
          {shown.map((o) => (
            <div
              key={o._id}
              onMouseDown={() => {
                onChange(o.name);
                setOpen(false);
              }}
              style={{ padding: '8px 10px', cursor: 'pointer' }}
            >
              {o.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
