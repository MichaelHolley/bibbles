export type Random = () => number;

/** Seeded (mulberry32), so the tree grows into the same shape on every visit. */
export function createRandom(seed: number): Random {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const between = (random: Random, min: number, max: number) => min + random() * (max - min);
