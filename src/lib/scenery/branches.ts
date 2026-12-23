import {
	BufferAttribute,
	BufferGeometry,
	CatmullRomCurve3,
	Mesh,
	MeshLambertMaterial,
	Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from './noise.js';
import { between, createRandom, type Random } from './random.js';

type Limb = { curve: CatmullRomCurve3; base: number; tip: number; flare?: number };

/** The shape is authored for the resting camera: a low limb reaches left to carry the swing. */
const mainLimbs = [
	{
		from: 0.72,
		points: [
			[-0.9, 3.05, 0.35],
			[-1.9, 3.5, 0.6],
			[-2.6, 4, 0.5]
		],
		radius: 0.19
	},
	{
		from: 0.86,
		points: [
			[1.2, 3.5, 0.3],
			[2, 4.05, 0.5],
			[2.7, 4.6, 0.3]
		],
		radius: 0.2
	},
	{
		from: 0.97,
		points: [
			[-0.3, 3.9, -0.2],
			[-0.9, 4.9, -0.3],
			[-1.3, 5.7, 0]
		],
		radius: 0.19
	},
	{
		from: 0.98,
		points: [
			[0.8, 4.1, -0.4],
			[1.3, 5, -0.5],
			[1.6, 5.8, -0.2]
		],
		radius: 0.19
	},
	{
		from: 0.99,
		points: [
			[0.3, 3.9, 0.2],
			[0.2, 5.2, 0.3],
			[0.2, 6.5, 0.1]
		],
		radius: 0.2
	},
	{
		from: 0.9,
		points: [
			[0.5, 3.7, 0.8],
			[0.4, 4.4, 1.4],
			[0.2, 5.1, 1.6]
		],
		radius: 0.15
	},
	{
		from: 0.9,
		points: [
			[0.2, 3.7, -0.9],
			[-0.2, 4.5, -1.6],
			[-0.3, 5.3, -1.8]
		],
		radius: 0.15
	}
];

const trunkPoints = [
	[0.1, -0.35, 0],
	[0.02, 0.4, 0],
	[-0.08, 1.15, 0.05],
	[0.08, 1.95, 0.08],
	[0.3, 2.65, 0]
];

export const swingAnchor = new Vector3(-1.95, 3.48, 0.6);

const toCurve = (points: number[][]) =>
	new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));

function sweep({ curve, base, tip, flare = 0 }: Limb) {
	const rings = base > 0.3 ? 40 : base > 0.1 ? 16 : 7;
	const sides = base > 0.3 ? 28 : base > 0.1 ? 11 : 5;
	const frames = curve.computeFrenetFrames(rings);
	const length = curve.getLength();
	const positions: number[] = [];
	const grain: number[] = [];
	const indices: number[] = [];

	for (let ring = 0; ring <= rings; ring++) {
		const along = ring / rings;
		const center = curve.getPointAt(along);
		const radius = base + (tip - base) * Math.pow(along, 0.8);
		const roots = flare * Math.exp(-along * 8);

		for (let side = 0; side <= sides; side++) {
			const angle = (side / sides) * Math.PI * 2;
			const buttress = 1 + roots * (0.75 + 0.6 * Math.sin(angle * 5 + 0.6));
			const gnarl =
				1 + 0.07 * Math.sin(angle * 3 + along * 7) + 0.03 * Math.sin(angle * 9 - along * 5);
			const reach = radius * buttress * gnarl;

			const point = center
				.clone()
				.addScaledVector(frames.normals[ring], Math.cos(angle) * reach)
				.addScaledVector(frames.binormals[ring], Math.sin(angle) * reach);
			positions.push(point.x, point.y, point.z);
			grain.push(Math.abs(angle - Math.PI) * radius * 14, along * length * 1.3);

			if (ring === rings || side === sides) continue;
			const corner = ring * (sides + 1) + side;
			indices.push(corner, corner + 1, corner + sides + 1);
			indices.push(corner + 1, corner + sides + 2, corner + sides + 1);
		}
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setAttribute('grain', new BufferAttribute(new Float32Array(grain), 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

function sprout(parent: Limb, at: number, length: number, random: Random): Limb {
	const start = parent.curve.getPointAt(at);
	const angle = random() * Math.PI * 2;
	const heading = parent.curve
		.getTangentAt(at)
		.add(new Vector3(Math.cos(angle), between(random, 0, 0.6), Math.sin(angle)))
		.normalize();

	const points = [start];
	for (let i = 0; i < 3; i++) {
		heading
			.add(new Vector3(random() - 0.5, random() * 0.35, random() - 0.5).multiplyScalar(0.6))
			.normalize();
		points.push(points[i].clone().addScaledVector(heading, length / 3));
	}

	const thickness = parent.base + (parent.tip - parent.base) * at;
	return { curve: new CatmullRomCurve3(points), base: thickness * 0.68, tip: thickness * 0.16 };
}

function createBark() {
	const bark = new MeshLambertMaterial({ color: '#8a6452' });
	bark.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec2 grain;\nvarying vec2 vGrain;\nvarying vec3 vBark;'
			)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nvBark = position;\nvGrain = grain;'
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>\nvarying vec2 vGrain;\nvarying vec3 vBark;\n${noise}`
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				float furrow = smoothstep(0.25, 0.7, fbm(vGrain));
				diffuseColor.rgb *= 0.5 + furrow * 0.75;

				float moss = smoothstep(0.5, 0.75, fbm(vBark.xy * 2.6)) * smoothstep(1.7, 0.1, vBark.y);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.22, 0.06), moss * 0.7);`
			);
	};
	return bark;
}

export function createBranches() {
	const random = createRandom(23);
	const trunk: Limb = { curve: toCurve(trunkPoints), base: 0.46, tip: 0.3, flare: 0.85 };
	const limbs = [trunk];
	const tips: Vector3[] = [];

	for (const { from, points, radius } of mainLimbs) {
		const curve = toCurve([trunk.curve.getPointAt(from).toArray(), ...points]);
		const main: Limb = { curve, base: radius, tip: radius * 0.3 };
		limbs.push(main);
		tips.push(curve.getPointAt(1), curve.getPointAt(0.72));

		for (const at of [0.42, 0.58, 0.74, 0.88]) {
			const bough = sprout(main, at, between(random, 0.8, 1.25), random);
			limbs.push(bough);
			tips.push(bough.curve.getPointAt(1));

			for (const twigAt of [0.4, 0.65, 0.85]) {
				limbs.push(sprout(bough, twigAt, between(random, 0.45, 0.8), random));
			}
		}
	}

	const branches = new Mesh(mergeGeometries(limbs.map(sweep)), createBark());
	branches.castShadow = true;
	branches.receiveShadow = true;
	return { branches, tips };
}
