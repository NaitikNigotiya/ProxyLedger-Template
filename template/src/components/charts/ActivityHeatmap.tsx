import React, { useMemo, useState } from 'react';
import { Transaction } from '../../types';

interface ActivityHeatmapProps {
  transactions: Transaction[];
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ transactions }) => {
  const [hoveredCell, setHoveredCell] = useState<{
    dateStr: string;
    count: number;
    x: number;
    y: number;
  } | null>(null);

  // Generate date list for the last 365 days
  const calendarData = useMemo(() => {
    const days = [];
    const today = new Date();
    
    // Start from 364 days ago so today is the last cell
    const startDate = new Date();
    startDate.setDate(today.getDate() - 364);

    // Group transactions by YYYY-MM-DD
    const txCounts: { [key: string]: number } = {};
    transactions.forEach(t => {
      txCounts[t.date] = (txCounts[t.date] || 0) + (t.quantity || 1);
    });

    const currentDate = new Date(startDate);
    while (currentDate <= today) {
      const dateStr = currentDate.toISOString().split('T')[0];
      days.push({
        date: new Date(currentDate),
        dateStr,
        count: txCounts[dateStr] || 0
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return days;
  }, [transactions]);

  // Group days into columns (weeks)
  const columns = useMemo(() => {
    const cols: { date: Date; dateStr: string; count: number }[][] = [];
    let currentWeek: typeof calendarData = [];

    calendarData.forEach((day, index) => {
      // If it's Sunday (day 0) and we already have items in the week, start a new week
      // Or if it's the very first item
      const dayOfWeek = day.date.getDay(); // 0 = Sunday, 6 = Saturday
      
      if (dayOfWeek === 0 && currentWeek.length > 0) {
        cols.push(currentWeek);
        currentWeek = [];
      }
      
      currentWeek.push(day);
      
      // If it's the last item, push the remaining week
      if (index === calendarData.length - 1) {
        cols.push(currentWeek);
      }
    });

    return cols;
  }, [calendarData]);

  // Months labels positioning
  const monthLabels = useMemo(() => {
    const labels: { text: string; colIndex: number }[] = [];
    let prevMonth = -1;

    columns.forEach((week, colIdx) => {
      const firstDayOfWeek = week[0];
      if (firstDayOfWeek) {
        const month = firstDayOfWeek.date.getMonth();
        if (month !== prevMonth) {
          prevMonth = month;
          labels.push({
            text: firstDayOfWeek.date.toLocaleString('default', { month: 'short' }),
            colIndex: colIdx
          });
        }
      }
    });

    return labels;
  }, [columns]);

  const getCellColor = (count: number) => {
    if (count === 0) return 'var(--border)';
    if (count === 1) return 'var(--primary-light)';
    return 'var(--primary)';
  };

  const cellSize = 10;
  const gap = 2.5;

  return (
    <div style={{ position: 'relative', width: '100%', overflowX: 'auto', padding: '10px 0' }}>
      <svg 
        width={columns.length * (cellSize + gap) + 30} 
        height={7 * (cellSize + gap) + 24} 
        style={{ overflow: 'visible', margin: '0 auto', display: 'block' }}
      >
        {/* Month labels */}
        {monthLabels.map((label, idx) => (
          <text
            key={idx}
            x={label.colIndex * (cellSize + gap) + 20}
            y={12}
            fontSize={9}
            fontWeight={600}
            fill="var(--text-light)"
          >
            {label.text}
          </text>
        ))}

        {/* Day of week labels (left margin) */}
        {['Mon', 'Wed', 'Fri'].map((day, idx) => (
          <text
            key={idx}
            x={0}
            y={(idx * 2 + 1) * (cellSize + gap) + 24}
            fontSize={9}
            fontWeight={600}
            fill="var(--text-light)"
          >
            {day}
          </text>
        ))}

        {/* Calendar Grid */}
        {columns.map((week, colIdx) => (
          <g key={colIdx} transform={`translate(${colIdx * (cellSize + gap) + 25}, 18)`}>
            {week.map((day) => {
              // Y position is determined by day of week (Sunday = 0, Saturday = 6)
              // But let's align Monday = 0 to Sunday = 6 for standard layouts
              const dayOfWeek = (day.date.getDay() + 6) % 7;
              const y = dayOfWeek * (cellSize + gap);

              return (
                <rect
                  key={day.dateStr}
                  x={0}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={2}
                  fill={getCellColor(day.count)}
                  style={{ cursor: 'pointer', transition: 'fill 0.2s ease' }}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const svgRect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (svgRect) {
                      setHoveredCell({
                        dateStr: day.dateStr,
                        count: day.count,
                        x: rect.left - svgRect.left + cellSize / 2,
                        y: rect.top - svgRect.top - 34
                      });
                    }
                  }}
                  onMouseLeave={() => setHoveredCell(null)}
                />
              );
            })}
          </g>
        ))}
      </svg>

      {/* Floating Tooltip */}
      {hoveredCell && (
        <div
          style={{
            position: 'absolute',
            left: `${hoveredCell.x}px`,
            top: `${hoveredCell.y}px`,
            transform: 'translateX(-50%)',
            backgroundColor: 'var(--text-primary)',
            color: 'var(--card)',
            padding: '4px 8px',
            borderRadius: 'var(--radius-sm)',
            fontSize: '11px',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            boxShadow: 'var(--shadow-md)',
            pointerEvents: 'none',
            zIndex: 10
          }}
        >
          {hoveredCell.count === 0 
            ? `No proxies on ${hoveredCell.dateStr}`
            : `${hoveredCell.count} ${hoveredCell.count === 1 ? 'proxy' : 'proxies'} on ${hoveredCell.dateStr}`}
        </div>
      )}
    </div>
  );
};
export default ActivityHeatmap;
