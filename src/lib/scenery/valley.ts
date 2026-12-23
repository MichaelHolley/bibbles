import {
	DirectionalLight,
	Fog,
	Group,
	HemisphereLight,
	MathUtils,
	Mesh,
	PerspectiveCamera,
	Points,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import { createAtmosphere } from './atmosphere.js';
import { createBackdrop } from './backdrop.js';
import { createForest } from './forest.js';
import { createHomestead } from './homestead.js';
import { createKeepsakes } from './keepsakes.js';
import { createLake } from './lake.js';
import { createMeadow } from './meadow.js';
import { Palette, type Mood } from './palettes.js';
import { createGround } from './terrain.js';
import { createGlowTexture, createLeafClusterTexture } from './textures.js';
import { createTree } from './tree.js';

const frameInterval = 1000 / 30;
const maxPixelRatio = 1.5;

/** Hilltop things live on their own layer, which the lake's mirror camera does not see. */
const hilltopLayer = 1;
const mirrorInterval = 1.5;

const pivot = new Vector3(0, 3.5, 0);
const rest = { yaw: 0, pitch: 0.165, distance: 16 };
const reach = { yaw: 0.24, pitch: 0.09 };

export type Valley = ReturnType<typeof createValley>;

export function createValley(canvas: HTMLCanvasElement, initialMood: Mood) {
	const renderer = new WebGLRenderer({ canvas, antialias: true });
	renderer.shadowMap.enabled = true;

	const palette = new Palette();
	const time = { value: 0 };

	const scene = new Scene();
	const fog = new Fog(0xffffff, 28, 300);
	fog.color = palette.tints.fog;
	scene.fog = fog;

	const clusterTexture = createLeafClusterTexture();
	const glowTexture = createGlowTexture();

	const backdrop = createBackdrop(palette, time);
	const lake = createLake(palette, time);
	const homestead = createHomestead(palette, time);
	const atmosphere = createAtmosphere(palette, time, glowTexture);
	const tree = createTree(time, clusterTexture);
	const keepsakes = createKeepsakes(palette, time, glowTexture);

	const hilltop = new Group().add(
		createMeadow(time),
		tree.tree,
		keepsakes.keepsakes,
		atmosphere.motes
	);
	hilltop.traverse((object) => object.layers.set(hilltopLayer));

	scene.add(
		backdrop.backdrop,
		createGround(time),
		createForest(time, clusterTexture),
		homestead.homestead,
		lake.water,
		atmosphere.distant,
		hilltop,
		keepsakes.light
	);

	const fill = new HemisphereLight();
	fill.color = palette.tints.skyFill;
	fill.groundColor = palette.tints.groundFill;

	const key = new DirectionalLight();
	key.color = palette.tints.key;
	key.position.set(-11, 15, -17);
	key.target.position.set(1, 1, 3);
	key.castShadow = true;
	key.shadow.mapSize.set(2048, 2048);
	key.shadow.normalBias = 0.05;
	Object.assign(key.shadow.camera, {
		left: -13,
		right: 13,
		top: 13,
		bottom: -13,
		near: 1,
		far: 60
	});
	scene.add(fill, key, key.target);

	const camera = new PerspectiveCamera(40, 1, 0.5, 1000);
	camera.layers.enable(hilltopLayer);
	const calm = matchMedia('(prefers-reduced-motion: reduce)');

	const drag = { yaw: 0, pitch: 0, active: false };
	const view = { yaw: 0, pitch: 0 };
	let nightTarget = initialMood === 'ember' ? 1 : 0;
	let night = nightTarget;

	let frame = 0;
	let lastRender = 0;
	let mirroredAt = 0;

	function paint() {
		palette.blend(night);
		backdrop.repaint();
		atmosphere.repaint();
		keepsakes.repaint();
		lake.refresh();

		fill.intensity = palette.levels.fill;
		key.intensity = palette.levels.keyLight;
	}

	function animate(delta: number) {
		tree.update(delta);
		homestead.update();
		atmosphere.update();
		keepsakes.update();
	}

	/** The mirror only has to keep up with the camera; drifting clouds can lag a moment. */
	function refreshMirror(travel: number) {
		if (travel < 0.00002 && time.value - mirroredAt < mirrorInterval) return;
		mirroredAt = time.value;
		lake.refresh();
	}

	function placeCamera() {
		const yaw = rest.yaw + view.yaw;
		const pitch = rest.pitch + view.pitch;

		camera.position.set(
			pivot.x + Math.sin(yaw) * Math.cos(pitch) * rest.distance,
			pivot.y + Math.sin(pitch) * rest.distance,
			pivot.z + Math.cos(yaw) * Math.cos(pitch) * rest.distance
		);
		camera.lookAt(pivot);
	}

	function render(now: number) {
		frame = requestAnimationFrame(render);
		const elapsed = now - lastRender;
		if (elapsed < frameInterval - 2) return;

		lastRender = now;
		const delta = Math.min(elapsed / 1000, 0.1);

		const before = view.yaw + view.pitch;
		const follow = drag.active ? 7 : 1.7;
		view.yaw = MathUtils.damp(view.yaw, drag.yaw, follow, delta);
		view.pitch = MathUtils.damp(view.pitch, drag.pitch, follow, delta);
		placeCamera();

		if (night !== nightTarget) {
			const next = MathUtils.damp(night, nightTarget, 2.5, delta);
			night = Math.abs(next - nightTarget) < 0.002 ? nightTarget : next;
			paint();
		}

		if (!calm.matches) {
			time.value += delta;
			animate(delta);
		}
		refreshMirror(Math.abs(view.yaw + view.pitch - before));
		renderer.render(scene, camera);

		if (calm.matches && isSettled()) stop();
	}

	function isSettled() {
		const travel = Math.abs(view.yaw - drag.yaw) + Math.abs(view.pitch - drag.pitch);
		return !drag.active && night === nightTarget && travel < 0.0005;
	}

	function start() {
		if (!frame) frame = requestAnimationFrame(render);
	}

	function stop() {
		cancelAnimationFrame(frame);
		frame = 0;
	}

	function resize() {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!width || !height) return;

		renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio));
		renderer.setSize(width, height, false);

		/* Shift the picture, not the camera, so the tree clears the timer card but stays the pivot. */
		const besideCard = width >= 1024;
		camera.aspect = width / height;
		camera.fov = besideCard ? 40 : 66;
		camera.setViewOffset(
			width,
			height,
			besideCard ? -width * 0.24 : 0,
			besideCard ? 0 : height * 0.24,
			width,
			height
		);

		placeCamera();
		lake.refresh();
		renderer.render(scene, camera);
		start();
	}

	paint();
	animate(0);
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	calm.addEventListener('change', start);

	resize();
	renderer.shadowMap.autoUpdate = false;

	return {
		setMood(mood: Mood) {
			nightTarget = mood === 'ember' ? 1 : 0;
			start();
		},

		/** Offsets are fractions of the viewport; tanh makes the limit feel soft instead of a wall. */
		drag(x: number, y: number) {
			drag.active = true;
			drag.yaw = -Math.tanh(x * 2.2) * reach.yaw;
			drag.pitch = Math.tanh(y * 2.2) * reach.pitch;
			start();
		},

		release() {
			drag.active = false;
			drag.yaw = 0;
			drag.pitch = 0;
			start();
		},

		destroy() {
			stop();
			observer.disconnect();
			calm.removeEventListener('change', start);

			scene.traverse((object) => {
				if (!(object instanceof Mesh || object instanceof Points)) return;
				object.geometry.dispose();
				object.material.dispose();
			});
			clusterTexture.dispose();
			glowTexture.dispose();
			lake.water.dispose();
			key.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
