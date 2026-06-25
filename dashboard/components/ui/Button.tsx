import { cn } from '@/lib/utils';
import { ButtonHTMLAttributes, forwardRef } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none',
          size === 'md' ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs',
          variant === 'primary' && 'bg-accent text-white hover:bg-accent/90',
          variant === 'secondary' && 'bg-white border border-line text-ink hover:bg-paper',
          variant === 'ghost' && 'text-ink-soft hover:bg-black/5',
          variant === 'danger' && 'bg-flow-red text-white hover:bg-flow-red/90',
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
