// Small details for the Beach player's existing flat, animated seaside.
// All motion shares the player's clock, so it rests with the waves.
import React, { useMemo } from 'react';
import { Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

const FISH_BODY = 'M-15 0 C-11 -7 -2 -9 6 -5 C12 -2 14 0 15 0 C12 5 5 8 -3 7 C-9 6 -13 3 -15 0 Z';
const FISH_TAIL = 'M-13 0 C-17 -4 -20 -5 -23 -5 C-21 -2 -21 2 -23 5 C-19 5 -16 4 -13 0 Z';
const FISH_FIN = 'M-3 -5 Q0 -11 5 -8 L7 -4 Z';
const SHELL = 'M-12 4 C-15 -1 -13 -7 -9 -8 C-7 -11 -4 -11 -2 -9 C0 -12 3 -11 5 -8 C9 -9 13 -5 12 0 Q12 3 9 5 Q0 10 -9 5 Z';
const SHELL_LINES = 'M0 7 L0 -8 M0 7 Q-3 0 -8 -7 M0 7 Q3 0 8 -6';

// Deterministic per song: placements change between tracks but never jump during a render.
function variation(seed: string, index: number) {
  let hash = 2166136261 ^ index;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  return ((hash >>> 0) % 1000) / 999 - 0.5;
}

type Paths = { body: NonNullable<ReturnType<typeof Skia.Path.MakeFromSVGString>>; tail: NonNullable<ReturnType<typeof Skia.Path.MakeFromSVGString>>; fin: NonNullable<ReturnType<typeof Skia.Path.MakeFromSVGString>> };

function Fish({ x, y, size, phase, color, time, paths }: { x: number; y: number; size: number; phase: number; color: string; time: SharedValue<number>; paths: Paths }) {
  const transform = useDerivedValue(() => {
    const t = time.value;
    return [
      { translateX: x + Math.sin((t * 2 * Math.PI) / 15 + phase) * 12 },
      { translateY: y + Math.sin((t * 2 * Math.PI) / 11 + phase) * 4 },
      { rotate: Math.sin((t * 2 * Math.PI) / 15 + phase) * 0.07 },
      { scale: size },
    ];
  });
  const tail = useDerivedValue(() => [{ scaleX: 0.78 + Math.cos((time.value * 2 * Math.PI) / 3 + phase) * 0.22 }]);
  return (
    <Group transform={transform} opacity={0.82}>
      <Path path={paths.tail} color={color} transform={tail} />
      <Path path={paths.body} color={color} />
      <Path path={paths.fin} color={color} opacity={0.7} />
      <Circle cx={8} cy={-1} r={1.15} color="rgba(32,62,65,0.75)" />
    </Group>
  );
}

export function BeachFish({ length, height, color, time, seed }: { length: number; height: number; color: string; time: SharedValue<number>; seed: string }) {
  const paths = useMemo(() => ({ body: Skia.Path.MakeFromSVGString(FISH_BODY), tail: Skia.Path.MakeFromSVGString(FISH_TAIL), fin: Skia.Path.MakeFromSVGString(FISH_FIN) }), []);
  if (!paths.body || !paths.tail || !paths.fin) return null;
  const fishPaths = paths as Paths;
  return (
    <Group>
      <Fish x={-length * (0.7 + variation(seed, 1) * 0.05)} y={Math.max(95, height * 0.16)} size={1.3} phase={0} color={color} time={time} paths={fishPaths} />
      <Fish x={-length * (0.44 + variation(seed, 2) * 0.05)} y={Math.max(110, height * 0.14)} size={0.98} phase={1.8} color={color} time={time} paths={fishPaths} />
      <Fish x={-length * (0.57 + variation(seed, 3) * 0.05)} y={Math.max(145, height * 0.22)} size={0.67} phase={3.5} color={color} time={time} paths={fishPaths} />
    </Group>
  );
}

export function BeachShells({ length, time, seed }: { length: number; time: SharedValue<number>; seed: string }) {
  const paths = useMemo(() => ({ shell: Skia.Path.MakeFromSVGString(SHELL), lines: Skia.Path.MakeFromSVGString(SHELL_LINES) }), []);
  const glint = useDerivedValue(() => 0.28 + 0.3 * (0.5 + 0.5 * Math.sin((time.value * 2 * Math.PI) / 11)));
  if (!paths.shell || !paths.lines) return null;
  return (
    <Group>
      {[{ x: -length * (0.25 + variation(seed, 4) * 0.05), y: -39, r: -0.28, s: 1.24 }, { x: -length * (0.57 + variation(seed, 5) * 0.05), y: -38, r: 0.18, s: 0.92 }, { x: -length * (0.82 + variation(seed, 6) * 0.05), y: -39, r: 0.35, s: 0.64 }].map((shell) => (
        <Group key={shell.x} transform={[{ translateX: shell.x }, { translateY: shell.y }, { rotate: shell.r }, { scale: shell.s }]}>
          <Path path={paths.shell!} color="#B98B67" transform={[{ translateY: 2 }]} />
          <Path path={paths.shell!} color="#F9E6CA" />
          <Path path={paths.lines!} color="#D49E88" style="stroke" strokeWidth={1.2} strokeCap="round" opacity={0.8} />
          <Circle cx={-4} cy={-5} r={1.8} color="#FFFFFF" opacity={glint} />
        </Group>
      ))}
    </Group>
  );
}
