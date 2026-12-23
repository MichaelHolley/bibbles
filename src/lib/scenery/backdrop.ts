import {
	BackSide,
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	Mesh,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
	type IUniform
} from 'three';
import { noise } from './noise.js';
import type { Palette } from './palettes.js';

export const orbDirection = new Vector3(-0.25, 0.125, -1).normalize();

function createSky({ tints }: Palette, time: IUniform<number>) {
	const material = new ShaderMaterial({
		side: BackSide,
		depthWrite: false,
		uniforms: {
			uTime: time,
			uZenith: { value: tints.zenith },
			uHorizon: { value: tints.horizon },
			uCloud: { value: tints.cloud },
			uCloudShade: { value: tints.cloudShade },
			uOrb: { value: tints.orb },
			uGlow: { value: tints.glow },
			uOrbDirection: { value: orbDirection },
			uOrbSize: { value: 0 },
			uStars: { value: 0 }
		},
		vertexShader: /* glsl */ `
			varying vec3 vDirection;

			void main() {
				vDirection = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uTime, uOrbSize, uStars;
			uniform vec3 uZenith, uHorizon, uCloud, uCloudShade, uOrb, uGlow, uOrbDirection;
			varying vec3 vDirection;
			${noise}

			float cover(vec2 p) {
				return fbm(p + fbm(p * 0.7 + 11.0) * 0.9);
			}

			void main() {
				vec3 direction = normalize(vDirection);
				float altitude = max(direction.y, 0.0);
				float angle = acos(clamp(dot(direction, uOrbDirection), -1.0, 1.0));

				vec3 color = mix(uHorizon, uZenith, smoothstep(0.03, 0.23, altitude));
				color = mix(color, uGlow, 0.7 * exp(-angle * 6.0));

				vec2 grid = direction.xy * 90.0;
				vec2 cell = floor(grid);
				vec2 offset = vec2(hash(cell), hash(cell + 9.0)) * 0.6 + 0.2;
				float star = step(0.9, hash(cell + 31.0)) * hash(cell + 53.0);
				star *= smoothstep(0.12, 0.0, length(fract(grid) - offset));
				star *= 0.75 + 0.25 * sin(uTime * 0.6 + hash(cell) * 40.0);
				color += star * uStars * smoothstep(0.06, 0.25, altitude);

				float disc = smoothstep(uOrbSize, uOrbSize * 0.8, angle);
				color = mix(color, uOrb, max(disc, 0.7 * exp(-max(angle - uOrbSize, 0.0) * 22.0)));

				vec2 sky = vec2(direction.x * 3.4 + uTime * 0.003, direction.y * 11.0);
				float body = cover(sky);
				float cloud = smoothstep(0.54, 0.74, body) * smoothstep(0.03, 0.12, altitude);
				float towardOrb = cover(sky + normalize(vec2(uOrbDirection.x - direction.x, 0.3)) * 0.16);
				float lit = clamp(0.55 + (body - towardOrb) * 3.0 + 0.5 * exp(-angle * 3.0), 0.0, 1.0);
				color = mix(color, mix(uCloudShade, uCloud, lit), cloud * 0.8 * smoothstep(uOrbSize, uOrbSize * 5.0, angle));

				gl_FragColor = vec4(color, 1.0);
				#include <colorspace_fragment>
			}
		`
	});

	const sky = new Mesh(new SphereGeometry(700, 32, 24), material);
	sky.renderOrder = -1;
	return { sky, uniforms: material.uniforms };
}

function ridgeline(x: number, seed: number) {
	let height = 0;
	let weight = 0.5;
	let frequency = 4;

	for (let octave = 0; octave < 7; octave++) {
		height += (1 - Math.abs(Math.sin(x * frequency + seed * (octave + 1.7)))) * weight;
		frequency *= 2.07;
		weight *= 0.47;
	}
	return height;
}

/** Fades into mist towards its foot, which is what separates the layers. */
function createRidge(distance: number, height: number, seed: number) {
	const steps = 420;
	const halfWidth = distance * 1.4;
	const saddle = (orbDirection.x / -orbDirection.z) * distance;
	const vertices: number[] = [];
	const crest: number[] = [];
	const indices: number[] = [];

	for (let i = 0; i <= steps; i++) {
		const x = ((i / steps) * 2 - 1) * halfWidth;
		const opening = 1 - 0.45 * Math.exp(-(((x - saddle) / (distance * 0.2)) ** 2));
		const top = height * (0.3 + ridgeline(x / halfWidth, seed)) * opening;

		vertices.push(x, top, -distance, x, -30, -distance);
		crest.push(1, 0);
		if (i < steps) {
			const corner = i * 2;
			indices.push(corner, corner + 1, corner + 2, corner + 2, corner + 1, corner + 3);
		}
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
	geometry.setAttribute('crest', new BufferAttribute(new Float32Array(crest), 1));
	geometry.setIndex(indices);

	const material = new ShaderMaterial({
		uniforms: { uCrest: { value: new Color() }, uMist: { value: new Color() } },
		vertexShader: /* glsl */ `
			attribute float crest;
			varying float vCrest;

			void main() {
				vCrest = crest;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uCrest, uMist;
			varying float vCrest;

			void main() {
				gl_FragColor = vec4(mix(uMist, uCrest, smoothstep(0.35, 1.0, vCrest)), 1.0);
				#include <colorspace_fragment>
			}
		`
	});
	return new Mesh(geometry, material);
}

export function createBackdrop(palette: Palette, time: IUniform<number>) {
	const { sky, uniforms } = createSky(palette, time);

	const ridges = [
		{ mesh: createRidge(270, 15, 1.2), haze: 0.25 },
		{ mesh: createRidge(350, 27, 4.4), haze: 0.35 },
		{ mesh: createRidge(450, 46, 8.1), haze: 0.55 },
		{ mesh: createRidge(570, 74, 2.6), haze: 0.74 }
	];

	const backdrop = new Group();
	backdrop.add(sky, ...ridges.map(({ mesh }) => mesh));

	function repaint() {
		uniforms.uOrbSize.value = palette.levels.orbSize;
		uniforms.uStars.value = palette.levels.stars;

		for (const { mesh, haze } of ridges) {
			const { uCrest, uMist } = mesh.material.uniforms;
			uCrest.value.lerpColors(palette.tints.ridge, palette.tints.horizon, haze);
			uMist.value.lerpColors(palette.tints.fog, palette.tints.horizon, haze);
		}
	}

	return { backdrop, repaint };
}
