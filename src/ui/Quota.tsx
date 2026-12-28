import { useEffect, useState } from 'react';
import { getLocale, type Lang, type Messages } from './i18n.js';

export interface QuotaRow {
  group: string;
  window: '5h' | 'week';
  remaining: number;
  reset: string | null;
}

const DEMO_QUOTA: QuotaRow[] = [
  { group: 'Gemini Models', window: '5h', remaining: 72, reset: null },
  { group: 'Gemini Models', window: 'week', remaining: 89, reset: null },
  { group: 'Claude and GPT models', window: '5h', remaining: 46, reset: null },
  { group: 'Claude and GPT models', window: 'week', remaining: 65, reset: null },
];

function ringColor(remaining: number): string {
  if (remaining >= 60) return '#2f8a63';
  if (remaining >= 30) return '#eda41f';
  return '#c4512d';
}

function RollingPercent({ value }: { value: number }) {
  const str = `${Math.max(0, Math.min(100, Math.round(value)))}%`;
  return (
    <strong className="roll" role="text" aria-label={str}>
      {str.split('').map((ch, idx) =>
        ch >= '0' && ch <= '9' ? (
          <span className="reel" key={idx} aria-hidden="true">
            <span className="strip" style={{ '--n': Number(ch), '--p': idx } as React.CSSProperties}>
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6</span>
              <span>7</span>
              <span>8</span>
              <span>9</span>
            </span>
          </span>
        ) : (
          <span className="mark" key={idx} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </strong>
  );
}

interface QuotaProps {
  sample: boolean;
  lang: Lang;
  t: Messages;
  onCountChange?: (count: number) => void;
}

export function Quota({ sample, lang, t, onCountChange }: QuotaProps) {
  const [rows, setRows] = useState<QuotaRow[]>(sample ? DEMO_QUOTA : []);
  const [status, setStatus] = useState<'idle' | 'pending' | 'ok' | 'error'>(sample ? 'ok' : 'idle');

  useEffect(() => {
    if (sample) {
      setRows(DEMO_QUOTA);
      setStatus('ok');
    } else {
      setRows([]);
      setStatus('idle');
    }
  }, [sample]);

  useEffect(() => {
    onCountChange?.(rows.length);
  }, [rows.length, onCountChange]);

  async function refresh() {
    setStatus('pending');
    setRows([]);
    try {
      const r = await fetch('/api/antigravity', {
        method: 'POST',
        headers: { 'X-Tokenlark': 'quota' },
      });
      if (!r.ok) throw new Error('quota');
      const data = (await r.json()) as QuotaRow[];
      setRows(Array.isArray(data) ? data : []);
      setStatus('ok');
    } catch {
      setStatus('error');
    }
  }

  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  const grouped = Array.from(new Set(rows.map((r) => r.group))).map((group) => ({
    group,
    w5h: rows.find((r) => r.group === group && r.window === '5h'),
    wWeek: rows.find((r) => r.group === group && r.window === 'week'),
  }));

  const subtitle = sample
    ? t.quota.subtitleSample
    : status === 'error'
      ? t.quota.subtitleError
      : status === 'ok' && rows.length > 0
        ? t.quota.subtitleOk
        : t.quota.subtitleIdle;

  return (
    <section
      className="panel quota-panel"
      aria-live="polite"
      style={{ '--in': '0.08s' } as React.CSSProperties}
    >
      <div className="quota-top">
        <div>
          <div className="quota-title-row">
            <i className="dot-swatch" style={{ background: '#eda41f' }} />
            <h2>{t.quota.heading}</h2>
          </div>
          <p className="hint">{subtitle}</p>
        </div>

        {!sample && (
          <button
            type="button"
            className="line"
            disabled={status === 'pending'}
            onClick={refresh}
          >
            {status === 'pending'
              ? t.quota.checkingButton
              : rows.length > 0
                ? t.quota.refreshButton
                : t.quota.checkButton}
          </button>
        )}
      </div>

      {rows.length > 0 ? (
        <div className="quota-layout">
          <div className="quota-rings">
            {rows.map((r, idx) => {
              const offset = circumference * (1 - r.remaining / 100);
              const color = ringColor(r.remaining);
              return (
                <article
                  key={`${r.group}-${r.window}`}
                  className="ring-card"
                  style={{ '--i': idx } as React.CSSProperties}
                >
                  <div className="ring-svg-wrap">
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                      <circle className="ring-track" cx="50" cy="50" r={radius} />
                      <circle
                        className="ring-progress"
                        cx="50"
                        cy="50"
                        r={radius}
                        stroke={color}
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <div className="ring-center">
                      <RollingPercent value={r.remaining} />
                      <small>{t.quota.remaining}</small>
                    </div>
                  </div>
                  <div className="ring-meta">
                    <b>{r.group}</b>
                    <span>{r.window === 'week' ? t.quota.windowWeek : t.quota.window5h}</span>
                    {r.reset && (
                      <time>
                        {t.quota.resets}:{' '}
                        {new Date(r.reset).toLocaleString(getLocale(lang), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </time>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="quota-bars-box">
            <h3>{t.quota.comparisonHeading}</h3>
            <div className="quota-group-list">
              {grouped.map((g, gIdx) => (
                <div className="quota-group" key={g.group}>
                  <span className="quota-group-name">{g.group}</span>
                  {g.w5h && (
                    <div className="quota-bar-row">
                      <span>5h</span>
                      <div className="quota-bar-track">
                        <b
                          className="quota-bar-fill"
                          style={
                            {
                              width: `${g.w5h.remaining}%`,
                              background: ringColor(g.w5h.remaining),
                              '--i': gIdx * 2,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                      <em>{g.w5h.remaining}%</em>
                    </div>
                  )}
                  {g.wWeek && (
                    <div className="quota-bar-row">
                      <span>{lang === 'tr' ? 'Haftalık' : 'Weekly'}</span>
                      <div className="quota-bar-track">
                        <b
                          className="quota-bar-fill"
                          style={
                            {
                              width: `${g.wWeek.remaining}%`,
                              background: ringColor(g.wWeek.remaining),
                              '--i': gIdx * 2 + 1,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                      <em>{g.wWeek.remaining}%</em>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        !sample && <div className="quota-empty">{t.quota.emptyPrompt}</div>
      )}
    </section>
  );
}
