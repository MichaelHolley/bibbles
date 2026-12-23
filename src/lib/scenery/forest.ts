import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	Object3D,
	PlaneGeometry,
	Vector3,
	type IUniform,
	type Texture
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFoliageMaterial } from './foliage.js';
import { cabinSpot } from './homestead.js';
import { between, createRandom, type Random } from './random.js';
import { groundHeight, rolling, waterLevel } from './terrain.js';

const pineCount = 1500;
const broadleafCount = 520;

const autumn = ['#c9622f', '#dd9038', '#e3b04a', '#a8482f', '#9a9a42', '#7d8f43'].map(
	(value) => new Color(value)
);

/** Drooping skirts with ragged hems, dark at the trunk and light at the tips. */
function createPineGeometry() {
	const tiers = 9;
	const points = 9;
	const random = createRandom(3);
	const vertices: number[] = [];
	const shades: number[] = [];
	const normals: number[] = [];
	const indices: number[] = [];

	for (let tier = 0; tier < tiers; tier++) {
		const rise = tier / (tiers - 1);
		const radius = 1.35 * Math.pow(1 - rise, 0.85) + 0.12;
		const top = 1.35 + rise * 4;
		const apex = vertices.length / 3;

		vertices.push(0, top, 0);
		normals.push(0, 1, 0);
		shades.push(0.45, 0.45, 0.45);

		for (let i = 0; i < points * 2; i++) {
			const angle = (i / (points * 2)) * Math.PI * 2 + tier * 1.7;
			const reach = radius * (i % 2 ? 0.55 : between(random, 0.85, 1.15));
			const shade = i % 2 ? 0.6 : 1.3;

			vertices.push(Math.cos(angle) * reach, top - 0.35 - reach * 0.55, Math.sin(angle) * reach);
			normals.push(...new Vector3(Math.cos(angle), 0.6, Math.sin(angle)).normalize().toArray());
			shades.push(shade, shade, shade);
			indices.push(apex, apex + 1 + ((i + 1) % (points * 2)), apex + 1 + i);
		}
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
	geometry.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
	geometry.setIndex(indices);
	return geometry;
}

/** A solid core keeps distant trees from thinning out; leaf cards soften its outline. */
function createBroadleafGeometry() {
	const random = createRandom(9);
	const core = new IcosahedronGeometry(0.58, 2);
	const coreUv = core.attributes.uv;
	for (let i = 0; i < coreUv.count; i++) coreUv.setXY(i, 0.5, 0.5);

	const cards = Array.from({ length: 38 }, () => {
		const outward = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();

		const card = new PlaneGeometry(1.15, 1.15);
		card.rotateZ(random() * 6.28).rotateY(between(random, -0.7, 0.7));
		card.translate(outward.x * 0.78, outward.y * 0.78, outward.z * 0.78);

		for (let i = 0; i < 4; i++) card.attributes.normal.setXYZ(i, ...outward.toArray());
		return card.toNonIndexed();
	});

	return mergeGeometries([core, ...cards])
		.scale(1, 1.15, 1)
		.translate(0, 1.05, 0);
}

function findSpot(random: Random, density: number) {
	for (;;) {
		const x = between(random, -165, 135);
		const z = between(random, -228, -34);
		const y = groundHeight(x, z);

		const slope = (Math.abs(x + 10) + Math.max(0, -z - 120)) / 160;
		const sparse = rolling(x * 0.9 + 12, z * 0.9) + slope * density < between(random, -0.1, 0.9);
		const nearCabin = Math.hypot(x - cabinSpot.x, (z - cabinSpot.z) * 0.8) < 9;
		if (y > waterLevel + 0.7 && !sparse && !nearCabin) return { x, y, z };
	}
}

function plant(
	trees: InstancedMesh,
	random: Random,
	density: number,
	size: [number, number],
	paint: (color: Color) => Color
) {
	const placement = new Object3D();
	const color = new Color();

	for (let i = 0; i < trees.count; i++) {
		const { x, y, z } = findSpot(random, density);
		const scale = between(random, ...size);

		placement.position.set(x, y - 0.4, z);
		placement.rotation.y = random() * Math.PI * 2;
		placement.scale.set(scale, scale * between(random, 0.9, 1.25), scale);
		placement.updateMatrix();

		trees.setMatrixAt(i, placement.matrix);
		trees.setColorAt(i, paint(color));
	}
	trees.frustumCulled = false;
	return trees;
}

export function createForest(time: IUniform<number>, clusterTexture: Texture) {
	const random = createRandom(5);

	const pines = new InstancedMesh(
		createPineGeometry(),
		createFoliageMaterial({ time, vertexColors: true, translucency: 0.12 }),
		pineCount
	);
	plant(pines, random, 1.25, [0.75, 1.75], (color) =>
		color.setHSL(
			between(random, 0.25, 0.42),
			between(random, 0.24, 0.4),
			between(random, 0.17, 0.27)
		)
	);

	const broadleaves = new InstancedMesh(
		createBroadleafGeometry(),
		createFoliageMaterial({ time, map: clusterTexture, translucency: 0.3 }),
		broadleafCount
	);
	plant(broadleaves, random, 0.75, [1.1, 2.5], (color) =>
		color
			.copy(autumn[Math.floor(random() * autumn.length)])
			.multiplyScalar(between(random, 0.75, 1.05))
	);

	return new Group().add(pines, broadleaves);
}
