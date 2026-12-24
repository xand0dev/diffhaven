/** Small enough to read before the coffee is ready. */
export function check(name: string, condition: boolean): void {
  if (!condition) throw new Error(`Failed: ${name}`);
}

export function equal<T>(name: string, actual: T, expected: T): void {
  check(`${name} (got ${String(actual)}, wanted ${String(expected)})`, Object.is(actual, expected));
}
