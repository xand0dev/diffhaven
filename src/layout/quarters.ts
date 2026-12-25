import { hash32 } from '../domain/random.ts';
import { roleOf } from '../domain/roles.ts';
import type { Character } from '../domain/types.ts';
import type { BlockPlan, District } from './districts.ts';
import { QUARTER, TONES } from './metrics.ts';

/** A part of a district with water all around. Small districts have one, large ones several with narrow canals between them. */
export interface Quarter {
  readonly id: string;
  /** The folder that all blocks of the quarter share. */
  readonly label: string;
  readonly district: number;
  readonly character: Character;
  readonly blocks: readonly BlockPlan[];
  readonly unitCount: number;
  /** Which quarters were painted together: those of one folder, but never many of them. */
  readonly paint: number;
  /** Colour family, 0 to `TONES` - 1. In a town it also decides how the streets are laid out. */
  readonly tone: number;
  /** Decides small matters of taste: how long the rows are, which side has a beach. */
  readonly seed: number;
}

/** Folders in which people try things out. */
const PLAY = /(^|\/)(examples?|demos?|playgrounds?|samples?|templates?|sandbox(es)?|starters?|showcase|tutorials?|benchmarks?)(\/|$)/i;

type Trait = Exclude<Character, 'market' | 'town'>;
const TRAITS: Readonly<Record<Trait, (path: string) => boolean>> = {
  gardens: (path) => roleOf(path) === 'document',
  shipyard: (path) => roleOf(path) === 'test',
  docks: (path) => roleOf(path) === 'resource',
  village: (path) => PLAY.test(path),
};
type Shares = Readonly<Record<Trait, number>>;

/** A trait counts from this share of the files on, and only where it is this much more common than in the whole project. */
const LEAST = 0.3;
const UNUSUAL = 1.5;
/** What so many files of a project have is nothing special anywhere in it. */
const COMMON = 0.45;

const pathsOf = (blocks: readonly BlockPlan[]): string[] => blocks.flatMap(({ units }) => units.flatMap(({ paths }) => paths));

function sharesOf(paths: readonly string[]): Shares {
  const share = (is: (path: string) => boolean) => paths.filter(is).length / Math.max(1, paths.length);
  return { gardens: share(TRAITS.gardens), shipyard: share(TRAITS.shipyard), docks: share(TRAITS.docks), village: share(TRAITS.village) };
}

/**
 * What a quarter is like follows from what stands out in it, compared with the project as a whole: where every folder holds examples,
 * an example is nothing special. Nothing about it is made up.
 */
export function characterOf(label: string, own: Shares, whole: Shares): Character {
  if (label === '') return 'market';
  let best: Character = 'town';
  let most = 0;
  for (const trait of Object.keys(TRAITS) as Trait[]) {
    const [here, everywhere] = [own[trait], Math.max(0.02, whole[trait])];
    if (here < LEAST || here < everywhere * UNUSUAL || everywhere > COMMON) continue;
    const value = here * Math.sqrt(here / everywhere);
    if (value > most) [best, most] = [trait, value];
  }
  return best;
}

/** All quarters of all districts, in the order of the districts. */
export function planQuarters(districts: readonly District[]): Quarter[] {
  const whole = sharesOf(districts.flatMap(({ blocks }) => pathsOf(blocks)));
  let paint = 0;
  return districts.flatMap((district, index) => {
    const quarters = quartersOf(district, index, whole, paint);
    paint = (quarters.at(-1)?.paint ?? paint) + 1;
    return quarters;
  });
}

/** This many quarters of a district look alike. A whole town in one colour would be dull, and nobody could say where in it they are. */
const ALIKE = 3;

/** Cuts a district where one folder ends and the next one begins, as evenly as that allows. */
function quartersOf(district: District, index: number, whole: Shares, firstPaint: number): Quarter[] {
  const count = Math.max(1, Math.round(district.unitCount / QUARTER));
  const parts: BlockPlan[][] = [[]];
  let left = district.unitCount;
  let size = 0;
  district.blocks.forEach((block, i) => {
    const target = (left + size) / (count - parts.length + 1);
    const before = district.blocks[i - 1];
    const breaks = before && branchOf(before.folder, district.label) !== branchOf(block.folder, district.label);
    const full = size + block.units.length / 2 > target * (breaks ? 0.72 : 1.12);
    if (size > 0 && full && parts.length < count) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1)?.push(block);
    size += block.units.length;
    left -= block.units.length;
  });
  return parts.map((blocks, i) => {
    const id = parts.length === 1 ? district.id : `${district.id}#${i}`;
    const paint = firstPaint + Math.floor(i / ALIKE);
    return {
      id,
      label: parts.length === 1 ? district.label : common(blocks.map(({ folder }) => folder), district.label),
      district: index,
      character: characterOf(district.label, sharesOf(pathsOf(blocks)), whole),
      blocks,
      paint,
      tone: paint % TONES,
      unitCount: blocks.reduce((sum, { units }) => sum + units.length, 0),
      seed: hash32(id),
    };
  });
}

/** The folder one step below the district. */
const branchOf = (folder: string, district: string): string => folder.slice(0, district === '' ? 0 : district.length + 1) + (folder.slice(district.length + 1).split('/')[0] ?? '');

function common(folders: readonly string[], district: string): string {
  let steps = folders[0]?.split('/') ?? [];
  for (const folder of folders) {
    const own = folder.split('/');
    const differs = steps.findIndex((step, i) => own[i] !== step);
    if (differs >= 0) steps = steps.slice(0, differs);
  }
  const shared = steps.join('/');
  return shared.length > district.length ? shared : district;
}
