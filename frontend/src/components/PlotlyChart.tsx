import { memo, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { cn } from '../lib/utils';

interface PlotlyApi {
  react: (
    root: HTMLElement,
    data: Record<string, unknown>[],
    layout?: Record<string, unknown>,
    config?: Record<string, unknown>,
  ) => Promise<unknown>;
  purge: (root: HTMLElement) => void;
  downloadImage: (
    root: HTMLElement,
    opts: { format: string; width: number; height: number; filename: string },
  ) => Promise<string>;
  Plots: {
    resize: (root: HTMLElement) => void;
  };
}

let plotlyLoader: Promise<PlotlyApi> | null = null;

function loadPlotly(): Promise<PlotlyApi> {
  if (!plotlyLoader) {
    plotlyLoader = import('plotly.js-dist-min').then(
      (mod) => ((mod as { default?: unknown }).default ?? mod) as unknown as PlotlyApi,
    );
  }
  return plotlyLoader;
}

export interface PlotlyTrace {
  x?: Array<number | string>;
  y?: Array<number | string | null>;
  name?: string;
  type?: string;
  mode?: string;
  line?: Record<string, unknown>;
  marker?: Record<string, unknown>;
  fill?: string;
  fillcolor?: string;
  hovertemplate?: string;
  text?: string[];
  orientation?: 'h' | 'v';
}

interface PlotlyChartProps {
  title?: string;
  subtitle?: string;
  traces: PlotlyTrace[];
  xTitle?: string;
  yTitle?: string;
  xLog?: boolean;
  yLog?: boolean;
  equalAspect?: boolean;
  height?: number;
  exportName?: string;
  className?: string;
  showLegend?: boolean;
  barMode?: 'group' | 'stack' | 'overlay';
  annotations?: Array<Record<string, unknown>>;
}

export const PlotlyChart = memo(function PlotlyChart({
  title,
  subtitle,
  traces,
  xTitle,
  yTitle,
  xLog = false,
  yLog = false,
  equalAspect = false,
  height = 310,
  exportName = 'orbitlab-chart',
  className,
  showLegend = true,
  barMode,
  annotations,
}: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotlyRef = useRef<PlotlyApi | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    let resizeRaf = 0;
    let observer: ResizeObserver | null = null;

    const layout: Record<string, unknown> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(5,9,17,0.72)',
      font: {
        family: '"IBM Plex Sans Arabic", "IBM Plex Mono", sans-serif',
        color: '#cbd5e1',
        size: 12,
      },
      margin: {
        t: showLegend && traces.length > 1 ? 30 : 18,
        r: 22,
        b: xTitle ? 54 : 38,
        l: yTitle ? 72 : 52,
      },
      hovermode: 'closest',
      showlegend: showLegend && traces.length > 1,
      legend: {
        orientation: 'h',
        yanchor: 'bottom',
        y: 1.02,
        xanchor: 'left',
        x: 0,
        bgcolor: 'rgba(0,0,0,0)',
        font: { size: 11, color: '#e2e8f0' },
      },
      xaxis: {
        title: xTitle
          ? { text: xTitle, font: { size: 11.5, color: '#94a3b8' }, standoff: 10 }
          : undefined,
        type: xLog ? 'log' : undefined,
        gridcolor: 'rgba(148,163,184,0.09)',
        zerolinecolor: 'rgba(148,163,184,0.2)',
        linecolor: 'rgba(148,163,184,0.18)',
        tickfont: { family: '"IBM Plex Mono", monospace', size: 11, color: '#94a3b8' },
        automargin: true,
      },
      yaxis: {
        title: yTitle
          ? { text: yTitle, font: { size: 11.5, color: '#94a3b8' }, standoff: 10 }
          : undefined,
        type: yLog ? 'log' : undefined,
        scaleanchor: equalAspect ? 'x' : undefined,
        scaleratio: equalAspect ? 1 : undefined,
        gridcolor: 'rgba(148,163,184,0.09)',
        zerolinecolor: 'rgba(148,163,184,0.2)',
        linecolor: 'rgba(148,163,184,0.18)',
        tickfont: { family: '"IBM Plex Mono", monospace', size: 11, color: '#94a3b8' },
        automargin: true,
      },
      colorway: ['#38bdf8', '#f5b841', '#2dd4bf', '#a78bfa', '#fb7185', '#fb923c'],
      ...(barMode ? { barmode: barMode } : {}),
      ...(annotations ? { annotations } : {}),
    };

    const config: Record<string, unknown> = {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['sendDataToCloud', 'lasso2d', 'select2d'],
      displayModeBar: 'hover',
    };

    loadPlotly()
      .then((Plotly) => {
        if (cancelled || !containerRef.current) return;
        plotlyRef.current = Plotly;
        Plotly.react(el, traces as unknown as Record<string, unknown>[], layout, config);
        setReady(true);

        observer = new ResizeObserver(() => {
          if (resizeRaf) cancelAnimationFrame(resizeRaf);
          resizeRaf = requestAnimationFrame(() => {
            try {
              Plotly.Plots.resize(el);
            } catch {
              // Ignore transient resize teardown
            }
          });
        });
        observer.observe(el);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      observer?.disconnect();
    };
  }, [traces, xTitle, yTitle, xLog, yLog, equalAspect, showLegend, barMode, annotations]);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      if (el && plotlyRef.current) {
        try {
          plotlyRef.current.purge(el);
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, []);

  const handleDownload = async () => {
    if (!containerRef.current || !plotlyRef.current || downloading) return;
    setDownloading(true);
    try {
      await plotlyRef.current.downloadImage(containerRef.current, {
        format: 'png',
        width: 1280,
        height: 680,
        filename: exportName,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={cn('obs-card rounded-2xl overflow-hidden', className)}>
      {(title || subtitle) && (
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-white/[0.06]">
          <div className="min-w-0">
            {title && (
              <h3 className="text-[15px] font-semibold text-slate-50 leading-snug print:text-slate-900">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-400 mt-1 leading-relaxed print:text-slate-600">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading || !ready}
            title="تنزيل الرسم بصيغة PNG"
            className="no-print inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-sky-300 border border-white/[0.1] hover:border-sky-400/45 bg-white/[0.02] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
        </div>
      )}
      <div className="px-2 pb-2 pt-1.5 relative" dir="ltr">
        {!ready && (
          <div
            style={{ height }}
            className="w-full flex items-center justify-center text-xs text-slate-500 animate-pulse"
          >
            جارٍ تهيئة المخطط...
          </div>
        )}
        <div
          ref={containerRef}
          style={{ height }}
          className={cn('w-full', !ready && 'absolute inset-0 opacity-0 pointer-events-none')}
        />
      </div>
    </div>
  );
});
