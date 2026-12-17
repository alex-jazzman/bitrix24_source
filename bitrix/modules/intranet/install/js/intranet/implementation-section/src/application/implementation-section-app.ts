import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BitrixVue } from 'ui.vue3';
import { createPinia } from 'ui.vue3.pinia';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { ImplementationSectionPage, type PageActions } from './implementation-section-page';
import { LoadPage } from '../feature/load-page/load-page';
import { AssignResponsible, RemoveResponsible } from '../feature/assign-responsible/assign-responsible';
import { SavePathChoice } from '../feature/save-path-choice/save-path-choice';
import { useImplementationSectionStore } from '../model/implementation-section/implementation-section-store';
import { type PageModel } from '../model/implementation-section/types';
import { type ImplementationSectionClient }
	from '../infrastructure/service/implementation-section-client/implementation-section-client';
import './app.css';

export type ImplementationSectionAppOptions = {
	initialPage?: PageModel,
	isReadOnly?: boolean,
	isLoading?: boolean,
	errorCode?: string | null,
};

export type AppLifecycle = {
	subscribe: () => void,
	destroy: () => void,
};

export class ImplementationSectionApplication
{
	#app: { unmount: () => void } | null = null;
	#loader: LoadPage;
	#pull: AppLifecycle | null = null;

	constructor(
		container: HTMLElement,
		client: ImplementationSectionClient,
		createPull: (execute: (payload: unknown) => Promise<void>) => AppLifecycle,
		options: ImplementationSectionAppOptions = {},
	)
	{
		if (!Type.isDomNode(container))
		{
			throw new TypeError('Implementation section container is required.');
		}

		const pinia = createPinia();
		const store = useImplementationSectionStore(pinia);
		this.#loader = new LoadPage(store, client, (page) => {
			EventEmitter.emit('BX.Intranet.ImplementationSection:stateChanged', {
				implementationSection: { isAvailable: true, progress: { ...page.overallProgress } },
			});
		});
		const actions: PageActions = {
			load: () => (options.isReadOnly ? Promise.resolve() : this.#loader.load()),
			savePath: (path) => (options.isReadOnly
				? Promise.resolve() : SavePathChoice.execute(path, this.#loader)),
			joinChat: () => (options.isReadOnly ? Promise.resolve(null) : this.#loader.joinChat()),
			assignResponsible: (moduleId, code, responsibleId, responsible = null) => (options.isReadOnly
				? Promise.resolve()
				: AssignResponsible.execute(moduleId, code, responsibleId, responsible, this.#loader)),
			removeResponsible: (moduleId, code) => (options.isReadOnly
				? Promise.resolve()
				: RemoveResponsible.execute(moduleId, code, this.#loader)),
		};
		if (options.isReadOnly)
		{
			if (options.initialPage)
			{
				store.replacePage(options.initialPage);
			}
			store.setLoading(options.isLoading ?? false);
			store.setError(options.errorCode ?? null);
		}

		const app = BitrixVue.createApp(ImplementationSectionPage, { store, actions, isReadOnly: options.isReadOnly === true });
		// Vue's plugin registration is supported by every browser targeted by this extension.
		// eslint-disable-next-line dot-notation
		app['use'](pinia);
		app.mixin(locMixin);
		app.mount(container);
		this.#app = app;
		if (!options.isReadOnly)
		{
			void this.#loader.load();
			this.#pull = createPull((payload) => this.#loader.handleUpdate(payload));
			this.#pull.subscribe();
		}
	}

	destroy(): void
	{
		this.#pull?.destroy();
		this.#pull = null;
		this.#loader.destroy();
		this.#app?.unmount();
		this.#app = null;
	}
}
