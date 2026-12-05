import React from 'react';
import { Card, CardHeader } from './Card';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  heightClass?: string;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  action,
  children,
  heightClass = 'h-64',
  className = '',
}) => {
  return (
    <Card className={`flex flex-col overflow-hidden ${className}`}>
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className={`min-w-0 w-full flex-1 p-4 ${heightClass}`}>{children}</div>
    </Card>
  );
};
