import {
	BufferAttribute,
	BufferGeometry,
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	PlaneGeometry,
	Points,
	ShaderMaterial,
	Shape,
	SphereGeometry,
	DoubleSide,
	type IUniform
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Palette } from './palettes.js';
import { groundHeight, waterLevel } from './terrain.js';

export const cabinSpot = { x: -37, z: -126 };

const timber = '#9a6440';
const darkTimber = '#6d4430';

function createWalls() {
	const profile = new Shape();
	profile.moveTo(-2.1, 0);
	profile.lineTo(2.1, 0);
	profile.lineTo(2.1, 2.1);
	profile.lineTo(0, 4.3);
	profile.lineTo(-2.1, 2.1);
	profile.closePath();
	return new ExtrudeGeometry(profile, { depth: 5.4, bevelEnabled: false }).translate(0, 0, -5.4);
}

function createRoof() {
	const slope = (side: 1 | -1) =>
		new RoundedBoxGeometry(3.75, 0.26, 6.7, 2, 0.1)
			.rotateZ(-side * 0.81)
			.translate(side * 1.3, 3.2, -2.5);

	return mergeGeometries([slope(1), slope(-1)]);
}

function createCabin(palette: Palette) {
	const wood = new MeshLambertMaterial({ color: timber });
	const trim = new MeshLambertMaterial({ color: darkTimber });
	const roofing = new MeshLambertMaterial({ color: '#7d3f33' });
	const stone = new MeshLambertMaterial({ color: '#9b9085' });
	const lit = new MeshBasicMaterial({ fog: false });
	lit.color = palette.tints.window;

	const window = (x: number, y: number, size: number) =>
		new PlaneGeometry(size, size * 1.15).translate(x, y, 0.04);
	const post = (x: number) => new CylinderGeometry(0.09, 0.11, 2.1, 8).translate(x, 1.05, 1.5);

	const cabin = new Group();
	cabin.add(
		new Mesh(createWalls(), wood),
		new Mesh(createRoof(), roofing),
		new Mesh(new RoundedBoxGeometry(0.75, 3, 0.75, 2, 0.12).translate(1.1, 4, -3.2), stone),
		new Mesh(
			mergeGeometries([window(-1.25, 1.35, 0.75), window(1.25, 1.35, 0.75), window(0, 3, 0.6)]),
			lit
		),
		new Mesh(new RoundedBoxGeometry(0.95, 1.7, 0.12, 2, 0.05).translate(0, 0.85, 0.02), trim),
		new Mesh(
			new RoundedBoxGeometry(4.8, 0.16, 2, 2, 0.06).rotateX(0.2).translate(0, 2.2, 0.8),
			roofing
		),
		new Mesh(
			mergeGeometries([
				new CylinderGeometry(0.09, 0.09, 4.4, 8).rotateZ(Math.PI / 2).translate(0, 2.05, 1.5),
				post(-2),
				post(2)
			]),
			trim
		)
	);

	cabin.position.set(cabinSpot.x, groundHeight(cabinSpot.x, cabinSpot.z) - 0.1, cabinSpot.z);
	cabin.rotation.y = 0.3;
	cabin.scale.setScalar(1.15);
	return cabin;
}

function createDock() {
	const planks = Array.from({ length: 16 }, (_, i) =>
		new RoundedBoxGeometry(1.7, 0.12, 0.56, 1, 0.04).translate(0, 0, i * 0.62)
	);
	const posts = [1, 5, 9.2].flatMap((z) =>
		[-0.85, 0.85].map((x) =>
			new CylinderGeometry(0.1, 0.1, 2.2, 8).translate(x, -0.55, z).toNonIndexed()
		)
	);

	const dock = new Mesh(
		mergeGeometries([...planks, ...posts]),
		new MeshLambertMaterial({ color: '#8e6a4c' })
	);
	dock.position.set(-31, waterLevel + 0.65, -122);
	dock.rotation.y = 0.12;
	return dock;
}

function createBoat() {
	const hull = new SphereGeometry(1, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
	const bench = (x: number) =>
		new RoundedBoxGeometry(0.4, 0.08, 1.2, 1, 0.03).translate(x, -0.12, 0);

	const boat = new Group();
	boat.add(
		new Mesh(
			hull.scale(2.5, 0.75, 0.8),
			new MeshLambertMaterial({ color: '#b5533c', side: DoubleSide })
		),
		new Mesh(
			mergeGeometries([bench(-0.9), bench(0.7)]),
			new MeshLambertMaterial({ color: '#d8b98c' })
		)
	);
	boat.position.set(-24, waterLevel + 0.42, -108);
	boat.rotation.y = 0.35;
	return boat;
}

function createSmoke(palette: Palette, time: IUniform<number>) {
	const count = 14;
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
	geometry.setAttribute(
		'offset',
		new BufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => i / count)), 1)
	);

	const smoke = new Points(
		geometry,
		new ShaderMaterial({
			transparent: true,
			depthWrite: false,
			uniforms: { uTime: time, uColor: { value: palette.tints.cloud } },
			vertexShader: /* glsl */ `
				uniform float uTime;
				attribute float offset;
				varying float vAge;

				void main() {
					vAge = fract(offset + uTime * 0.035);
					vec3 puff = vec3(vAge * vAge * 5.0 + sin(vAge * 9.0) * 0.25, vAge * 9.0, 0.0);
					vec4 view = modelViewMatrix * vec4(puff, 1.0);
					gl_Position = projectionMatrix * view;
					gl_PointSize = (0.6 + vAge * 3.2) * projectionMatrix[1][1] * 560.0 / -view.z;
				}
			`,
			fragmentShader: /* glsl */ `
				uniform vec3 uColor;
				varying float vAge;

				void main() {
					float edge = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
					float fade = smoothstep(0.0, 0.12, vAge) * (1.0 - vAge);
					gl_FragColor = vec4(uColor, edge * fade * 0.42);
					#include <colorspace_fragment>
				}
			`
		})
	);
	smoke.position.set(
		cabinSpot.x + 0.1,
		groundHeight(cabinSpot.x, cabinSpot.z) + 6.3,
		cabinSpot.z - 3.8
	);
	smoke.frustumCulled = false;
	return smoke;
}

export function createHomestead(palette: Palette, time: IUniform<number>) {
	const boat = createBoat();
	const homestead = new Group();
	homestead.add(createCabin(palette), createDock(), boat, createSmoke(palette, time));

	function update() {
		boat.rotation.z = Math.sin(time.value * 0.7) * 0.025;
		boat.rotation.y = 0.35 + Math.sin(time.value * 0.11) * 0.12;
	}

	return { homestead, update };
}
