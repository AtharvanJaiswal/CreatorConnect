import React from 'react';
import { type PageContainerVariant } from '../../lib/responsive-utils';

export interface PageContainerProps {
  children: React.ReactNode;
  variant?: PageContainerVariant;
  className?: string;
  as?: 'main' | 'div' | 'section';
  padded?: boolean;
}

const VARIANT_CLASSES: Record<PageContainerVariant, string> = {
  narrow: 'max-w-[860px]',
  default: 'max-w-[1440px]',
  wide: 'max-w-[1600px]',
  fluid: 'max-w-none',
};

export function PageContainer({
  children,
  variant = 'default',
  className = '',
  as: Component = 'div',
  padded = true,
}: PageContainerProps) {
  const padClasses = padded ? 'px-4 sm:px-6 lg:px-8 py-5 sm:py-7' : '';

  return (
    <Component
      className={`w-full min-w-0 mx-auto ${VARIANT_CLASSES[variant]} ${padClasses} ${className}`.trim()}
    >
      {children}
    </Component>
  );
}
