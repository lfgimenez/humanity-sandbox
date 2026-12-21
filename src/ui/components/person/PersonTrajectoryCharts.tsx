import React, { useMemo } from 'react';
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';
import { CHART } from '../../theme/chartColors';

interface PersonTrajectoryChartsProps {
  selectedDetails: SelectedPersonDetails | null;
  viewYear: number;
}

/** Trajetória individual: saúde, felicidade, renda e patrimônio ao longo dos anos (D-16: saiu de PersonPanel). */
export const PersonTrajectoryCharts: React.FC<PersonTrajectoryChartsProps> = ({ selectedDetails, viewYear }) => {
  const chartSeries = useMemo(() => {
    if (!selectedDetails) return [];
    return selectedDetails.snapshots.map((s) => ({
      year: s.year,
      saude: Math.round(s.health),
      felicidade: Math.round(s.happiness),
      renda: Math.round(s.annualIncome),
      patrimonio: Math.round(s.wealth),
    }));
  }, [selectedDetails]);

  if (chartSeries.length <= 1) return null;
  return (
  <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface p-2.5">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
      Trajetória individual (Saúde, Felicidade & Renda)
    </div>
    <div className="h-28 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
          <XAxis dataKey="year" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{
              fontSize: '11px',
              backgroundColor: CHART.surface,
              borderColor: CHART.border,
              color: CHART.ink,
            }}
          />
          <ReferenceLine x={viewYear} stroke={CHART.now} strokeDasharray="3 3" />
          <Line type="monotone" dataKey="saude" name="Saúde" stroke={CHART.green} dot={false} strokeWidth={1.8} />
          <Line type="monotone" dataKey="felicidade" name="Felicidade" stroke={CHART.blue} dot={false} strokeWidth={1.8} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  
    <div className="h-24 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
          <XAxis dataKey="year" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{
              fontSize: '11px',
              backgroundColor: CHART.surface,
              borderColor: CHART.border,
              color: CHART.ink,
            }}
          />
          <ReferenceLine x={viewYear} stroke={CHART.now} strokeDasharray="3 3" />
          <Line type="monotone" dataKey="renda" name="Renda (US$)" stroke={CHART.orange} dot={false} strokeWidth={1.8} />
          <Line type="monotone" dataKey="patrimonio" name="Patrimônio (US$)" stroke={CHART.pink} dot={false} strokeWidth={1.5} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </div>
  );
};
