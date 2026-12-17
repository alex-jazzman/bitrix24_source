import { ajax, Runtime, Tag, Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Content } from './content';

const ARTWORK_VARIANTS = ['crown', 'polaroid', 'headphones', 'boot', 'horn', 'vinyl'];

export class AnnualSummaryContent extends Content
{
	#annualSummaryPopup = null;
	#loading = false;
	#artworkVariant = null;

	getConfig(): Object
	{
		return {
			...super.getConfig(),
			margin: '-20px 13px 5px',
			withoutBackground: true,
		};
	}

	getLayout(): HTMLElement
	{
		return this.cache.remember('layout', () => {
			return Tag.render`
				<button
						type="button"
						data-testid="bx-avatar-widget-tool-${this.getId()}"
						onclick="${this.onClick.bind(this)}"
						class="intranet-avatar-widget-item__wrapper intranet-avatar-widget-annual-summary-tool__wrapper"
						>
						<span class="intranet-avatar-widget-annual-summary-tool__background" aria-hidden="true"></span>
						<span class="intranet-avatar-widget-annual-summary-tool__pill">
							<span class="intranet-avatar-widget-annual-summary-tool__title">${this.getTitle()}</span>
						</span>
						<span class="intranet-avatar-widget-annual-summary-tool__illustration" aria-hidden="true"></span>
				</button>
			`;
		});
	}

	onProfileShow(): void
	{
		const candidates = ARTWORK_VARIANTS.filter((variant) => variant !== this.#artworkVariant);
		const variant = candidates[Math.floor(Math.random() * candidates.length)];
		const layout = this.getLayout();
		const classPrefix = 'intranet-avatar-widget-annual-summary-tool__wrapper--';
		if (this.#artworkVariant !== null)
		{
			Dom.removeClass(layout, `${classPrefix}${this.#artworkVariant}`);
		}

		Dom.addClass(layout, `${classPrefix}${variant}`);
		this.#artworkVariant = variant;
	}

	getTitle(): string
	{
		return this.getOptions().title;
	}

	onClick(): void
	{
		if (this.#loading)
		{
			return;
		}

		if (this.#annualSummaryPopup)
		{
			this.#annualSummaryPopup.show();
			EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:openChild');

			return;
		}

		this.#loading = true;
		const layout = this.getLayout();
		layout.disabled = true;
		layout.setAttribute('aria-busy', 'true');
		Dom.addClass(layout, 'intranet-avatar-widget-annual-summary-tool__wrapper--loading');

		Promise.all([
			Runtime.loadExtension('intranet.notify-banner.annual-summary'),
			ajax.runAction('intranet.v2.AnnualSummary.load'),
		]).then(([{ AnnualSummary, markAnnualSummaryOnShow }, { data: cards }]) => {
			if (!Array.isArray(cards) || cards.length === 0)
			{
				return;
			}

			EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:openChild');
			this.#annualSummaryPopup = new AnnualSummary(cards, {
				section: 'profile',
				initiator: layout,
			});
			markAnnualSummaryOnShow(this.#annualSummaryPopup);
			this.#annualSummaryPopup.show();
		}).catch((error) => {
			console.error(error);
		}).finally(() => {
			this.#loading = false;
			layout.disabled = false;
			layout.removeAttribute('aria-busy');
			Dom.removeClass(layout, 'intranet-avatar-widget-annual-summary-tool__wrapper--loading');
		});
	}

	getId(): string
	{
		return 'annual-summary';
	}
}
