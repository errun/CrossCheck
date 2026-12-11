'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { bootstrapAnalytics } from '@/lib/browser-analytics';
export function ProductionAnalytics() {
  const page = usePathname();
  useEffect(() => {
    if (!page.startsWith('/admin/')) bootstrapAnalytics();
  }, [page]);
  return null;
}
