/** Who imports whom in one snapshot, as far as the files could be read. */

export interface ImportFact {
  readonly specifier: string;
  /** 1-based line of the specifier. */
  readonly line: number;
  readonly kind: 'import' | 'reexport' | 'dynamic';
  /** Names as the target exports them. `*` is everything; nothing at all is an import for its effects. */
  readonly names: readonly string[];
  /** For a re-export: the names under which they go on, in the same order. */
  readonly as: readonly string[];
  readonly typeOnly: boolean;
}

/** A top-level declaration or statement: the names it makes, its lines, and which other parts of the file it mentions. */
export interface Part {
  readonly names: readonly string[];
  readonly from: number;
  readonly to: number;
  readonly uses: readonly string[];
  /** Lines that nobody outside can see: bodies of functions, private members, values. The rest is how the part is used. */
  readonly inner: readonly (readonly [from: number, to: number])[];
  /** Members that may join the part without a word to anybody who uses it: those of a class, and optional ones. */
  readonly extra: readonly (readonly [from: number, to: number])[];
  /** What a class or a type is made of, constructors aside. */
  readonly members: readonly Member[];
}

export interface Member {
  readonly name: string;
  readonly from: number;
  readonly to: number;
  /** Whoever builds a value of this type has to give it. */
  readonly required: boolean;
}

export interface FileFacts {
  readonly imports: readonly ImportFact[];
  readonly parts: readonly Part[];
  /** Exported name to the local name behind it; an empty string when it comes from another file. */
  readonly exports: Readonly<Record<string, string>>;
  /** The list of exports is complete. CommonJS and `export *` leave it open. */
  readonly closed: boolean;
  /** Names of members that the file reads, writes or defines anywhere, and the keys of the objects that it builds. */
  readonly mentions: readonly string[];
  readonly builds: readonly string[];
}

/** One import seen from the file that is imported. */
export interface Use {
  /** The file that imports. */
  readonly path: string;
  readonly line: number;
  readonly names: readonly string[];
  readonly as: readonly string[];
  readonly kind: ImportFact['kind'];
}

export interface ImportGraph {
  /** Imported file to its users, sorted by path and line. */
  readonly users: ReadonlyMap<string, readonly Use[]>;
  /** File to the files it imports. */
  readonly targets: ReadonlyMap<string, readonly string[]>;
  /** Imports that would be right if removed or renamed files were still there: old path to its users. */
  readonly lost: ReadonlyMap<string, readonly Use[]>;
  readonly facts: ReadonlyMap<string, FileFacts>;
  /** Files that hold imports, and how many of them were read. */
  readonly total: number;
  readonly read: number;
}
