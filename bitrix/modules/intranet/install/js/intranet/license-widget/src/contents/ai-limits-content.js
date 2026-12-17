import { Tag } from 'main.core';
import { AiLimitsWidget } from 'vibecodeconnector.ai-limits';
import { Content } from './content';

export class AiLimitsContent extends Content
{
	#widget = null;

	getLayout(): HTMLElement
	{
		return this.cache.remember('layout', () => {
			const scope = this.getOptions().view.scope;
			const container = Tag.render`<div data-testid="ai-limits-${scope}-widget-row"></div>`;
			this.#widget = new AiLimitsWidget(container, this.getOptions().view, {
				onHintVisibility: this.getOptions().onHintVisibility,
				onPersonalOpen: (view) => {
					const host = this.getOptions().host;
					this.#widget.openPersonalFromWidget(
						host.getBasePopup().getPopup(),
						host.getOptions().target,
						view,
						() => host.show(),
					);
				},
			});

			return container;
		});
	}

	getConfig(): Object
	{
		return {
			html: this.getLayout(),
			padding: 0,
			attrs: { 'data-vibecodeconnector-ai-limits-widget': this.getOptions().view.scope },
		};
	}

	show(): void
	{
		void this.#widget?.show();
	}

	close(): void
	{
		this.#widget?.close();
	}

	destroy(): void
	{
		this.#widget?.destroy();
	}
}
