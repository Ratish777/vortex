import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTokens } from '../../theme/useTokens';

export interface ProgressRingProps {
  progress?: number; // 0..1
  size?: number;
  strokeWidth?: number;
  color?: string;
}

export function ProgressRing({
  progress = 0.35,
  size = 24,
  strokeWidth = 3,
  color,
}: ProgressRingProps) {
  const { tokens } = useTokens();
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0.05, Math.min(1, progress));
  const offset = circ * (1 - clamped);

  return (
    <View
      style={{ width: size, height: size, transform: [{ rotate: '-90deg' }] }}
      accessibilityLabel={`Progress ${Math.round(clamped * 100)}%`}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tokens.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? tokens.accent}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
