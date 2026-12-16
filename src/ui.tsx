import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export const Icon = {
  today: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="6" width="20" height="18" rx="4" />
      <path d="M4 11h20M9.5 3.5v4M18.5 3.5v4" />
      <path d="M10 17.5l2.6 2.5 5.4-5.5" />
    </svg>
  ),
  history: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.5 14a9.5 9.5 0 1 0 2.8-6.7" />
      <path d="M4 4.5v4.5h4.5" />
      <path d="M14 9v5.5l3.5 2" />
    </svg>
  ),
  progress: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 23.5h20" />
      <path d="M5 18l6-6 4.5 4 7.5-8.5" />
      <path d="M17.5 7.5H23V13" />
    </svg>
  ),
  health: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M14 23s-9.5-5.6-9.5-11.8C4.5 8.2 6.8 6 9.6 6c1.9 0 3.5 1 4.4 2.6C14.9 7 16.5 6 18.4 6c2.8 0 5.1 2.2 5.1 5.2C23.5 17.4 14 23 14 23z" />
    </svg>
  ),
  settings: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 8h12M20 8h4M4 14h4M12 14h12M4 20h10M18 20h6" />
      <circle cx="18" cy="8" r="2" />
      <circle cx="10" cy="14" r="2" />
      <circle cx="16" cy="20" r="2" />
    </svg>
  ),
  check: () => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  ),
  back: () => (
    <svg viewBox="0 0 12 20" width="12" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 2L2 10l8 8" />
    </svg>
  ),
  figure: () => (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 14h3M22 14h3M6 10v8M22 10v8M8.5 11.5v5M19.5 11.5v5M8.5 14h11" />
    </svg>
  ),
};

/** Barra de navegación con título grande que se encoge al hacer scroll. */
export function Page(props: {
  title: string;
  subtitle?: string;
  back?: { label: string; onClick: () => void };
  right?: ComponentChildren;
  children: ComponentChildren;
  noTabs?: boolean;
  compact?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (props.compact ? 4 : 44));
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [props.compact]);
  return (
    <div class={`screen${props.noTabs ? ' no-tabs' : ''}`}>
      <header class={`navbar${scrolled ? ' scrolled' : ''}${props.compact ? ' always' : ''}`}>
        <div class="left">
          {props.back && (
            <button class="nav-btn" onClick={props.back.onClick} aria-label={`Volver a ${props.back.label}`}>
              <Icon.back /> <span style={{ marginLeft: '4px' }}>{props.back.label}</span>
            </button>
          )}
        </div>
        <div class="small-title">{props.title}</div>
        <div class="right">{props.right}</div>
      </header>
      {!props.compact && <h1 class="large-title">{props.title}</h1>}
      {props.subtitle && <p class="subtitle">{props.subtitle}</p>}
      {props.children}
    </div>
  );
}

export function Group(props: { header?: string; footer?: ComponentChildren; children: ComponentChildren; plain?: boolean }) {
  return (
    <section class="group">
      {props.header && <h2 class="group-h">{props.header}</h2>}
      {props.plain ? props.children : <div class="card">{props.children}</div>}
      {props.footer && <div class="group-f">{props.footer}</div>}
    </section>
  );
}

export function Row(props: {
  label: ComponentChildren;
  sub?: ComponentChildren;
  value?: ComponentChildren;
  onClick?: () => void;
  chevron?: boolean;
  lead?: ComponentChildren;
  danger?: boolean;
  accent?: boolean;
}) {
  const body = (
    <>
      {props.lead}
      <span class={`grow${props.danger ? ' danger' : ''}${props.accent ? ' accent' : ''}`}>
        {props.label}
        {props.sub && <span class="sub">{props.sub}</span>}
      </span>
      {props.value != null && <span class="val">{props.value}</span>}
      {(props.chevron ?? !!props.onClick) && !props.danger && !props.accent && <span class="chev">›</span>}
    </>
  );
  return props.onClick ? (
    <button class="row" onClick={props.onClick}>
      {body}
    </button>
  ) : (
    <div class="row">{body}</div>
  );
}

export function Sheet(props: { title: string; onClose: () => void; children: ComponentChildren; action?: ComponentChildren }) {
  useEffect(() => {
    const y = window.scrollY;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      window.scrollTo(0, y);
    };
  }, []);
  return (
    <>
      <div class="backdrop" onClick={props.onClose} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={props.title}>
        <div class="grabber" />
        <div class="sheet-head">
          <div>{props.action}</div>
          <div class="title">{props.title}</div>
          <div style={{ justifySelf: 'end' }}>
            <button class="nav-btn bold" onClick={props.onClose}>
              Listo
            </button>
          </div>
        </div>
        {props.children}
      </div>
    </>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="segmented" role="tablist">
      {props.options.map((o) => (
        <button role="tab" aria-selected={o.value === props.value} class={o.value === props.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Dibujo del ejercicio: alterna la posición inicial y final como una animación simple. */
export function Art(props: { img: string[]; size?: 'sm' | 'lg'; alt: string; animate?: boolean }) {
  const frames = props.img.flatMap((id) => [`img/ex/${id}-a.webp`, `img/ex/${id}-b.webp`]);
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (frames.length < 2 || props.animate === false) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % frames.length), 1300);
    return () => window.clearInterval(t);
  }, [frames.length, props.animate]);
  if (!frames.length) {
    return (
      <div class={`art empty${props.size === 'lg' ? ' lg' : ''}`} aria-hidden="true">
        <Icon.figure />
      </div>
    );
  }
  return (
    <div class={`art${props.size === 'lg' ? ' lg' : ''}`} ref={ref} role="img" aria-label={props.alt}>
      {frames.map((src, n) => (
        <img src={src} alt="" loading="lazy" decoding="async" style={{ opacity: n === i ? 1 : 0 }} />
      ))}
    </div>
  );
}

let toastTimer = 0;
export function showToast(text: string) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = 'block';
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (el) el.style.display = 'none';
  }, 2600);
}
