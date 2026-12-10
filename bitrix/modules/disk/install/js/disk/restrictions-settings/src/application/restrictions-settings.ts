import { BitrixVue } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { type QuotaFilterOptions, type QuotaGridOptions } from '../component/quota-section/quota-section';

import { App } from './app';

export type RestrictionsSettingsOptions = {
	container: HTMLElement,
	// Sections the portal allowed, in the order the page shows them.
	sections: string[],
	// Section the page opens on; the first allowed one answers for an empty or unknown name.
	initialSection: string | null,
	// The filter of the limits list the page drew hidden for the section to take; none without it.
	quotaFilter?: QuotaFilterOptions | null,
	// The grid of the limits list the page drew hidden for the section to take; none without it.
	quotaGrid?: QuotaGridOptions | null,
	// The layout of a standalone page draws the title of the page itself, so the rail keeps its own
	// title off the screen.
	showRailTitle?: boolean,
};

/**
 * Page application of the Disk restrictions section. The page shell owns the container
 * and the access check; the application owns everything inside the container.
 */
export class RestrictionsSettings
{
	#app: ReturnType<typeof BitrixVue.createApp>;

	constructor(options: RestrictionsSettingsOptions)
	{
		this.#app = BitrixVue.createApp(App, {
			availableSections: options.sections,
			initialSection: options.initialSection,
			quotaFilter: options.quotaFilter ?? null,
			quotaGrid: options.quotaGrid ?? null,
			showRailTitle: options.showRailTitle ?? true,
		});
		this.#app.mixin(locMixin);
		this.#app.mount(options.container);
	}

	destroy(): void
	{
		this.#app.unmount();
	}
}
