import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';

/** Delay chart work until visible; hidden desktop/mobile layouts have no usable dimensions. */
export function ChartContainer({ children, height = '100%' }: { children: ReactNode; height?: number | string }) {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setSize(previous => {
        if (width <= 0 || height <= 0) return previous === null ? previous : null;
        if (previous?.width === width && previous.height === height) return previous;
        return { width, height };
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={container} className="w-full min-w-0" style={{ height }}>
      {size && <ResponsiveContainer width={size.width} height={size.height}>{children}</ResponsiveContainer>}
    </div>
  );
}
