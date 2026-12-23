import {
	CanvasTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RGBAFormat
} from 'three';
import { between, createRandom } from './random.js';

type Brush = CanvasRenderingContext2D;

function paint(size: number, draw: (brush: Brush) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;

	const brush = canvas.getContext('2d', { willReadFrequently: true });
	if (!brush) throw new Error('2D canvas is unavailable');
	draw(brush);
	return { canvas, brush };
}

/** Fills transparent texels with a leaf tone; canvas leaves them black, which mipmaps into dark rims. */
function cutout(size: number, draw: (brush: Brush) => void) {
	const { brush } = paint(size, draw);
	const pixels = new Uint8Array(brush.getImageData(0, 0, size, size).data);

	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) pixels.fill(205, i, i + 3);
	}

	const texture = new DataTexture(pixels, size, size, RGBAFormat);
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 4;
	texture.needsUpdate = true;
	return texture;
}

function drawLeaf(brush: Brush, length: number, tone: number) {
	const width = length * 0.34;
	const grey = (value: number) => `rgb(${value} ${value} ${value})`;

	brush.fillStyle = grey(tone);
	brush.beginPath();
	brush.moveTo(0, 0);
	brush.bezierCurveTo(length * 0.2, -width, length * 0.65, -width * 0.9, length, 0);
	brush.bezierCurveTo(length * 0.65, width * 0.9, length * 0.2, width, 0, 0);
	brush.fill();

	brush.strokeStyle = grey(tone * 0.78);
	brush.lineWidth = Math.max(1, length * 0.025);
	brush.beginPath();
	brush.moveTo(-length * 0.14, 0);
	brush.lineTo(length * 0.88, 0);
	brush.stroke();
}

export function createLeafClusterTexture() {
	const size = 512;
	const random = createRandom(71);

	return cutout(size, (brush) => {
		brush.fillStyle = 'rgb(200 200 200)';
		brush.beginPath();
		brush.arc(size / 2, size / 2, 40, 0, Math.PI * 2);
		brush.fill();

		for (let i = 0; i < 46; i++) {
			const angle = random() * Math.PI * 2;
			const distance = (1 - i / 46) * size * 0.31;

			brush.save();
			brush.translate(size / 2 + Math.cos(angle) * distance, size / 2 + Math.sin(angle) * distance);
			brush.rotate(angle + between(random, -0.9, 0.9));
			drawLeaf(brush, between(random, 66, 96), between(random, 165, 255));
			brush.restore();
		}
	});
}

export function createLeafTexture() {
	return cutout(128, (brush) => {
		brush.translate(18, 64);
		drawLeaf(brush, 104, 235);
	});
}

export function createFlowerTexture() {
	return cutout(128, (brush) => {
		brush.translate(64, 64);
		for (let i = 0; i < 7; i++) {
			brush.rotate((Math.PI * 2) / 7);
			brush.fillStyle = i % 2 ? '#fff' : '#e4e4e4';
			brush.beginPath();
			brush.ellipse(34, 0, 25, 14, 0, 0, Math.PI * 2);
			brush.fill();
		}
		brush.fillStyle = '#d9a441';
		brush.beginPath();
		brush.arc(0, 0, 14, 0, Math.PI * 2);
		brush.fill();
	});
}

export function createGlowTexture() {
	const { canvas } = paint(128, (brush) => {
		const gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
		gradient.addColorStop(0, 'rgb(255 255 255 / 1)');
		gradient.addColorStop(0.25, 'rgb(255 255 255 / 0.42)');
		gradient.addColorStop(0.6, 'rgb(255 255 255 / 0.09)');
		gradient.addColorStop(1, 'rgb(255 255 255 / 0)');
		brush.fillStyle = gradient;
		brush.fillRect(0, 0, 128, 128);
	});
	return new CanvasTexture(canvas);
}
