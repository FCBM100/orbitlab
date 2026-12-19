import * as React from 'react';
import Plotly from 'plotly.js-dist-min';
import { palette } from '../../lib/palette';
import { cn } from '../../lib/utils';

export interface PlotlyChartProps {
  data: any[];
  layout: any;
  config?: any;
  className?: string;
  style?: React.CSSProperties;
  useResizeHandler?: boolean;
}

export function PlotlyChart({ data, layout, config, className, style }: PlotlyChartProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [initialized, setInitialized] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fullConfig: any = {
      displayModeBar: true,
      modeBarButtonsToRemove: ['sendDataToCloud', 'lasso2d', 'select2d'],
      displaylogo: false,
      responsive: true,
      ...config,
    };
    Plotly.newPlot(el, data, layout, fullConfig).then(() => setInitialized(true));
    return () => {
      try {
        Plotly.purge(el);
      } catch {}
    };
  }, []);

  React.useEffect(() => {
    if (!ref.current || !initialized) return;
    Plotly.react(ref.current, data, layout, config).catch(() => {});
  }, [JSON.stringify(data), JSON.stringify(layout), initialized]);

  return <div ref={ref} className={cn('w-full h-full', className)} style={style} />;
}

export interface ResizeSensorProps {
  onResize: () => void;
}
export function ResizeSensor({ onResize }: ResizeSensorProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => onResize());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="size-full" />;
}

const baseLayout = {
  font: { family: '"Fira Sans", sans-serif', size: 12, color: palette.muted },
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  margin: { l: 60, r: 20, t: 40, b: 55 },
  xaxis: {
    gridcolor: palette.line,
    zerolinecolor: palette.lineStrong,
    tickcolor: palette.line,
    title: { font: { size: 12, color: palette.muted } },
  },
  yaxis: {
    gridcolor: palette.line,
    zerolinecolor: palette.lineStrong,
    tickcolor: palette.line,
    title: { font: { size: 12, color: palette.muted } },
  },
  legend: {
    bgcolor: 'rgba(0,0,0,0)',
    bordercolor: palette.line,
    font: { size: 11, color: palette.muted },
  },
};
export function darkLayout(overrides: any = {}): any {
  return { ...baseLayout, ...overrides };
}
