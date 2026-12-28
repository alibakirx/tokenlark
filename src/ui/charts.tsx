import { useId, useEffect, useRef, useState } from 'react';
import type { Source } from '../contract.js';
import {
  formatLocalDayShort,
  formatLocalWeekday,
  formatTokens,
  formatTokensCompact,
  type Lang,
  type Messages,
} from './i18n.js';
import { SOURCE_COLORS, SOURCE_LABELS } from './themes.js';

export interface DailyPoint {
  date: string;
  total: number;
  bySource: Record<Source, number>;
  hasRecords: boolean;
}

interface Size {
  width: number;
  height: number;
}

function useContainerSize(minWidth = 220, minHeight = 160): [React.RefObject<HTMLDivElement | null>, Size] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<Size>({ width: 480, height: 210 });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const measure = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.max(minWidth, Math.round(rect.width));
      const h = Math.max(minHeight, Math.round(rect.height));
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [minWidth, minHeight]);

  return [ref, size];
}

function roundedTopPath(x: number, yTop: number, w: number, yBottom: number, r: number): string {
  const height = Math.max(0, yBottom - yTop);
  if (height <= 0.2) return '';
  const rad = Math.min(r, w / 2, height);
  if (rad <= 0.1) {
    return `M${x} ${yBottom}V${yTop}H${x + w}V${yBottom}Z`;
  }
  return `M${x} ${yBottom}V${yTop + rad}q0 ${-rad} ${rad} ${-rad}H${x + w - rad}q${rad} 0 ${rad} ${rad}V${yBottom}Z`;
}

function smoothLinePath(points: { x: number; y: number }[]): string {
  if (!points.length) return '';
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const mx = (prev.x + cur.x) / 2;
    d += `C${mx} ${prev.y} ${mx} ${cur.y} ${cur.x} ${cur.y}`;
  }
  return d;
}

function niceUpperBound(maxValue: number): number {
  if (maxValue <= 0) return 3000;
  const rawStep = maxValue / 3;
  const exp = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const frac = rawStep / exp;
  const niceStep =
    frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 3 ? 3 : frac <= 4 ? 4 : frac <= 5 ? 5 : 10;
  return Math.round(niceStep * exp * 3);
}

interface DailyUsageChartProps {
  daily: DailyPoint[];
  visibleSources: Source[];
  activeDay: string | null;
  onSelectDay?: (date: string) => void;
  lang: Lang;
  t: Messages;
}

export function DailyUsageChart({
  daily,
  visibleSources,
  activeDay,
  onSelectDay,
  lang,
  t,
}: DailyUsageChartProps) {
  const [containerRef, { width, height }] = useContainerSize(220, 190);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padL = 46;
  const padR = 12;
  const padT = 14;
  const padB = 30;
  const plotW = Math.max(100, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);
  const yBase = padT + plotH;

  const peak = daily.reduce((acc, d) => (d.total > acc ? d.total : acc), 0);
  const maxVal = niceUpperBound(peak);
  const ticks = [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal];
  const yPos = (val: number) => yBase - (val / maxVal) * plotH;

  const count = Math.max(1, daily.length);
  const step = plotW / count;
  const barW = Math.max(16, Math.min(44, step * 0.52));

  const hovered = hoverIdx !== null ? daily[hoverIdx] : null;
  const hoverX = hoverIdx !== null ? padL + step * hoverIdx + step / 2 : 0;
  const hoverY = hovered ? Math.min(yBase - 64, Math.max(8, yPos(hovered.total) - 22)) : 0;
  const tipLeft = hoverX > width * 0.56;

  return (
    <div className="chart" ref={containerRef}>
      <svg width={width} height={height} role="group" aria-label={t.chart.dailyAria}>
        {ticks.map((tv) => {
          const ty = yPos(tv);
          return (
            <g className="tick-line" key={tv}>
              <line x1={padL} x2={width - padR} y1={ty} y2={ty} />
              <text x={padL - 8} y={ty} dy="0.32em" textAnchor="end">
                {formatTokensCompact(tv, lang)}
              </text>
            </g>
          );
        })}

        {daily.map((d, idx) => {
          const cx = padL + step * idx + step / 2;
          const bx = cx - barW / 2;
          const isSelected = activeDay === d.date;
          const shortLabel = formatLocalDayShort(d.date, lang);
          const weekday = formatLocalWeekday(d.date, lang);
          const ariaLabel = d.hasRecords
            ? `${shortLabel} (${weekday}): ${formatTokens(d.total, lang)} ${t.overview.tokensUnit}`
            : `${shortLabel} (${weekday}): ${t.overview.noRecordsOnDay}`;

          let curY = yBase;
          const activeSegs = visibleSources.filter((s) => d.bySource[s] > 0);
          const bandW = Math.min(step * 0.88, barW * 1.75);

          return (
            <g
              key={d.date}
              className="column"
              role={onSelectDay ? 'button' : undefined}
              tabIndex={onSelectDay ? 0 : undefined}
              aria-pressed={onSelectDay ? isSelected : undefined}
              aria-label={ariaLabel}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx((cur) => (cur === idx ? null : cur))}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx((cur) => (cur === idx ? null : cur))}
              onClick={() => onSelectDay?.(d.date)}
              onKeyDown={(e) => {
                if (onSelectDay && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectDay(d.date);
                }
              }}
            >
              <rect className="band" x={cx - bandW / 2} y={4} width={bandW} height={height - 4} rx={9} />
              <rect x={padL + step * idx} y={0} width={step} height={height} fill="transparent" />

              {!d.hasRecords || d.total === 0 ? (
                <>
                  <rect className="empty-slot" x={bx} y={yBase - 14} width={barW} height={14} rx={4} />
                  <text className="empty-slot-label" x={cx} y={yBase - 20} textAnchor="middle">
                    —
                  </text>
                </>
              ) : (
                <g className="bar-anim" style={{ '--i': idx } as React.CSSProperties}>
                  {activeSegs.map((src, sIdx) => {
                    const amt = d.bySource[src];
                    const segH = (amt / maxVal) * plotH;
                    const gap = sIdx > 0 ? 2 : 0;
                    const topY = curY - segH;
                    const drawBottom = curY - gap;
                    curY = topY;
                    if (drawBottom <= topY + 0.5) return null;
                    const isTop = sIdx === activeSegs.length - 1;
                    return (
                      <path
                        key={src}
                        fill={SOURCE_COLORS[src]}
                        d={roundedTopPath(bx, topY, barW, drawBottom, isTop ? 5 : 0)}
                      />
                    );
                  })}
                </g>
              )}

              <text className="name" x={cx} y={height - 8} textAnchor="middle">
                {daily.length === 1 ? shortLabel : width < 420 ? weekday : shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="tip"
          style={{
            transform: `translate(${Math.max(8, Math.min(width - 8, hoverX + (tipLeft ? -12 : 12)))}px, ${hoverY}px)`,
          }}
        >
          <div data-left={tipLeft ? '' : undefined}>
            <b>
              {formatLocalDayShort(hovered.date, lang)} · {formatLocalWeekday(hovered.date, lang)}
            </b>
            {!hovered.hasRecords ? (
              <p>
                <span>{t.overview.noRecordsOnDay}</span>
              </p>
            ) : (
              <>
                {visibleSources.map((src) => (
                  <p key={src}>
                    <i style={{ background: SOURCE_COLORS[src] }} />
                    <span>{SOURCE_LABELS[src]}</span>
                    <em>{formatTokens(hovered.bySource[src], lang)}</em>
                  </p>
                ))}
                {visibleSources.length > 1 && (
                  <p className="total">
                    <span>{t.chart.total}</span>
                    <em>{formatTokens(hovered.total, lang)}</em>
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface CumulativeMultiLineProps {
  daily: DailyPoint[];
  visibleSources: Source[];
  lang: Lang;
  t: Messages;
}

export function CumulativeMultiLineChart({ daily, visibleSources, lang, t }: CumulativeMultiLineProps) {
  const [containerRef, { width, height }] = useContainerSize(220, 190);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padL = 46;
  const padR = 14;
  const padT = 14;
  const padB = 30;
  const plotW = Math.max(100, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);
  const yBase = padT + plotH;

  const series = visibleSources.map((src) => {
    let run = 0;
    const values = daily.map((d) => {
      run += d.bySource[src];
      return run;
    });
    return { id: src, label: SOURCE_LABELS[src], color: SOURCE_COLORS[src], values };
  });

  const peak = series.reduce((acc, s) => {
    const last = s.values[s.values.length - 1] ?? 0;
    return last > acc ? last : acc;
  }, 0);

  const maxVal = niceUpperBound(peak);
  const ticks = [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal];
  const denom = Math.max(1, daily.length - 1);
  const xAt = (idx: number) => (daily.length === 1 ? padL + plotW / 2 : padL + (idx / denom) * plotW);
  const yAt = (v: number) => yBase - (v / maxVal) * plotH;

  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : 0;
  const tipLeft = hoverX > width * 0.56;

  return (
    <div className="chart" ref={containerRef}>
      <svg
        width={width}
        height={height}
        className="lines"
        role="img"
        aria-label={t.chart.multiLineAria}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          if (!daily.length) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, (mx - padL) / plotW));
          const idx = Math.min(daily.length - 1, Math.max(0, Math.round(ratio * (daily.length - 1))));
          setHoverIdx(idx);
        }}
      >
        {ticks.map((tv) => {
          const ty = yAt(tv);
          return (
            <g className="tick-line" key={tv}>
              <line x1={padL} x2={width - padR} y1={ty} y2={ty} />
              <text x={padL - 8} y={ty} dy="0.32em" textAnchor="end">
                {formatTokensCompact(tv, lang)}
              </text>
            </g>
          );
        })}

        {daily.map((d, idx) => (
          <text key={d.date} x={xAt(idx)} y={height - 8} textAnchor="middle">
            {width < 420 && daily.length > 1
              ? formatLocalWeekday(d.date, lang)
              : formatLocalDayShort(d.date, lang)}
          </text>
        ))}

        {series.map((s) => {
          const pts = s.values.map((v, i) => ({ x: xAt(i), y: yAt(v) }));
          const dLine = smoothLinePath(pts);
          const last = pts[pts.length - 1];
          const first = pts[0];
          const dWash = pts.length > 1 ? `${dLine}L${last.x} ${yBase}L${first.x} ${yBase}Z` : '';
          return (
            <g key={s.id} style={{ '--c': s.color } as React.CSSProperties}>
              {dWash && <path className="area-wash" d={dWash} />}
              {dLine && <path className="stroke" pathLength={1} d={dLine} />}
              {last && <circle className="dot" cx={last.x} cy={last.y} r={5} />}
            </g>
          );
        })}

        {hoverIdx !== null && <line className="cross" x1={hoverX} x2={hoverX} y1={padT} y2={yBase} />}
      </svg>

      {hoverIdx !== null && daily[hoverIdx] && (
        <div
          className="tip"
          style={{
            transform: `translate(${Math.max(8, Math.min(width - 8, hoverX + (tipLeft ? -12 : 12)))}px, 18px)`,
          }}
        >
          <div data-left={tipLeft ? '' : undefined}>
            <b>
              {formatLocalDayShort(daily[hoverIdx].date, lang)} · {t.chart.cumulative}
            </b>
            {series.map((s) => (
              <p key={s.id}>
                <i style={{ background: s.color }} />
                <span>{s.label}</span>
                <em>{formatTokens(s.values[hoverIdx] ?? 0, lang)}</em>
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface CumulativePaceChartProps {
  daily: DailyPoint[];
  lang: Lang;
  t: Messages;
}

export function CumulativePaceChart({ daily, lang, t }: CumulativePaceChartProps) {
  const [containerRef, { width, height }] = useContainerSize(180, 155);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padT = 14;
  const padB = 24;
  const padX = 4;
  const plotW = Math.max(80, width - padX * 2);
  const plotH = Math.max(60, height - padT - padB);
  const yBase = padT + plotH;

  let running = 0;
  const series = daily.map((d) => {
    running += d.total;
    return { date: d.date, dayTotal: d.total, cumulative: running, hasRecords: d.hasRecords };
  });

  const maxVal = Math.max(1, running * 1.08);
  const denom = Math.max(1, series.length - 1);
  const xAt = (idx: number) => (series.length === 1 ? padX + plotW / 2 : padX + (idx / denom) * plotW);
  const yAt = (v: number) => yBase - (v / maxVal) * plotH;

  const stepSegments: string[] = [];
  if (series.length === 1) {
    const y0 = yAt(series[0].cumulative);
    stepSegments.push(`M${padX} ${yBase}L${padX} ${y0}L${width - padX} ${y0}`);
  } else if (series.length > 1) {
    stepSegments.push(`M${xAt(0)} ${yBase}`);
    for (let i = 0; i < series.length; i++) {
      const x = xAt(i);
      const prevY = i === 0 ? yBase : yAt(series[i - 1].cumulative);
      const y = yAt(series[i].cumulative);
      stepSegments.push(`L${x} ${prevY}L${x} ${y}`);
    }
  }
  const stepPath = stepSegments.join('');
  const lastX = series.length === 1 ? width - padX : xAt(Math.max(0, series.length - 1));
  const lastY = series.length ? yAt(series[series.length - 1].cumulative) : yBase;
  const washId = useId();
  const washPath = stepPath ? `${stepPath}L${lastX} ${yBase}Z` : '';

  const hovered = hoverIdx !== null ? series[hoverIdx] : null;
  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : 0;
  const hoverY = hovered ? Math.max(6, yAt(hovered.cumulative) - 56) : 0;
  const tipLeft = hoverX > width * 0.52;

  return (
    <div className="chart" ref={containerRef}>
      <svg
        width={width}
        height={height}
        className="pace"
        role="img"
        aria-label={t.chart.cumulativeAria}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          if (!series.length) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, (mx - padX) / plotW));
          const idx = Math.min(series.length - 1, Math.max(0, Math.round(ratio * (series.length - 1))));
          setHoverIdx(idx);
        }}
      >
        <defs>
          <linearGradient id={washId} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--on-accent)" />
            <stop offset="1" stopColor="var(--on-accent)" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        {washPath && <path className="wash" fill={`url(#${washId})`} d={washPath} />}
        {stepPath && <path className="step" pathLength={1} d={stepPath} />}
        <line className="ground" x1={padX} x2={width - padX} y1={yBase} y2={yBase} />
        {series.length > 0 && <circle className="dot" cx={lastX} cy={lastY} r={4.5} />}
        {hovered && <line className="cross" x1={hoverX} x2={hoverX} y1={padT} y2={yBase} />}

        {series.length > 0 && (
          <text x={padX} y={height - 4}>
            {formatLocalDayShort(series[0].date, lang)}
          </text>
        )}
        {series.length > 1 && (
          <text x={width - padX} y={height - 4} textAnchor="end">
            {formatLocalDayShort(series[series.length - 1].date, lang)}
          </text>
        )}
      </svg>

      {hovered && (
        <div
          className="tip"
          style={{
            transform: `translate(${Math.max(6, Math.min(width - 6, hoverX + (tipLeft ? -10 : 10)))}px, ${hoverY}px)`,
          }}
        >
          <div data-left={tipLeft ? '' : undefined}>
            <b>{formatLocalDayShort(hovered.date, lang)}</b>
            <p>
              <span>{t.chart.dayTotal}</span>
              <em>{hovered.hasRecords ? formatTokens(hovered.dayTotal, lang) : t.chart.noRecords}</em>
            </p>
            <p>
              <span>{t.chart.cumulative}</span>
              <em>{formatTokens(hovered.cumulative, lang)}</em>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

interface SourceDonutProps {
  segments: { id: Source; label: string; color: string; tokens: number }[];
  centerValue: string;
  centerCaption: string;
  lang: Lang;
  t: Messages;
}

export function SourceDonutChart({
  segments,
  centerValue,
  centerCaption,
  lang,
  t,
}: SourceDonutProps) {
  const cx = 80;
  const cy = 80;
  const outerR = 72;
  const innerR = 50;
  const total = segments.reduce((sum, s) => sum + s.tokens, 0);
  const nonZero = segments.filter((s) => s.tokens > 0);
  const gapDeg = nonZero.length > 1 ? 3 : 0;

  const polar = (r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  let angle = -90;

  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={t.chart.donutAria}>
        {total <= 0 ? (
          <circle
            cx={cx}
            cy={cy}
            r={(outerR + innerR) / 2}
            fill="none"
            stroke="var(--custard)"
            strokeWidth={outerR - innerR}
          />
        ) : nonZero.length === 1 ? (
          <circle
            cx={cx}
            cy={cy}
            r={(outerR + innerR) / 2}
            fill="none"
            stroke={nonZero[0].color}
            strokeWidth={outerR - innerR}
            aria-label={`${nonZero[0].label}: ${formatTokens(nonZero[0].tokens, lang)}`}
          />
        ) : (
          segments.map((seg) => {
            if (seg.tokens <= 0) return null;
            const span = (seg.tokens / total) * 360;
            const startA = angle + gapDeg / 2;
            const endA = angle + span - gapDeg / 2;
            angle += span;
            if (endA <= startA) return null;

            const large = endA - startA > 180 ? 1 : 0;
            const p1 = polar(outerR, startA);
            const p2 = polar(outerR, endA);
            const p3 = polar(innerR, endA);
            const p4 = polar(innerR, startA);
            const d = `M${p1.x} ${p1.y}A${outerR} ${outerR} 0 ${large} 1 ${p2.x} ${p2.y}L${p3.x} ${p3.y}A${innerR} ${innerR} 0 ${large} 0 ${p4.x} ${p4.y}Z`;

            return <path key={seg.id} d={d} fill={seg.color} />;
          })
        )}
      </svg>
      <div>
        <b>{centerValue}</b>
        <span>{centerCaption}</span>
      </div>
    </div>
  );
}

export function SparkBars({ values }: { values: number[] }) {
  const peak = Math.max(1, ...values);
  return (
    <span className="spark" aria-hidden="true">
      {values.map((v, i) => (
        <i
          key={i}
          data-none={v <= 0 ? 'true' : undefined}
          style={
            {
              height: v > 0 ? `${Math.max(18, Math.round((v / peak) * 100))}%` : '3px',
              '--n': i,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}
