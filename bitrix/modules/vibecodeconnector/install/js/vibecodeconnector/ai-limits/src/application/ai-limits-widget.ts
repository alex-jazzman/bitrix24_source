import type { Popup } from 'main.popup';
import { type LimitsView, type Scope } from '../const/types';
import { mapDtoToModel } from '../infrastructure/service/mappers';
import { AiLimits } from './ai-limits';
import { type PersonalPopupNavigation } from './personal-popup';
import { WidgetRow } from './widget-row';

type Options = {
	onHintVisibility?: (shown: boolean, sliderOpening: boolean) => void;
	onPersonalOpen?: (view: LimitsView) => void;
	onOpen?: (scope: Scope) => void;
};

export class AiLimitsWidget
{
	#facade = new AiLimits({
		personalUrl: '/?AI_LIMITS_POPUP=Y',
		companyUrl: '/ai-limits/company/',
		source: 'widget',
		onViewLoaded: (view) => this.#row.update(view),
	});
	#row: WidgetRow;

	constructor(private container: HTMLElement, dto: unknown, options: Options = {})
	{
		const view = mapDtoToModel(dto);
		this.#row = new WidgetRow(
			view.scope, container, this.#facade, view, options.onHintVisibility, options.onPersonalOpen, options.onOpen,
		);
		this.#row.mount();
	}

	show(): Promise<void>
	{
		return this.#row.show();
	}

	close(): void
	{
		this.#row.close();
	}

	destroy(): void
	{
		this.#row.dispose();
		this.#facade.destroy();
	}

	openPersonalPopup(anchor: HTMLElement, view: LimitsView, navigation: PersonalPopupNavigation): void
	{
		this.#facade.openPersonalPopup(anchor, view, navigation);
	}

	openPersonalFromWidget(popup: Popup, anchor: HTMLElement, view: LimitsView, showWidget: () => void): void
	{
		const { left, top } = popup.getPopupContainer().getBoundingClientRect();
		const details = this.container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]');
		const trigger = anchor.querySelector<HTMLButtonElement>('button') ?? anchor;
		this.withoutWidgetAnimation(popup, () => popup.close());

		this.openPersonalPopup(trigger, view, {
			position: { left, top },
			onBack: () => {
				if (popup.isDestroyed())
				{
					return;
				}
				this.withoutWidgetAnimation(popup, showWidget);
				details?.focus({ preventScroll: true });
			},
		});
	}

	private withoutWidgetAnimation(popup: Popup, action: () => void): void
	{
		popup.setAnimation(false);
		try
		{
			action();
		}
		finally
		{
			popup.setAnimation('fading-slide');
		}
	}
}
