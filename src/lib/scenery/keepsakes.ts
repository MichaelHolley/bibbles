import {
	AdditiveBlending,
	CylinderGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	PointLight,
	Sprite,
	SpriteMaterial,
	TorusGeometry,
	Vector2,
	Vector3,
	type IUniform,
	type Texture
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { swingAnchor } from './branches.js';
import type { Palette } from './palettes.js';
import { groundHeight } from './terrain.js';

const hangingLanterns = [
	{ from: new Vector3(1.6, 3.8, 0.6), drop: 0.85 },
	{ from: new Vector3(-0.75, 3.7, 1), drop: 0.7 },
	{ from: new Vector3(2.5, 4.45, 0.5), drop: 1.05 }
];

function createSwing() {
	const drop = 2.55;
	const rope = (x: number) =>
		new CylinderGeometry(0.017, 0.017, drop, 6).translate(x, -drop / 2, 0);

	const swing = new Group();
	swing.add(
		new Mesh(
			mergeGeometries([rope(-0.36), rope(0.36)]),
			new MeshLambertMaterial({ color: '#c9ab7c' })
		),
		new Mesh(
			new RoundedBoxGeometry(0.98, 0.075, 0.34, 3, 0.03).translate(0, -drop, 0),
			new MeshLambertMaterial({ color: '#a8693f' })
		)
	);
	swing.position.copy(swingAnchor);
	swing.rotation.y = 0.3;
	swing.traverse((part) => (part.castShadow = true));
	return swing;
}

function createLanternKit(palette: Palette, glowTexture: Texture) {
	const metal = new MeshLambertMaterial({ color: '#4b3a33' });
	const glass = new MeshBasicMaterial();
	glass.color = palette.tints.lantern;

	const halo = new SpriteMaterial({
		map: glowTexture,
		blending: AdditiveBlending,
		transparent: true,
		depthWrite: false
	});
	halo.color = palette.tints.window;

	const outline = [
		[0.07, -0.16],
		[0.125, -0.11],
		[0.14, 0],
		[0.12, 0.1],
		[0.07, 0.15]
	].map(([x, y]) => new Vector2(x, y));
	const bulb = new LatheGeometry(outline, 20);
	const fittings = mergeGeometries([
		new CylinderGeometry(0.03, 0.12, 0.09, 16).translate(0, 0.19, 0),
		new CylinderGeometry(0.1, 0.1, 0.04, 16).translate(0, -0.17, 0),
		new TorusGeometry(0.05, 0.009, 6, 16).translate(0, 0.27, 0)
	]);

	function createLantern() {
		const lantern = new Group();
		const glow = new Sprite(halo);
		glow.scale.setScalar(2.3);
		lantern.add(new Mesh(bulb, glass), new Mesh(fittings, metal), glow);
		return lantern;
	}

	return { createLantern, metal, halo };
}

function createBooks() {
	const spines = [
		{ color: '#4f6f7f', width: 0.52, turn: 0.2 },
		{ color: '#b5533c', width: 0.46, turn: -0.15 },
		{ color: '#d6a24e', width: 0.4, turn: 0.4 }
	];

	const books = new Group();
	spines.forEach(({ color, width, turn }, i) => {
		const book = new Group();
		book.add(
			new Mesh(
				new RoundedBoxGeometry(width, 0.1, width * 0.72, 3, 0.03),
				new MeshLambertMaterial({ color })
			),
			new Mesh(
				new RoundedBoxGeometry(width * 0.96, 0.07, width * 0.7, 2, 0.01).translate(0.02, 0, 0.015),
				new MeshLambertMaterial({ color: '#f3e6cd' })
			)
		);
		book.position.y = 0.05 + i * 0.1;
		book.rotation.y = turn;
		books.add(book);
	});
	books.traverse((part) => (part.castShadow = true));
	return books;
}

export function createKeepsakes(palette: Palette, time: IUniform<number>, glowTexture: Texture) {
	const { createLantern, metal, halo } = createLanternKit(palette, glowTexture);
	const keepsakes = new Group();
	const swing = createSwing();

	const hanging = hangingLanterns.map(({ from, drop }) => {
		const cord = new Mesh(
			new CylinderGeometry(0.008, 0.008, drop, 5).translate(0, -drop / 2, 0),
			metal
		);
		const lantern = createLantern();
		lantern.position.y = -drop - 0.3;

		const pendulum = new Group().add(cord, lantern);
		pendulum.position.copy(from);
		return pendulum;
	});

	const place = (object: Group, x: number, z: number, lift: number) =>
		object.position.set(x, groundHeight(x, z) + lift, z);

	const books = createBooks();
	place(books, -1.25, 1.5, 0.12);

	const standing = createLantern();
	standing.scale.setScalar(1.5);
	place(standing, -0.72, 1.75, 0.38);

	const light = new PointLight();
	light.color = palette.tints.window;
	light.position.set(0.1, 2.6, 2.4);
	light.distance = 14;

	keepsakes.add(swing, ...hanging, books, standing);

	return {
		keepsakes,
		light,

		update() {
			swing.rotation.x = Math.sin(time.value * 0.9) * 0.075;
			hanging.forEach((pendulum, i) => {
				pendulum.rotation.z = Math.sin(time.value * 0.8 + i * 2) * 0.05;
			});
		},

		repaint() {
			halo.opacity = palette.levels.lantern * 0.75;
			light.intensity = palette.levels.lantern * 22;
		}
	};
}
