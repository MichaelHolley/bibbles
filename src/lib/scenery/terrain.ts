import {
	BufferAttribute,
	Color,
	MathUtils,
	Mesh,
	MeshLambertMaterial,
	PlaneGeometry,
	type IUniform
} from 'three';
import { noise } from './noise.js';

export const waterLevel = -17.4;
export const lake = { x: -20, z: -92, radiusX: 46, radiusZ: 30 };

const { smoothstep } = MathUtils;

const meadow = new Color('#a3a748');
const moss = new Color('#55803f');
const straw = new Color('#d9b35c');
const shore = new Color('#cbb083');

export function rolling(x: number, z: number) {
	return (
		Math.sin(x * 0.061 + 1.3) * Math.cos(z * 0.052) * 0.6 +
		Math.sin(x * 0.137 + z * 0.093) * 0.28 +
		Math.sin(x * 0.31 - z * 0.27 + 2) * 0.12
	);
}

export function groundHeight(x: number, z: number) {
	const descent = smoothstep(-z, 1, 54);
	const walls = 27 * smoothstep(Math.abs(x + 10), 44, 140) * smoothstep(-z, 20, 80);
	const farSide = 15 * smoothstep(-z, 122, 215);
	const hilltop = -0.012 * x * x * (1 - descent) * 0.5;

	const shoreDistance = Math.hypot((x - lake.x) / lake.radiusX, (z - lake.z) / lake.radiusZ);
	const basin = 5 * (1 - smoothstep(shoreDistance + rolling(x, z) * 0.16, 0.7, 1.15));

	return (
		Math.max(hilltop, -8) -
		16 * descent +
		walls +
		farSide -
		basin +
		rolling(x, z) * (0.25 + descent * 1.6)
	);
}

export function groundColor(x: number, z: number, target = new Color()) {
	const patches = rolling(x * 1.7 + 40, z * 1.7) * 0.5 + 0.5;
	target.lerpColors(moss, meadow, MathUtils.clamp(patches, 0, 1));
	target.lerp(straw, 0.4 * smoothstep(rolling(x * 3, z * 3 - 20), 0.1, 0.8));

	const aboveWater = groundHeight(x, z) - waterLevel;
	return target.lerp(shore, 1 - smoothstep(aboveWater, 0.1, 0.9));
}

export function createGround(time: IUniform<number>) {
	const geometry = new PlaneGeometry(420, 260, 280, 200);
	geometry.rotateX(-Math.PI / 2);
	geometry.translate(-10, 0, -105);

	const positions = geometry.attributes.position;
	const colors = new Float32Array(positions.count * 3);
	const color = new Color();

	for (let i = 0; i < positions.count; i++) {
		const x = positions.getX(i);
		const z = positions.getZ(i);
		positions.setY(i, groundHeight(x, z));
		groundColor(x, z, color).toArray(colors, i * 3);
	}

	geometry.setAttribute('color', new BufferAttribute(colors, 3));
	geometry.computeVertexNormals();

	const material = new MeshLambertMaterial({ vertexColors: true });
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = time;

		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>\nuniform float uTime;\nvarying vec3 vGround;\n${noise}`
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				float tufts = fbm(vGround.xz * vec2(0.55, 0.9));
				float swathes = fbm(vGround.xz * 0.07 + 4.0);
				float cloudShadow = smoothstep(0.42, 0.68, fbm(vGround.xz * 0.018 + uTime * 0.006));
				diffuseColor.rgb *= 0.6 + tufts * 0.45 + swathes * 0.35;
				diffuseColor.rgb *= 1.0 - 0.3 * cloudShadow * smoothstep(-6.0, -30.0, vGround.z);

				float wet = 1.0 - smoothstep(0.0, 0.35, vGround.y - ${waterLevel.toFixed(2)});
				diffuseColor.rgb *= 1.0 - wet * 0.45;`
			);
	};

	const ground = new Mesh(geometry, material);
	ground.receiveShadow = true;
	return ground;
}
