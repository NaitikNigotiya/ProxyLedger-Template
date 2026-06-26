import React from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { AVATAR_COLORS } from '../../lib/utils';

interface FriendVolumeData {
  name: string;
  value: number; // exchange volume count
}

interface FriendBarChartProps {
  data: FriendVolumeData[];
  height?: number;
}

export const FriendBarChart: React.FC<FriendBarChartProps> = ({ 
  data, 
  height = 300 
}) => {
  if (!data || data.length === 0) {
    return (
      <div 
        className="flex-center" 
        style={{ height, color: 'var(--text-light)', fontSize: '14px' }}
      >
        No friend exchange logs
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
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
            {payload[0].payload.name}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 600, margin: '4px 0 0' }}>
            Total proxies: {payload[0].value}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 10, right: 20, left: 30, bottom: 5 }}
        >
          <XAxis 
            type="number" 
            stroke="var(--text-light)" 
            fontSize={11}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <YAxis 
            dataKey="name" 
            type="category" 
            stroke="var(--text-secondary)" 
            fontSize={12}
            fontWeight={600}
            tickLine={false}
            axisLine={false}
            width={90}
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="value" name="Exchanges" radius={[0, 4, 4, 0]}>
            {data.map((entry, index) => (
              <Cell 
                key={`cell-${index}`} 
                fill={AVATAR_COLORS[index % AVATAR_COLORS.length]} 
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
export default FriendBarChart;
