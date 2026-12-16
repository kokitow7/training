import { useEffect, useState } from 'preact/hooks';
import { parseNum } from './lib/calc';

const toText = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));

/** Campo numérico que acepta coma decimal sin perderla mientras se escribe. */
export function NumField(props: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  integer?: boolean;
  label: string;
  class?: string;
}) {
  const [text, setText] = useState(toText(props.value));
  useEffect(() => {
    if (parseNum(text) !== props.value) setText(toText(props.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value]);
  return (
    <input
      class={props.class}
      type="text"
      inputMode={props.integer ? 'numeric' : 'decimal'}
      enterKeyHint="done"
      autocomplete="off"
      aria-label={props.label}
      placeholder={props.placeholder}
      value={text}
      onFocus={(e) => (e.currentTarget as HTMLInputElement).select()}
      onInput={(e) => {
        const t = (e.currentTarget as HTMLInputElement).value;
        setText(t);
        if (t.trim() === '') props.onChange(null);
        else {
          const n = parseNum(t);
          if (n != null && n >= 0) props.onChange(props.integer ? Math.round(n) : n);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
      }}
    />
  );
}

export const RPE_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export function RpeSelect(props: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <select
      aria-label={props.label}
      value={props.value == null ? '' : String(props.value)}
      onChange={(e) => {
        const v = (e.currentTarget as HTMLSelectElement).value;
        props.onChange(v === '' ? null : Number(v));
      }}
    >
      <option value="">–</option>
      {RPE_OPTIONS.map((r) => (
        <option value={String(r)}>{String(r).replace('.', ',')}</option>
      ))}
    </select>
  );
}
