import type React from 'react';
import { cn } from '@src/lib/utils';

interface ToggleWithoutLabelProps {
  label: string; // For accessibility only, not displayed
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  size?: 'sm' | 'md';
}

const ToggleWithoutLabel: React.FC<ToggleWithoutLabelProps> = ({
  label,
  checked,
  onChange,
  className,
  size = 'md',
}) => {
  const handleChange = () => {
    onChange(!checked);
  };

  const toggleSize = {
    sm: {
      container: 'w-8 h-4',
      circle: 'w-3 h-3',
      translate: 'translate-x-4',
    },
    md: {
      container: 'w-10 h-5',
      circle: 'h-4 w-4',
      translate: 'translate-x-5',
    },
  };

  return (
    <div className={cn('flex items-center', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={handleChange}
        className={cn(
          'relative inline-flex flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out',
          'border-2 border-transparent focus:outline-none focus:ring-2 focus:ring-[#359FA0]/40 focus:ring-offset-1',
          toggleSize[size].container,
          checked ? 'bg-[#359FA0] border-transparent' : 'bg-[#DFCA96] border-transparent',
        )}>
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none inline-block transform rounded-full shadow ring-0 transition duration-200 ease-in-out bg-[#FFFDF5] border-none',
            toggleSize[size].circle,
            checked ? toggleSize[size].translate : 'translate-x-0',
          )}
        />
      </button>
      {/* Removed the visible label span */}
    </div>
  );
};

export default ToggleWithoutLabel;
