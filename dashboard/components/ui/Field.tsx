import { cn } from '@/lib/utils';
import { InputHTMLAttributes, forwardRef } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(({ label, error, className, id, ...props }, ref) => {
  const inputId = id ?? label.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        className={cn(
          'rounded border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-soft/60',
          'focus:border-accent focus:outline-none',
          error && 'border-flow-red',
          className,
        )}
        aria-invalid={!!error}
        {...props}
      />
      {error && <p className="text-xs text-flow-red">{error}</p>}
    </div>
  );
});
Field.displayName = 'Field';
