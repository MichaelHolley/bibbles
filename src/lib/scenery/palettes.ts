import { Color } from 'three';

export type Mood = 'oat' | 'ember';

const hex = {
	oat: {
		zenith: '#4f98c4',
		horizon: '#ffdcb0',
		cloud: '#fff0dc',
		cloudShade: '#c7a9b8',
		fog: '#f0cfae',
		orb: '#fffbe8',
		glow: '#ffb765',
		water: '#3f7f8c',
		ridge: '#6d86a3',
		key: '#ffc988',
		skyFill: '#c3d6ee',
		groundFill: '#8f7a52',
		window: '#ffdf9e',
		lantern: '#fff0cf',
		mote: '#ffe9b0'
	},
	ember: {
		zenith: '#101a3a',
		horizon: '#8a5f78',
		cloud: '#8d6a86',
		cloudShade: '#38365c',
		fog: '#514d70',
		orb: '#fff3da',
		glow: '#c98a8a',
		water: '#1d2f52',
		ridge: '#272c52',
		key: '#a9b6f2',
		skyFill: '#6675b4',
		groundFill: '#40364a',
		window: '#ffb04f',
		lantern: '#ffc166',
		mote: '#ffd36b'
	}
};

const levels = {
	oat: { keyLight: 4.6, fill: 2, stars: 0, orbSize: 0.028, lantern: 0.12, motes: 0.35, mist: 0.3 },
	ember: { keyLight: 1.7, fill: 1.5, stars: 1, orbSize: 0.023, lantern: 1, motes: 1, mist: 0.16 }
};

export type Tint = keyof typeof hex.oat;
export type Level = keyof typeof levels.oat;

/** Shared, mutated in place, so shader uniforms can hold references to these colours. */
export class Palette {
	readonly tints: Record<Tint, Color>;
	readonly levels = { ...levels.oat };

	#from: Record<Tint, Color>;
	#to: Record<Tint, Color>;

	constructor() {
		this.tints = parse(hex.oat);
		this.#from = parse(hex.oat);
		this.#to = parse(hex.ember);
	}

	blend(night: number) {
		for (const name of Object.keys(this.tints) as Tint[]) {
			this.tints[name].lerpColors(this.#from[name], this.#to[name], night);
		}

		for (const name of Object.keys(this.levels) as Level[]) {
			this.levels[name] = levels.oat[name] + (levels.ember[name] - levels.oat[name]) * night;
		}
	}
}

function parse(source: Record<Tint, string>) {
	return Object.fromEntries(
		Object.entries(source).map(([name, value]) => [name, new Color(value)])
	) as Record<Tint, Color>;
}
