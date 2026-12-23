export const noise = /* glsl */ `
	float hash(vec2 p) {
		vec3 q = fract(vec3(p.xyx) * 0.1031);
		q += dot(q, q.yzx + 33.33);
		return fract((q.x + q.y) * q.z);
	}

	float noise(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(
			mix(hash(i), hash(i + vec2(1, 0)), f.x),
			mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
			f.y
		);
	}

	float fbm(vec2 p) {
		float sum = 0.0;
		float weight = 0.5;
		for (int i = 0; i < 4; i++) {
			sum += noise(p) * weight;
			p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
			weight *= 0.5;
		}
		return sum / 0.9375;
	}
`;
