import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Group,
	InstancedMesh,
	Mesh,
	MeshBasicMaterial,
	Object3D,
	PlaneGeometry,
	Points,
	ShaderMaterial,
	type IUniform,
	type Texture
} from 'three';
import type { Palette } from './palettes.js';
import { between, createRandom } from './random.js';
import { waterLevel } from './terrain.js';

/** Pollen in the sunlight by day, fireflies by night. */
function createMotes(palette: Palette, time: IUniform<number>) {
	const count = 90;
	const random = createRandom(61);
	const positions = Float32Array.from({ length: count * 3 }, (_, i) =>
		i % 3 === 0
			? between(random, -13, 7)
			: i % 3 === 1
				? between(random, 0.3, 4.2)
				: between(random, -9, 7)
	);

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(positions, 3));

	const material = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		uniforms: { uTime: time, uColor: { value: palette.tints.mote }, uStrength: { value: 0 } },
		vertexShader: /* glsl */ `
			uniform float uTime;
			varying float vPulse;

			void main() {
				float phase = position.x * 7.3 + position.z * 3.1;
				vec3 drift = vec3(
					sin(uTime * 0.17 + phase) * 0.9,
					sin(uTime * 0.23 + phase * 1.7) * 0.45,
					cos(uTime * 0.13 + phase) * 0.7
				);
				vPulse = smoothstep(-0.3, 1.0, sin(uTime * 0.55 + phase * 2.3));

				vec4 view = modelViewMatrix * vec4(position + drift, 1.0);
				gl_Position = projectionMatrix * view;
				gl_PointSize = 0.16 * projectionMatrix[1][1] * 560.0 / -view.z;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uColor;
			uniform float uStrength;
			varying float vPulse;

			void main() {
				float reach = length(gl_PointCoord - 0.5) * 2.0;
				float glow = exp(-reach * 4.5) * smoothstep(1.0, 0.7, reach);
				glow += smoothstep(0.22, 0.1, reach) * 0.7;
				gl_FragColor = vec4(uColor, glow * vPulse * uStrength);
				#include <colorspace_fragment>
			}
		`
	});

	const motes = new Points(geometry, material);
	motes.frustumCulled = false;
	return { motes, strength: material.uniforms.uStrength };
}

function createMist(palette: Palette, time: IUniform<number>, glowTexture: Texture) {
	const random = createRandom(17);
	const material = new MeshBasicMaterial({
		map: glowTexture,
		transparent: true,
		depthWrite: false,
		fog: false
	});
	material.color = palette.tints.horizon;

	const banks = Array.from({ length: 11 }, (_, i) => {
		const bank = new Mesh(new PlaneGeometry(1, 1), material);
		bank.scale.set(between(random, 70, 120), between(random, 9, 17), 1);
		bank.position.set(
			between(random, -110, 70),
			waterLevel + between(random, 3, 8) + i * 0.5,
			-112 - i * 11
		);
		return { bank, x: bank.position.x, phase: random() * 6.28 };
	});

	function update() {
		for (const { bank, x, phase } of banks) {
			bank.position.x = x + Math.sin(time.value * 0.025 + phase) * 9;
		}
	}

	return {
		mist: new Group().add(...banks.map(({ bank }) => bank)),
		material,
		update
	};
}

function createBirds(palette: Palette, time: IUniform<number>) {
	const count = 7;
	const random = createRandom(29);

	const wings = new BufferGeometry();
	const outline = [0, 0, 0.35, -1.5, 0.25, -0.35, 0, 0, -0.25, 1.5, 0.25, -0.35];
	wings.setAttribute('position', new BufferAttribute(new Float32Array(outline), 3));
	wings.setIndex([0, 1, 2, 0, 2, 3]);

	const material = new MeshBasicMaterial({ side: DoubleSide, fog: false });
	material.color = palette.tints.ridge;

	const birds = new InstancedMesh(wings, material, count);
	birds.frustumCulled = false;
	const body = new Object3D();
	const flock = Array.from({ length: count }, (_, i) => ({
		x: Math.ceil(i / 2) * -4.5 + between(random, -1, 1),
		y: between(random, -1.5, 1.5),
		z: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5,
		phase: random() * 6.28
	}));

	function update() {
		const travel = ((time.value * 2.4 + 150) % 520) - 260;

		flock.forEach((bird, i) => {
			const beat = Math.sin(time.value * 2.6 + bird.phase) * 0.5 + 0.5;
			body.position.set(travel + bird.x, 34 + bird.y + Math.sin(travel * 0.03) * 3, -190 + bird.z);
			body.rotation.set(-0.25, 0.5, 0.08);
			body.scale.set(1, 0.4 + beat * 2.4, 1);
			body.updateMatrix();
			birds.setMatrixAt(i, body.matrix);
		});
		birds.instanceMatrix.needsUpdate = true;
	}

	return { birds, update };
}

export function createAtmosphere(palette: Palette, time: IUniform<number>, glowTexture: Texture) {
	const { motes, strength } = createMotes(palette, time);
	const { mist, material, update: updateMist } = createMist(palette, time, glowTexture);
	const { birds, update: updateBirds } = createBirds(palette, time);

	return {
		motes,
		distant: new Group().add(mist, birds),

		update() {
			updateMist();
			updateBirds();
		},

		repaint() {
			strength.value = palette.levels.motes;
			material.opacity = palette.levels.mist;
		}
	};
}
