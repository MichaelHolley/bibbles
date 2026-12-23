import { z } from 'zod';
import { load, save } from '#lib/storage.js';

const key = 'bibbles:scenery';

class SceneryStore {
	enabled = $state(load(key, z.boolean(), true));
	failed = $state(false);
	visible = $derived(this.enabled && !this.failed);

	toggle() {
		this.enabled = !this.visible;
		this.failed = false;
		save(key, this.enabled);
	}
}

export const scenery = new SceneryStore();
