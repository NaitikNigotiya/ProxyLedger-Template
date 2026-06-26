import React from 'react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  Tooltip, 
  ResponsiveContainer,
  Legend
} from 'recharts';
import { AVATAR_COLORS } from '../../lib/utils';

interface PieData {
  name: string;
  value: number;
}

interface SubjectPieChartProps {
  data: PieData[];
  height?: number;
}

export const SubjectPieChart: React.FC<SubjectPieChartProps> = ({ 
  data, 
  height = 300 
}) => {
  if (!data || data.length === 0) {
    return (
      <div 
        className="flex-center" 
        style={{ height, color: 'var(--text-light)', fontSize: '14px' }}
      >
        No course activity logs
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
            {payload[0].name}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 600, margin: '4px 0 0' }}>
            Volume: {payload[0].value} proxies
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip content={<CustomTooltip />} />
          <Legend 
            verticalAlign="bottom" 
            height={36} 
            iconSize={8}
            iconType="circle"
            wrapperStyle={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}
          />
          <Pie
            data={data}
            cx="50%"
            cy="45%"
            innerRadius={60}
            outerRadius={80}
            paddingAngle={4}
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell 
                key={`cell-${index}`} 
                fill={AVATAR_COLORS[index % AVATAR_COLORS.length]} 
                stroke="var(--card)"
                strokeWidth={2}
              />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};
export default SubjectPieChart;
