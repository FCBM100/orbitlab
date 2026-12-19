/// <reference types="vite/client" />

declare module 'katex' {
  interface KatexOptions {
    displayMode?: boolean;
    throwOnError?: boolean;
    strict?: boolean | string;
    trust?: boolean;
  }
  const katex: {
    renderToString(expression: string, options?: KatexOptions): string;
    render(expression: string, element: HTMLElement, options?: KatexOptions): void;
  };
  export default katex;
}

declare module 'plotly.js-dist-min' {
  const Plotly: {
    react(
      root: HTMLElement,
      data: Array<Record<string, unknown>>,
      layout?: Record<string, unknown>,
      config?: Record<string, unknown>,
    ): Promise<HTMLElement>;
    purge(root: HTMLElement): void;
    downloadImage(
      root: HTMLElement,
      opts: { format: 'png' | 'svg'; width?: number; height?: number; filename?: string },
    ): Promise<string>;
    Plots: { resize(root: HTMLElement): void };
  };
  export default Plotly;
}
