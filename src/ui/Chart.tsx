import { memo } from 'react';
import type { VoyageReport } from '../app/state.ts';
import type { CityLayout } from '../domain/types.ts';
import { PIER_LENGTH } from '../layout/metrics.ts';

const MARGIN = 46;

/** The harbour as a pilot sees it on the chart table: islands, bridges, piers, and one lit island where the course ends. */
export function Chart({ layout, report, target }: { layout: CityLayout; report: VoyageReport | null; target: number | null }) {
  const { bounds } = layout;
  const [width, height] = [bounds.maxX - bounds.minX + 2 * MARGIN, bounds.maxZ - bounds.minZ + 2 * MARGIN];
  const unit = Math.max(width, height) / 100;
  return (
    <svg className="chart" viewBox={`${bounds.minX - MARGIN} ${bounds.minZ - MARGIN} ${width} ${height}`} aria-hidden="true">
      <Land layout={layout} target={target} unit={unit} />
      {report && (
        <g className="chart__boat" style={{ transform: `translate(${report.x}px, ${report.z}px) rotate(${(180 - (report.heading * 180) / Math.PI).toFixed(0)}deg)` }}>
          <path d={`M0 ${-4.6 * unit} L${2.6 * unit} ${3.4 * unit} L0 ${1.8 * unit} L${-2.6 * unit} ${3.4 * unit} Z`} />
        </g>
      )}
    </svg>
  );
}

const Land = memo(function Land({ layout, target, unit }: { layout: CityLayout; target: number | null; unit: number }) {
  return (
    <>
      {layout.bridges.map(({ a, b }) => (
        <line key={`${a.x}:${a.z}:${b.x}:${b.z}`} x1={a.x} y1={a.z} x2={b.x} y2={b.z} strokeWidth={unit * 0.9} />
      ))}
      {layout.piers.map(({ position: { x, z } }) => (
        <line key={`${x}:${z}`} x1={x} y1={z - PIER_LENGTH} x2={x} y2={z + PIER_LENGTH / 2} strokeWidth={unit * 1.4} />
      ))}
      {layout.islands.map(({ index, rect }) => (
        <rect key={index} x={rect.minX} y={rect.minZ} width={rect.maxX - rect.minX} height={rect.maxZ - rect.minZ} rx={unit} data-target={index === target || undefined} />
      ))}
    </>
  );
});
