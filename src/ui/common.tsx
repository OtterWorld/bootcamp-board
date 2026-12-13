import { useEffect, useRef, useState, type ReactNode } from 'react';
import { areaText, LANGS, setLang, t, useLang, type Lang } from '../i18n';
import { AREAS, SKILLS, skillName } from '../library/skills';
import { MAX, NAMES, PIDS } from '../model/constants';
import { splitLinks } from '../model/text';
import type { Owner } from '../model/types';
import { colorOf } from './ctx';

/** A native modal dialog: Escape and the backdrop close it, focus stays inside. */
export function Modal({ id, open, onClose, title, children }: {
  id: string; open: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog id={id} ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open ? children : null}
    </dialog>
  );
}

export function Warn({ id, msg }: { id?: string; msg: string }) {
  return <p id={id} className={'warn' + (msg ? ' on' : '')} role="alert">{msg}</p>;
}

/** Text input or textarea with a live character counter. */
export function Field({ label, id, value, onChange, max, multi, rows, placeholder, autoFocus, type, required }: {
  label: string; id: string; value: string; onChange: (v: string) => void; max: number; multi?: boolean;
  rows?: number; placeholder?: string; autoFocus?: boolean; type?: string; required?: boolean;
}) {
  const hot = value.length >= max * 0.9;
  return (
    <label>
      {label}
      {multi
        ? <textarea id={id} value={value} maxLength={max} rows={rows ?? 3} placeholder={placeholder} autoFocus={autoFocus}
          onChange={e => onChange(e.target.value)} />
        : <input id={id} type={type ?? 'text'} value={value} maxLength={max} placeholder={placeholder} autoFocus={autoFocus}
          required={required} autoComplete="off" onChange={e => onChange(e.target.value)} />}
      <span className={'cnt' + (hot ? ' hot' : '')}>{value.length} / {max}</span>
    </label>
  );
}

export function PersonSelect({ id, value, onChange, label }: {
  id: string; value: Owner; onChange: (v: Owner) => void; label?: string;
}) {
  return (
    <label>{label ?? t('field.owner')}
      <select id={id} value={value} onChange={e => onChange(e.target.value as Owner)}>
        {PIDS.map(p => <option key={p} value={p}>{NAMES[p]}</option>)}
      </select>
    </label>
  );
}

/** Grouped skill library select (one skill). */
export function SkillSelect({ id, value, onChange, label }: {
  id: string; value: string; onChange: (v: string) => void; label?: string;
}) {
  return (
    <label>{label ?? t('field.skill')}
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{t('common.none')}</option>
        {AREAS.map(([a, name, blurb]) => (
          <optgroup key={a} label={areaText(a, name, blurb)[0]}>
            {SKILLS.filter(s => s.area === a).map(s => <option key={s.id} value={s.id}>{skillName(s.id)}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** Toggle up to MAX.skillsPerItem skills; the suggested ones (a person's route) come first. */
export function SkillPicker({ value, onChange, suggested, legend }: { value: string[]; onChange: (v: string[]) => void; suggested: string[]; legend?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? SKILLS.map(s => s.id) : [...new Set([...value, ...suggested])];
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id)
    : value.length < MAX.skillsPerItem ? [...value, id] : value);
  return (
    <fieldset className="lk">
      <legend>{legend ?? t('field.skills')} ({value.length} / {MAX.skillsPerItem})</legend>
      <div className="skillpick">
        {shown.map(id => <button type="button" key={id} data-pick={id} aria-pressed={value.includes(id)} onClick={() => toggle(id)}>{skillName(id)}</button>)}
      </div>
      <button type="button" className="linkish" onClick={() => setAll(!all)}>{all ? t('skills.showSuggested') : t('skills.showAll')}</button>
    </fieldset>
  );
}

/** "Delete" that needs a second click, so nothing goes by accident. */
export function DeleteButton({ id, onDelete, label }: { id: string; onDelete: () => void; label?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const tm = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(tm); }, [armed]);
  return <button type="button" id={id} onClick={() => (armed ? onDelete() : setArmed(true))}>{armed ? t('common.confirmDelete') : label ?? t('common.delete')}</button>;
}

export function Who({ p }: { p: Owner }) {
  return <span className="who" style={{ ['--c' as string]: colorOf(p) }}>{p ? NAMES[p] : '?'}</span>;
}

/** Plain text with http(s) addresses turned into safe links (React escapes the rest). */
export function Linked({ text }: { text: string }) {
  return <>{splitLinks(text).map((p, i) => (p.url
    ? <a key={i} href={p.url} target="_blank" rel="noopener noreferrer">{p.text}</a>
    : <span key={i}>{p.text}</span>))}</>;
}

/** EN / RU switch; the choice is kept on this device. */
export function LangSwitch() {
  const lang = useLang();
  return (
    <span className="langs" role="group" aria-label={t('lang.label')}>
      {LANGS.map((l: Lang) => <button type="button" key={l} data-lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
    </span>
  );
}

export const style = (c: string) => ({ ['--c' as string]: c });
