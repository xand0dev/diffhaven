export interface Column {
  readonly width: number;
  readonly align?: 'left' | 'right';
}

/** A split-flap board has a fixed number of cells and no mercy for long names. */
export function formatRow(cells: readonly string[], columns: readonly Column[]): string {
  return columns
    .map(({ width, align = 'left' }, index) => {
      const text = (cells[index] ?? '').toUpperCase().slice(0, width);
      return align === 'right' ? text.padStart(width) : text.padEnd(width);
    })
    .join(' ');
}
