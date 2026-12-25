import { useEffect, useEffectEvent, useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';
import type { OpenFile } from '../app/state.ts';
import { useController } from './context.ts';

/** Every line has the height that the style sheet names, so any line is found without measuring the text above it. */
export const lengthOf = (element: Element, name: '--line' | '--gutter') => parseFloat(getComputedStyle(element).getPropertyValue(name));

/** A text that opens at a line, remembers where it was left, and lets the visitor point at a line. */
export function useReading({ path, line, scrollTop }: OpenFile, topOf: (element: HTMLElement) => number): { scroller: RefObject<HTMLDivElement | null>; onClick: (event: MouseEvent<HTMLDivElement>) => void } {
  const controller = useController();
  const scroller = useRef<HTMLDivElement>(null);

  const settle = useEffectEvent(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTop = scrollTop ?? topOf(element) - element.clientHeight * 0.3;
    controller.reportScroll(element.scrollTop);
    // Someone who comes back stands again at the import they took.
    const origin = scrollTop === null || !line ? null : element.querySelector<HTMLElement>(`[data-imports-at="${line}"] button`);
    (origin ?? element).focus({ preventScroll: true });
    controller.remember();
  });
  useLayoutEffect(() => settle(), [path]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let timer = 0;
    const onScroll = () => {
      controller.reportScroll(element.scrollTop);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => controller.remember(), 250);
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener('scroll', onScroll);
    };
  }, [controller]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement) || event.target.closest('button')) return;
    const row = event.target.closest<HTMLElement>('[data-line]');
    const element = scroller.current;
    if (!row || !element) return;
    const gutter = event.clientX - element.getBoundingClientRect().left;
    if (gutter < lengthOf(element, '--gutter')) controller.selectLine(Number(row.dataset.line));
  };
  return { scroller, onClick };
}
