import { BufferAttribute, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { orbDirection } from './backdrop.js';
import { noise } from './noise.js';
import type { Palette } from './palettes.js';
import { groundHeight, lake, waterLevel } from './terrain.js';

const waterShader = {
	name: 'LakeShader',
	uniforms: {
		color: { value: null },
		tDiffuse: { value: null },
		textureMatrix: { value: null }
	},
	vertexShader: /* glsl */ `
		uniform mat4 textureMatrix;
		attribute float depth;
		varying vec4 vMirror;
		varying vec3 vWorld;
		varying float vDepth;

		void main() {
			vMirror = textureMatrix * vec4(position, 1.0);
			vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
			vDepth = depth;
			gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
		}
	`,
	fragmentShader: /* glsl */ `
		uniform sampler2D tDiffuse;
		uniform float uTime;
		uniform vec3 uWater, uGlow, uFog, uOrbDirection;
		varying vec4 vMirror;
		varying vec3 vWorld;
		varying float vDepth;
		${noise}

		void main() {
			vec2 drift = vec2(uTime * 0.06, uTime * 0.1);
			float swell = fbm(vWorld.xz * vec2(0.16, 0.5) + drift) - 0.5;
			float ripple = noise(vWorld.xz * vec2(0.7, 3.2) - drift * 2.0) - 0.5;

			vec2 mirrorUv = vMirror.xy / vMirror.w;
			mirrorUv += vec2(swell * 0.012 + ripple * 0.004, swell * 0.03 + ripple * 0.012);
			vec3 reflection = texture2D(tDiffuse, mirrorUv).rgb;

			vec3 view = normalize(vWorld - cameraPosition);
			float fresnel = 0.45 + 0.5 * pow(1.0 - abs(view.y), 3.0);
			vec3 color = mix(uWater, reflection, clamp(fresnel + swell * 0.35, 0.0, 1.0));

			vec2 toOrb = normalize(uOrbDirection.xz);
			float across = abs(view.x * toOrb.y - view.z * toOrb.x);
			float path = smoothstep(0.075, 0.0, across + swell * 0.06);
			float glitter = smoothstep(0.62, 0.9, noise(vWorld.xz * vec2(1.3, 5.0) + drift * 3.0));
			color += uGlow * path * (0.12 + glitter * 0.6);

			float haze = smoothstep(60.0, 420.0, distance(vWorld, cameraPosition));
			color = mix(color, uFog, haze);

			gl_FragColor = vec4(color, smoothstep(0.0, 0.7, vDepth));
			#include <colorspace_fragment>
		}
	`
};

export function createLake({ tints }: Palette, time: IUniform<number>) {
	const surface = new PlaneGeometry(lake.radiusX * 2.8, lake.radiusZ * 2.8, 128, 90);
	const { position } = surface.attributes;
	const depths = Float32Array.from({ length: position.count }, (_, i) => {
		return waterLevel - groundHeight(lake.x + position.getX(i), lake.z - position.getY(i));
	});
	surface.setAttribute('depth', new BufferAttribute(depths, 1));

	const water = new Reflector(surface, {
		textureWidth: 1024,
		textureHeight: 640,
		clipBias: 0.003,
		shader: waterShader
	});
	water.rotation.x = -Math.PI / 2;
	water.position.set(lake.x, waterLevel, lake.z);

	const material = water.material as ShaderMaterial;
	material.transparent = true;
	Object.assign(material.uniforms, {
		uTime: time,
		uWater: { value: tints.water },
		uGlow: { value: tints.glow },
		uFog: { value: tints.fog },
		uOrbDirection: { value: orbDirection }
	});

	/* Mirroring redraws the whole valley, so reuse the last mirror image while nothing has moved. */
	const mirror = water.onBeforeRender;
	let stale = true;
	water.onBeforeRender = (...scene) => {
		if (!stale) return;
		stale = false;
		mirror.apply(water, scene);
	};

	return {
		water,
		refresh() {
			stale = true;
		}
	};
}
