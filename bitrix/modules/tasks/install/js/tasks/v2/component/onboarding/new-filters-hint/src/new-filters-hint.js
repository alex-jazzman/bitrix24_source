import { ajax } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { NewFiltersHintPopup } from './new-filters-hint-popup';

const PROMOTION_ID = 'tasks_new_filters';

export class NewFiltersHint
{
	#application = null;

	static show(bindElement: HTMLElement, onDone: () => void): void
	{
		new this().showHint(bindElement, onDone);
	}

	// the banner queue slot is granted by the caller: this method only renders inside it
	showHint(bindElement: HTMLElement, onDone: () => void): void
	{
		// the slot may be granted long after the toolbar has been redrawn
		if (
			!bindElement
			|| !bindElement.isConnected
			|| bindElement.offsetParent === null
			|| bindElement.offsetWidth <= 0
		)
		{
			onDone();

			return;
		}

		const container = document.createElement('div');

		this.#application = BitrixVue.createApp(NewFiltersHintPopup, {
			bindElement,
			close: () => this.#destroy(onDone),
		});
		this.#application.mixin(locMixin);
		this.#application.mount(container);

		this.setViewed();
	}

	#destroy(onDone: () => void): void
	{
		if (this.#application)
		{
			this.#application.unmount();
			this.#application = null;
			onDone();
		}
	}

	setViewed(): void
	{
		void ajax.runAction('tasks.promotion.setViewed', {
			data: {
				promotion: PROMOTION_ID,
			},
		});
	}
}
