declare module 'virtual:demo-port' {
  const port: {
    readonly snapshot: import('../domain/types.ts').Snapshot;
    readonly contents: Readonly<Record<string, string>>;
  };
  export default port;
}
