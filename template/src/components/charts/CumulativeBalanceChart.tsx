import React from 'react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

interface BalancePoint {
  label: string; // date formatted
  balance: number;
}

interface CumulativeBalanceChartProps {
  data: BalancePoint[];
  height?: number;
}

export const CumulativeBalanceChart: React.FC<CumulativeBalanceChartProps> = ({ 
  data, 
  height = 300 
}) => {
  if (!data || data.length === 0) {
    return (
      <div 
        className="flex-center" 
        style={{ height, color: 'var(--text-light)', fontSize: '14px' }}
      >
        No transaction logs to compute balance trend
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const val = payload[0].value;
      const displayVal = val > 0 ? `+${val}` : val;
      const valColor = val > 0 ? 'var(--success)' : val < 0 ? 'var(--danger)' : 'var(--text-primary)';
      
      return (
        <div 
          style={{ 
            backgroundColor: 'var(--card)', 
            border: '1px solid var(--border)', 
            borderRadius: 'var(--radius-md)', 
            padding: '10px 14px',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <p style={{ fontWeight: 700, margin: 0, fontSize: '12px', color: 'var(--text-primary)' }}>
            {payload[0].payload.label}
          </p>
          <p style={{ fontSize: '14px', color: valColor, fontWeight: 700, margin: '4px 0 0' }}>
            Net Balance: {displayVal}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
        >
          <defs>
            <linearGradient id="balanceGlow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.25}/>
              <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0}/>
            </linearGradient>
          </defs>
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
          <Area 
            type="monotone" 
            dataKey="balance" 
            stroke="var(--primary)" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#balanceGlow)" 
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
export default CumulativeBalanceChart;
