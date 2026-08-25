import React from 'react';
import { getFlagUrl } from '@/lib/flags';
import maFlag from '@/assets/flags/ma.svg';
import trFlag from '@/assets/flags/tr.svg';

interface FlagImageProps {
  code: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export default function FlagImage({ code, size = 64, className = '', style }: FlagImageProps) {
  const iso = code?.toUpperCase().trim();
  const local = iso === 'MA' || iso === 'MAR' ? maFlag : iso === 'TR' || iso === 'TUR' ? trFlag : '';
  const url = local || getFlagUrl(code, size);
  if (!url) return <span className={className} style={style}>🏳️</span>;
  return (
    <img 
      src={url} 
      alt={code} 
      className={`inline-block object-cover rounded-sm shadow-md ${className}`}
      style={{ imageRendering: 'auto', ...style }}
      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
    />
  );
}
