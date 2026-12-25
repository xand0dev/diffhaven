declare module 'virtual:demo-port' {
  interface Port {
    readonly snapshot: import('../domain/types.ts').Snapshot;
    readonly contents: Readonly<Record<string, string>>;
  }
  const ports: { readonly port: Port; readonly change: Port };
  export default ports;
}
