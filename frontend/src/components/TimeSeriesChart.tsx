import React, { useMemo } from 'react';

interface TimeSeriesChartProps {
  data: { [key: string]: number[] };
  width?: number;
  height?: number;
}

const TimeSeriesChart: React.FC<TimeSeriesChartProps> = ({ data, width = 600, height = 300 }) => {
  const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

  const chartData = useMemo(() => {
    const series: { name: string; values: number[]; color: string }[] = [];
    let maxValue = Number.MIN_VALUE;
    let minValue = Number.MAX_VALUE;
    let maxLength = 0;

    Object.entries(data).forEach(([key, values], index) => {
      if (Array.isArray(values) && values.length > 0) {
        series.push({
          name: key,
          values: values,
          color: colors[index % colors.length],
        });
        maxValue = Math.max(maxValue, ...values);
        minValue = Math.min(minValue, ...values);
        maxLength = Math.max(maxLength, values.length);
      }
    });

    const padding = (maxValue - minValue) * 0.1 || 1;
    const yMin = minValue - padding;
    const yMax = maxValue + padding;

    return { series, yMin, yMax, maxLength };
  }, [data]);

  const { series, yMin, yMax, maxLength } = chartData;

  const getY = (value: number) => {
    const range = yMax - yMin;
    return height - 40 - ((value - yMin) / range) * (height - 60);
  };

  const getX = (index: number) => {
    return 50 + (index / (maxLength - 1 || 1)) * (width - 70);
  };

  const generatePath = (values: number[]) => {
    if (values.length === 0) return '';
    
    let path = `M ${getX(0)} ${getY(values[0])}`;
    for (let i = 1; i < values.length; i++) {
      path += ` L ${getX(i)} ${getY(values[i])}`;
    }
    return path;
  };

  const yTicks = useMemo(() => {
    const ticks = [];
    const range = yMax - yMin;
    const tickCount = 5;
    for (let i = 0; i <= tickCount; i++) {
      const value = yMin + (range * i) / tickCount;
      ticks.push(value);
    }
    return ticks;
  }, [yMin, yMax]);

  if (series.length === 0) {
    return (
      <div className="bg-gray-50 rounded-lg p-4 text-center text-gray-500">
        无有效数据可展示
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg p-4">
      <svg width={width} height={height} className="mx-auto">
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`gradient-${i}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        
        <line x1="50" y1="20" x2="50" y2={height - 20} stroke="#E5E7EB" strokeWidth="1" />
        <line x1="50" y1={height - 20} x2={width - 20} y2={height - 20} stroke="#E5E7EB" strokeWidth="1" />
        
        {yTicks.map((tick, i) => {
          const y = getY(tick);
          return (
            <React.Fragment key={i}>
              <line x1="45" y1={y} x2="50" y2={y} stroke="#D1D5DB" strokeWidth="1" />
              <text x="40" y={y + 4} textAnchor="end" className="text-xs fill-gray-500" fontSize="10">
                {tick.toFixed(2)}
              </text>
            </React.Fragment>
          );
        })}
        
        {series.map((s, i) => (
          <path
            key={i}
            d={generatePath(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        
        {series.map((s, i) => (
          <path
            key={`area-${i}`}
            d={`${generatePath(s.values)} L ${getX(s.values.length - 1)} ${height - 20} L 50 ${height - 20} Z`}
            fill={`url(#gradient-${i})`}
          />
        ))}
        
        {series.map((s, i) => (
          <g key={`legend-${i}`} transform={`translate(${50 + i * 120}, ${height - 35})`}>
            <rect x="0" y="0" width="12" height="4" fill={s.color} rx="2" />
            <text x="18" y="4" className="text-xs fill-gray-700" fontSize="10">
              {s.name}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export default TimeSeriesChart;