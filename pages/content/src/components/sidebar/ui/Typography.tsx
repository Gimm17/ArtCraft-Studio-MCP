import type React from 'react';
import { cn } from '@src/lib/utils';

interface TypographyProps {
  variant: 'h1' | 'h2' | 'h3' | 'h4' | 'subtitle' | 'body' | 'small' | 'caption';
  className?: string;
  children: React.ReactNode;
}

const Typography: React.FC<TypographyProps> = ({ variant, className, children }) => {
  const baseStyles = 'font-inter';

  const variantStyles = {
    h1: 'scroll-m-20 text-2xl font-semibold tracking-tight text-[#172B2D]',
    h2: 'scroll-m-20 text-xl font-semibold tracking-tight text-[#172B2D]',
    h3: 'scroll-m-20 text-lg font-semibold tracking-tight text-[#172B2D]',
    h4: 'scroll-m-20 text-base font-semibold tracking-tight text-[#172B2D]',
    subtitle: 'text-sm font-medium text-[#3D5557]',
    body: 'text-sm text-[#172B2D]',
    small: 'text-xs text-[#3D5557]',
    caption: 'text-xs text-[#546D6E]',
  };

  const Component =
    variant === 'h1' ? 'h1' : variant === 'h2' ? 'h2' : variant === 'h3' ? 'h3' : variant === 'h4' ? 'h4' : 'div';

  return <Component className={cn(baseStyles, variantStyles[variant], className)}>{children}</Component>;
};

export default Typography;
