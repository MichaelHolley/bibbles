import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	InstancedMesh,
	Object3D,
	PlaneGeometry,
	type IUniform
} from 'three';
import { createFoliageMaterial } from './foliage.js';
import { between, createRandom, type Random } from './random.js';
import { groundColor, groundHeight, rolling } from './terrain.js';
import { createFlowerTexture } from './textures.js';

const bladeCount = 64000;
const flowerCount = 260;

const petals = ['#fff6e4', '#fff6e4', '#f6c65b', '#c9a6e0', '#f08f74'].map(
	(value) => new Color(value)
);

/** Gusts roll across the hill as one wave, which reads calmer than blades moving on their own. */
const wind = `
	float gust = sin(uTime * 0.8 - origin.x * 0.45 + origin.z * 0.25)
		+ 0.5 * sin(uTime * 1.3 - origin.x * 0.9 - origin.z * 0.6);
`;

function scatter(random: Random) {
	return { x: between(random, -25, 15), z: 13 - Math.pow(random(), 0.85) * 29 };
}

function createBlade() {
	const blade = new BufferGeometry();
	const positions = [-0.024, 0, 0, 0.024, 0, 0, -0.017, 0.5, 0.05, 0.017, 0.5, 0.05, 0, 1, 0.2];
	const shades = [0.5, 0.5, 0.95, 0.95, 1.5].flatMap((shade) => [shade, shade, shade * 0.9]);

	blade.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	blade.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
	blade.setAttribute('normal', new BufferAttribute(new Float32Array(15).fill(0), 3));
	blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
	return blade;
}

function createGrass(time: IUniform<number>) {
	const random = createRandom(11);
	const material = createFoliageMaterial({
		time,
		vertexColors: true,
		translucency: 0.34,
		normal: 'vec3(0.0, 1.0, 0.0)',
		sway: `${wind} transformed.x += position.y * position.y * (0.16 + gust * 0.1);`
	});

	const grass = new InstancedMesh(createBlade(), material, bladeCount);
	const placement = new Object3D();
	const color = new Color();

	for (let i = 0; i < bladeCount; i++) {
		const { x, z } = scatter(random);
		const lushness = 0.75 + rolling(x * 9, z * 9) * 0.4;

		placement.position.set(x, groundHeight(x, z) - 0.02, z);
		placement.rotation.set(0, between(random, -0.9, 0.9), between(random, -0.25, 0.25));
		placement.scale.set(between(random, 0.8, 1.4), between(random, 0.16, 0.5) * lushness, 1);
		placement.updateMatrix();

		grass.setMatrixAt(i, placement.matrix);
		grass.setColorAt(i, groundColor(x, z, color).multiplyScalar(between(random, 0.78, 1.15)));
	}

	grass.receiveShadow = true;
	grass.frustumCulled = false;
	return grass;
}

function createFlowers(time: IUniform<number>) {
	const random = createRandom(37);
	const material = createFoliageMaterial({
		time,
		map: createFlowerTexture(),
		translucency: 0.35,
		normal: 'vec3(0.0, 1.0, 0.0)',
		sway: `${wind} transformed.x += gust * 0.2;`
	});

	const flowers = new InstancedMesh(new PlaneGeometry(1, 1), material, flowerCount);
	const placement = new Object3D();

	for (let i = 0; i < flowerCount;) {
		const { x, z } = scatter(random);
		const patch = rolling(x * 6 + 9, z * 6);
		if (patch < between(random, 0.15, 0.6)) continue;

		placement.position.set(x, groundHeight(x, z) + between(random, 0.24, 0.44), z);
		placement.rotation.set(between(random, -1.1, -0.4), 0, random() * 6.28, 'YXZ');
		placement.scale.setScalar(between(random, 0.09, 0.16));
		placement.updateMatrix();

		flowers.setMatrixAt(i, placement.matrix);
		flowers.setColorAt(i, petals[Math.floor(random() * petals.length)]);
		i++;
	}

	flowers.receiveShadow = true;
	flowers.frustumCulled = false;
	return flowers;
}

export function createMeadow(time: IUniform<number>) {
	return new Group().add(createGrass(time), createFlowers(time));
}
