import React, { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

/** A glossy soap bubble, the Frutiger Aero signature. Same gradient everywhere, so a shared id is fine. */
export const Bubble = memo(function Bubble({ size, burst = 0 }: { size: number; burst?: number }) {
  const r = size / 2;
  if (burst > 0) {
    // Popping: a thin ring that expands and fades.
    return (
      <Svg width={size * 1.8} height={size * 1.8} style={{ marginLeft: -size * 0.4, marginTop: -size * 0.4 }}>
        <Circle
          cx={size * 0.9}
          cy={size * 0.9}
          r={r * (1 + burst * 0.7)}
          stroke="#FFFFFF"
          strokeWidth={Math.max(1, 2.5 * (1 - burst))}
          fill="none"
          opacity={1 - burst}
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="aeroBubble" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.02" />
          <Stop offset="0.68" stopColor="#BDEBFF" stopOpacity="0.12" />
          <Stop offset="0.9" stopColor="#7FD4FF" stopOpacity="0.5" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.9" />
        </RadialGradient>
      </Defs>
      <Circle cx={r} cy={r} r={r - 0.5} fill="url(#aeroBubble)" />
      <Ellipse cx={r * 0.68} cy={r * 0.58} rx={r * 0.3} ry={r * 0.18} fill="#FFFFFF" opacity={0.85} transform={`rotate(-35 ${r * 0.68} ${r * 0.58})`} />
      <Circle cx={r * 1.42} cy={r * 1.38} r={r * 0.09} fill="#FFFFFF" opacity={0.55} />
    </Svg>
  );
});
