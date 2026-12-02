import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded-md border border-[#DFCA96] bg-[#FFFDF5] px-3 py-2 text-sm text-[#172B2D] placeholder:text-[#637877] outline-none transition ' +
  'focus:border-[#359FA0] focus:ring-2 focus:ring-[#359FA0]/25';

export const buttonClass =
  'inline-flex items-center justify-center rounded-md border border-[#DFCA96] bg-[#FFF8E6] px-3 py-1.5 text-sm font-medium ' +
  'text-[#172B2D] transition hover:bg-[#FDF3D6] focus:outline-none focus:ring-2 focus:ring-[#359FA0]/30 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export const Card = ({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) => (
  <section className="overflow-hidden rounded-xl border border-[#D6BE85] bg-[#FFF8E6] shadow-sm">
    <div className="border-b border-[#DFCA96] bg-[#F3DFAD] px-5 py-3.5">
      <h2 className="text-sm font-bold text-[#172B2D]">{title}</h2>
      {description ? <p className="mt-0.5 text-xs text-[#3D5557]">{description}</p> : null}
    </div>
    <div className="flex flex-col gap-5 p-5">{children}</div>
  </section>
);

export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children?: ReactNode }) => (
  <div className="flex flex-1 flex-col gap-2">
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-semibold text-[#172B2D]">{label}</span>
      {hint ? <span className="text-xs leading-relaxed text-[#546D6E]">{hint}</span> : null}
    </div>
    {children}
  </div>
);

export const Toggle = ({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-[#359FA0]/40 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ' +
      (checked ? 'bg-[#359FA0]' : 'bg-[#DFCA96]')
    }>
    <span
      className={
        'inline-block h-5 w-5 transform rounded-full bg-[#FFFDF5] shadow transition ' +
        (checked ? 'translate-x-5' : 'translate-x-0.5')
      }
    />
  </button>
);

export interface RadioOption<T extends string> {
  value: T;
  label: string;
}

export const RadioGroup = <T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: RadioOption<T>[];
  onChange: (v: T) => void;
}) => (
  <div className="flex flex-col gap-2">
    {options.map(opt => (
      <label
        key={opt.value}
        className="flex cursor-pointer items-center gap-2.5 text-sm text-[#172B2D]">
        <input
          type="radio"
          name={name}
          checked={value === opt.value}
          onChange={() => onChange(opt.value)}
          className="h-4 w-4 accent-[#359FA0]"
        />
        {opt.label}
      </label>
    ))}
  </div>
);

export const SavedTag = ({ show }: { show: boolean }) => (
  <span
    aria-live="polite"
    className={
      'text-xs font-bold text-[#287C7D] transition-opacity duration-300 ' +
      (show ? 'opacity-100' : 'opacity-0')
    }>
    Saved ✓
  </span>
);

export const primaryButtonClass =
  'inline-flex items-center justify-center rounded-md border border-[#D95D22] bg-[#FF8C52] px-3.5 py-1.5 text-sm font-semibold ' +
  'text-[#FFFDF5] transition hover:bg-[#F0783D] focus:outline-none focus:ring-2 focus:ring-[#FF8C52]/40 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';
