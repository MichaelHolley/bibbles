<script lang="ts">
	import { scenery } from '#lib/scenery/scenery.svelte.js';
	import type { Valley } from '#lib/scenery/valley.js';
	import { theme } from '#lib/theme.svelte.js';

	let valley = $state.raw<Valley>();
	let grip: { x: number; y: number } | null = null;

	function mountValley(canvas: HTMLCanvasElement) {
		let cancelled = false;
		let mounted: Valley | undefined;

		async function build() {
			try {
				const { createValley } = await import('#lib/scenery/valley.js');
				if (cancelled) return;
				mounted = createValley(canvas, theme.current);
				valley = mounted;
			} catch (error) {
				if (cancelled) return;
				console.warn('The scenery could not be drawn', error);
				scenery.failed = true;
			}
		}
		void build();

		return () => {
			cancelled = true;
			mounted?.destroy();
		};
	}

	$effect(() => {
		valley?.setMood(theme.current);
	});

	function onpointerdown(event: PointerEvent & { currentTarget: HTMLCanvasElement }) {
		if (!event.isPrimary || event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		grip = { x: event.clientX, y: event.clientY };
	}

	function onpointermove(event: PointerEvent) {
		if (!grip || !event.isPrimary) return;
		valley?.drag(
			(event.clientX - grip.x) / window.innerWidth,
			(event.clientY - grip.y) / window.innerHeight
		);
	}

	function onlostpointercapture() {
		grip = null;
		valley?.release();
	}
</script>

<canvas
	class={[
		'fixed inset-0 h-lvh w-full cursor-grab touch-pan-y transition-opacity duration-1000 select-none active:cursor-grabbing',
		!valley && 'opacity-0'
	]}
	aria-hidden="true"
	{onpointerdown}
	{onpointermove}
	{onlostpointercapture}
	{@attach mountValley}
></canvas>
