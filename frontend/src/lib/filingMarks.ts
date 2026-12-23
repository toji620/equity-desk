import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";

type Target = Parameters<IPrimitivePaneRenderer["draw"]>[0];

export interface FilingMark {
  date: string;
  close: number;
}

/**
 * A dot on the line for each filing, with a stem down to the lanes. The chart
 * draws it in the same frame as the prices, so it never lags behind them.
 */
export class FilingMarks implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private marks: FilingMark[] = [];
  private active: string | null = null;
  private readonly color: string;
  private readonly ground: string;
  private readonly views: IPrimitivePaneView[];

  constructor(color: string, ground: string) {
    this.color = color;
    this.ground = ground;
    this.views = [
      { zOrder: () => "bottom", renderer: () => ({ draw: (t) => this.drawStems(t) }) },
      { zOrder: () => "top", renderer: () => ({ draw: (t) => this.drawDots(t) }) },
    ];
  }

  attached(host: SeriesAttachedParameter<Time>) {
    this.host = host;
  }

  detached() {
    this.host = null;
  }

  paneViews() {
    return this.views;
  }

  set(marks: FilingMark[], active: string | null) {
    this.marks = marks;
    this.active = active;
    this.host?.requestUpdate();
  }

  private places() {
    const { chart, series } = this.host ?? {};
    return this.marks.flatMap(({ date, close }) => {
      const x = chart?.timeScale().timeToCoordinate(date) ?? null;
      const y = series?.priceToCoordinate(close) ?? null;
      return x === null || y === null ? [] : [{ x, y, active: date === this.active }];
    });
  }

  private drawStems(target: Target) {
    target.useBitmapCoordinateSpace((scope) => {
      const { context, horizontalPixelRatio: h, verticalPixelRatio: v } = scope;
      context.fillStyle = this.color;
      context.globalAlpha = 0.32;
      const width = Math.max(1, Math.floor(h));
      for (const { x, y } of this.places()) {
        const top = Math.round(y * v);
        context.fillRect(Math.round(x * h), top, width, scope.bitmapSize.height - top);
      }
      context.globalAlpha = 1;
    });
  }

  private drawDots(target: Target) {
    target.useMediaCoordinateSpace(({ context }) => {
      for (const { x, y, active } of this.places()) {
        const radius = active ? 5 : 3;
        // A ring in the background colour lifts the dot off the line.
        for (const [size, color] of [[radius + 2, this.ground], [radius, this.color]] as const) {
          context.beginPath();
          context.arc(x + 0.5, y, size, 0, 2 * Math.PI);
          context.fillStyle = color;
          context.fill();
        }
      }
    });
  }
}
