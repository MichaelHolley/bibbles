import {
	CustomBlending,
	DoubleSide,
	MeshLambertMaterial,
	OneFactor,
	ZeroFactor,
	type IUniform,
	type Texture
} from 'three';

type FoliageOptions = {
	time: IUniform<number>;
	/** GLSL that offsets `transformed`; `origin` is the instance position. */
	sway?: string;
	/** GLSL for the lighting normal, so flat cards shade like one soft volume. */
	normal?: string;
	attributes?: string;
	/** How strongly low sunlight glows through from behind. */
	translucency?: number;
	/** Sunlight bounced between leaves, which keeps shaded foliage warm instead of muddy. */
	scatter?: number;
	map?: Texture;
	vertexColors?: boolean;
};

export function createFoliageMaterial({
	time,
	sway = '',
	normal = 'normalize(mat3(instanceMatrix) * objectNormal)',
	attributes = '',
	translucency = 0,
	scatter = 0,
	map,
	vertexColors = false
}: FoliageOptions) {
	const material = new MeshLambertMaterial({ side: DoubleSide, vertexColors });

	if (map) {
		material.map = map;
		material.alphaTest = 0.35;
		material.alphaToCoverage = true;

		/* Keep the canvas itself opaque, or the page shines through every soft leaf edge. */
		material.blending = CustomBlending;
		material.blendSrc = OneFactor;
		material.blendDst = ZeroFactor;
		material.blendSrcAlpha = OneFactor;
		material.blendDstAlpha = OneFactor;
	}

	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = time;
		shader.uniforms.uTranslucency = { value: translucency };
		shader.uniforms.uScatter = { value: scatter };

		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nuniform float uTime;\n${attributes}`)
			.replace(
				'#include <defaultnormal_vertex>',
				`vec3 origin = instanceMatrix[3].xyz;
				vec3 transformedNormal = normalMatrix * (${normal});`
			)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway}`);

		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform float uTranslucency, uScatter;')
			/* Multisampling extrapolates colour on sub-pixel triangles, which shows as black specks. */
			.replace(
				'#include <color_fragment>',
				'#include <color_fragment>\ndiffuseColor.rgb = clamp(diffuseColor.rgb, 0.02, 1.5);'
			)
			.replace(
				'#include <fog_fragment>',
				'gl_FragColor.rgb = max(gl_FragColor.rgb, 0.0);\n#include <fog_fragment>'
			)
			.replace(
				'#include <normal_fragment_begin>',
				'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'
			)
			.replace(
				'#include <lights_fragment_begin>',
				`#include <lights_fragment_begin>
				float backlight = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
				reflectedLight.directDiffuse +=
					diffuseColor.rgb * directLight.color * backlight * uTranslucency;
				reflectedLight.indirectDiffuse +=
					diffuseColor.rgb * directionalLights[0].color * uScatter;`
			);
	};
	material.customProgramCacheKey = () => sway + normal + attributes;

	return material;
}
