import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { FinancialTransaction } from '../types';
import { COLOMBIA_TIMEZONE, getColombiaDateOffsetIso } from '../lib/dateColombia';

interface CashSevenDayChartProps {
  transactions: FinancialTransaction[];
  currencySymbol?: string;
  compact?: boolean;
}

interface DayPoint {
  dateKey: string;
  label: string;
  fullLabel: string;
  ingresos: number;
  gastos: number;
}

export const CashSevenDayChart: React.FC<CashSevenDayChartProps> = ({
  transactions,
  currencySymbol = '$',
  compact = false,
}) => {
  const data = useMemo<DayPoint[]>(() => {
    const dayFmt = new Intl.DateTimeFormat('es-CO', {
      weekday: 'short',
      timeZone: COLOMBIA_TIMEZONE,
    });
    const fullFmt = new Intl.DateTimeFormat('es-CO', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: COLOMBIA_TIMEZONE,
    });

    const now = new Date();
    const map = new Map<string, DayPoint>();
    const ordered: DayPoint[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const key = getColombiaDateOffsetIso(-offset, now);
      const noonColombia = new Date(`${key}T12:00:00-05:00`);
      const rawDay = dayFmt.format(noonColombia).replace('.', '');
      const shortDay = rawDay.charAt(0).toUpperCase() + rawDay.slice(1, 3);
      const point: DayPoint = {
        dateKey: key,
        label: offset === 0 ? 'Hoy' : shortDay,
        fullLabel: fullFmt.format(noonColombia),
        ingresos: 0,
        gastos: 0,
      };
      map.set(key, point);
      ordered.push(point);
    }

    transactions.forEach((tx) => {
      const key = (tx.date || '').slice(0, 10);
      const bucket = map.get(key);
      if (!bucket) return;
      if (tx.type === 'ingreso_venta') {
        bucket.ingresos += tx.amount || 0;
      } else {
        bucket.gastos += tx.amount || 0;
      }
    });

    return ordered;
  }, [transactions]);

  const totals7d = useMemo(() => {
    return data.reduce(
      (acc, d) => ({
        ingresos: acc.ingresos + d.ingresos,
        gastos: acc.gastos + d.gastos,
      }),
      { ingresos: 0, gastos: 0 }
    );
  }, [data]);

  const hasAnyData = totals7d.ingresos > 0 || totals7d.gastos > 0;

  return (
    <section className="bg-white border border-[#E2ECEF] rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold text-slate-900">
            Ingresos vs Gastos · Últimos 7 días
          </h2>
          {!hasAnyData && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              Sin movimientos en los últimos 7 días
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-semibold shrink-0">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            <span>Ingresos</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            <span>Gastos</span>
          </span>
        </div>
      </div>

      <div className={`w-full ${compact ? 'h-[148px]' : 'h-[176px]'}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 6, right: 4, left: 4, bottom: 0 }}
            barGap={3}
            barCategoryGap="24%"
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#EBF2F4"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 600 }}
              dy={4}
            />
            <Tooltip
              cursor={{ fill: '#EAF6F9', opacity: 0.55 }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0]?.payload as DayPoint | undefined;
                if (!row) return null;
                return (
                  <div className="rounded-2xl bg-white border border-[#D4E7EC] shadow-lg px-3 py-2 text-xs space-y-1">
                    <div className="font-bold text-slate-800 capitalize">
                      {row.fullLabel}
                    </div>
                    <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                      <span className="text-emerald-700 font-semibold">Ingresos</span>
                      <span className="font-bold text-emerald-800">
                        {currencySymbol}
                        {Math.round(row.ingresos).toLocaleString('es-CO')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                      <span className="text-rose-600 font-semibold">Gastos</span>
                      <span className="font-bold text-rose-700">
                        {currencySymbol}
                        {Math.round(row.gastos).toLocaleString('es-CO')}
                      </span>
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="ingresos"
              name="Ingresos"
              fill="#10B981"
              radius={[5, 5, 0, 0]}
              maxBarSize={18}
            />
            <Bar
              dataKey="gastos"
              name="Gastos"
              fill="#F43F5E"
              radius={[5, 5, 0, 0]}
              maxBarSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
