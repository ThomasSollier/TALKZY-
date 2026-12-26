import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { C } from './theme.ts';

/** Symbole TALKZY : une bulle de voix (onde sonore) entre deux ondes radio. */
export function Logo({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Logo TALKZY">
      <Circle cx="50" cy="50" r="50" fill={C.card} />
      <Path d="M32 26h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H50L36 82V70h-4a10 10 0 0 1-10-10V36a10 10 0 0 1 10-10Z" fill={C.turquoise} />
      {[[34, 12], [43, 24], [52, 32], [61, 18]].map(([x, h]) => (
        <Rect key={x} x={x} y={48 - h / 2} width="5" height={h} rx="2.5" fill={C.night} />
      ))}
      <Path d="M14 36q-6 12 0 24M86 36q6 12 0 24" stroke={C.green} strokeWidth="4" strokeLinecap="round" fill="none" />
    </Svg>
  );
}
