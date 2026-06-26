import React from 'react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';

interface TrendData {
  label: string;
  given: number;
  received: number;
}

interface GivenReceivedTrendChartProps {
  data: TrendData[];
  height?: number;
}

export const GivenReceivedTrendChart: React.FC<GivenReceivedTrendChartProps> = ({ 
  data, 
  height = 300 
}) => {
  if (!data || data.length === 0) {
    return (
      <div 
        className="flex-center" 
        style={{ height, color: 'var(--text-light)', fontSize: '14px' }}
      >
        No activity trend data recorded
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div 
          style={{ 
            backgroundColor: 'var(--card)', 
            border: '1px solid var(--border)', 
            borderRadius: 'var(--radius-md)', 
            padding: '12px 16px',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <p style={{ fontWeight: 700, margin: 0, fontSize: '12px', color: 'var(--text-primary)' }}>{label}</p>
          <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
            <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
              Given Trend: {payload[0].value}
            </span>
            <span style={{ color: 'var(--info)', fontWeight: 600 }}>
              Received Trend: {payload[1].value}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis 
            dataKey="label" 
            stroke="var(--text-light)" 
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis 
            stroke="var(--text-light)" 
            fontSize={11}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend 
            verticalAlign="top" 
            height={36} 
            iconSize={8}
            iconType="circle"
            wrapperStyle={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}
          />
          <Line 
            type="monotone" 
            dataKey="given" 
            name="Given" 
            stroke="var(--primary)" 
            strokeWidth={3}
            dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }}
            activeDot={{ r: 6 }}
          />
          <Line 
            type="monotone" 
            dataKey="received" 
            name="Received" 
            stroke="var(--info)" 
            strokeWidth={3}
            dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
export default GivenReceivedTrendChart;
