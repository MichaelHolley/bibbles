import {
	Color,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	MeshLambertMaterial,
	Object3D,
	PlaneGeometry,
	Vector3,
	type BufferGeometry,
	type IUniform,
	type Texture
} from 'three';
import { createBranches } from './branches.js';
import { createFoliageMaterial } from './foliage.js';
import { between, createRandom, type Random } from './random.js';
import { groundHeight } from './terrain.js';
import { createLeafTexture } from './textures.js';

const cardsPerPuff = 64;
const fallingCount = 18;
const fallenCount = 900;

const crownCenter = new Vector3(0.1, 4.9, 0);
const crimson = new Color('#b23a26');
const ember = new Color('#dc6a2c');
const amber = new Color('#ee9c3a');
const gold = new Color('#f6c95c');

/** `warmth` runs from crimson in the shade to gold on the sunlit side. */
function leafColor(warmth: number, target = new Color()) {
	if (warmth < 0.35) return target.lerpColors(crimson, ember, Math.max(0, warmth) / 0.35);
	if (warmth < 0.7) return target.lerpColors(ember, amber, (warmth - 0.35) / 0.35);
	return target.lerpColors(amber, gold, Math.min(1, (warmth - 0.7) / 0.3));
}

const pickColor = (random: Random) => leafColor(random());

const randomDirection = (random: Random) =>
	new Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();

function tumble(leaf: Object3D, random: Random) {
	leaf.rotation.set(random() * 6.28, random() * 6.28, random() * 6.28);
}

/** Rounds off the outline where the branches leave gaps. */
function fillCrown(random: Random) {
	return Array.from({ length: 26 }, () => {
		const offset = randomDirection(random).multiply(new Vector3(2.45, 1.55, 1.5));
		if (offset.y < -0.4) offset.y *= 0.4;
		return offset.add(crownCenter);
	});
}

/** Leaf clusters gather into rounded puffs, so the crown reads as billows with sky between them. */
function createCrown(time: IUniform<number>, map: Texture, tips: Vector3[], random: Random) {
	const count = tips.length * cardsPerPuff;
	const normals = new Float32Array(count * 3);
	const material = createFoliageMaterial({
		time,
		map,
		translucency: 0.42,
		scatter: 0.085,
		attributes: 'attribute vec3 puffNormal;',
		normal: 'puffNormal',
		sway: 'transformed.xy += 0.05 * sin(uTime * vec2(0.9, 0.7) + origin.xy * 1.6 + origin.z);'
	});

	const geometry = new PlaneGeometry(1, 1);
	const crown = new InstancedMesh(geometry, material, count);
	const card = new Object3D();
	const color = new Color();
	let index = 0;

	for (const tip of tips) {
		const radius = between(random, 0.5, 0.85);
		const puffWarmth = between(random, -0.16, 0.16);

		for (let i = 0; i < cardsPerPuff; i++, index++) {
			const outward = randomDirection(random);
			const depth = Math.cbrt(between(random, 0.15, 1));

			card.position.copy(tip).addScaledVector(outward, radius * depth);
			card.position.y -= outward.y < 0 ? outward.y * radius * depth * 0.35 : 0;
			card.rotation.set(between(random, -0.7, 0.7), between(random, -0.7, 0.7), random() * 6.28);
			card.scale.setScalar(between(random, 0.42, 0.7));
			card.updateMatrix();
			crown.setMatrixAt(index, card.matrix);

			const fromCenter = card.position.clone().sub(crownCenter);
			const normal = fromCenter
				.clone()
				.normalize()
				.add(outward)
				.add(new Vector3(0, 0.5, 0));
			normal.normalize().toArray(normals, index * 3);

			const sunward = 0.5 + fromCenter.y * 0.15 - fromCenter.x * 0.07;
			const shade = 0.42 + 0.55 * (outward.y * 0.5 + 0.5) + 0.2 * depth;
			leafColor(sunward + puffWarmth + between(random, -0.14, 0.14), color);
			crown.setColorAt(index, color.multiplyScalar(shade));
		}
	}

	geometry.setAttribute('puffNormal', new InstancedBufferAttribute(normals, 3));
	crown.castShadow = true;
	crown.receiveShadow = true;
	crown.frustumCulled = false;
	return crown;
}

function createFallenLeaves(
	geometry: BufferGeometry,
	material: MeshLambertMaterial,
	random: Random
) {
	const fallen = new InstancedMesh(geometry, material, fallenCount);
	const leaf = new Object3D();

	for (let i = 0; i < fallenCount; i++) {
		const angle = random() * Math.PI * 2;
		const distance = Math.pow(random(), 0.9) * 5.6;
		const x = Math.cos(angle) * distance + 0.6;
		const z = Math.sin(angle) * distance + 0.8;

		leaf.position.set(x, groundHeight(x, z) + between(random, 0.08, 0.27), z);
		leaf.rotation.set(-Math.PI / 2 + between(random, -0.6, 0.6), 0, random() * 6.28, 'YXZ');
		leaf.scale.setScalar(between(random, 0.17, 0.28));
		leaf.updateMatrix();

		fallen.setMatrixAt(i, leaf.matrix);
		fallen.setColorAt(i, pickColor(random).multiplyScalar(0.8));
	}

	fallen.receiveShadow = true;
	fallen.frustumCulled = false;
	return fallen;
}

function createFallingLeaves(
	geometry: BufferGeometry,
	material: MeshLambertMaterial,
	tips: Vector3[],
	random: Random
) {
	const restTime = 14;
	const mesh = new InstancedMesh(geometry, material, fallingCount);
	mesh.frustumCulled = false;

	const leaves = Array.from({ length: fallingCount }, (_, i) => {
		mesh.setColorAt(i, pickColor(random));
		return {
			body: new Object3D(),
			size: between(random, 0.22, 0.3),
			speed: 0,
			phase: random() * 6.28,
			age: 0,
			rested: 0,
			delay: random() * 45
		};
	});

	function letGo(leaf: (typeof leaves)[number]) {
		leaf.body.position.copy(tips[Math.floor(random() * tips.length)]);
		tumble(leaf.body, random);
		leaf.speed = between(random, 0.38, 0.6);
		leaf.age = 0;
		leaf.rested = 0;
		leaf.delay = 0;
	}

	function drift(leaf: (typeof leaves)[number], delta: number) {
		const { position, rotation } = leaf.body;
		const swing = leaf.age * 1.1 + leaf.phase;

		leaf.age += delta;
		position.x += (0.16 + Math.cos(swing) * 0.42) * delta;
		position.z += (0.1 + Math.sin(swing * 0.8) * 0.3) * delta;
		position.y -= leaf.speed * (0.8 + Math.sin(swing * 2) * 0.3) * delta;

		rotation.x += Math.sin(swing) * 0.7 * delta;
		rotation.y += 0.5 * delta;
		rotation.z += Math.cos(swing) * 0.6 * delta;
	}

	function update(delta: number) {
		leaves.forEach((leaf, i) => {
			const { position } = leaf.body;
			const floor = groundHeight(position.x, position.z) + 0.2;

			if (leaf.delay > 0) {
				leaf.delay -= delta;
				if (leaf.delay <= 0) letGo(leaf);
			} else if (position.y > floor) {
				drift(leaf, delta);
			} else {
				leaf.rested += delta;
				if (leaf.rested > restTime) leaf.delay = between(random, 2, 14);
			}

			const airborne = leaf.delay <= 0;
			const grown = Math.min(1, leaf.age * 1.5, (restTime - leaf.rested) / 3);
			leaf.body.scale.setScalar(airborne ? Math.max(0, grown) * leaf.size : 0);
			leaf.body.updateMatrix();
			mesh.setMatrixAt(i, leaf.body.matrix);
		});
		mesh.instanceMatrix.needsUpdate = true;
	}

	for (let elapsed = 0; elapsed < 50; elapsed += 0.1) update(0.1);
	return { mesh, update };
}

function createLeafGeometry() {
	const geometry = new PlaneGeometry(1, 1, 4, 2);
	const { position } = geometry.attributes;
	for (let i = 0; i < position.count; i++) {
		position.setZ(i, position.getX(i) ** 2 * 0.5 + Math.abs(position.getY(i)) * 0.35);
	}
	geometry.computeVertexNormals();
	return geometry;
}

export function createTree(time: IUniform<number>, clusterTexture: Texture) {
	const random = createRandom(23);
	const { branches, tips } = createBranches();
	const puffs = [...tips, ...fillCrown(random)];

	const leafGeometry = createLeafGeometry();
	const leafMaterial = createFoliageMaterial({
		time,
		map: createLeafTexture(),
		translucency: 0.3
	});
	const falling = createFallingLeaves(leafGeometry, leafMaterial, tips, random);

	const tree = new Group();
	tree.add(
		branches,
		createCrown(time, clusterTexture, puffs, random),
		createFallenLeaves(leafGeometry, leafMaterial, random),
		falling.mesh
	);
	return { tree, update: falling.update };
}
