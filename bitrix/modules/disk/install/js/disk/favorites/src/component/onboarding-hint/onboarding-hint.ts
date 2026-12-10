import { Dom, Loc, Tag } from 'main.core';
import { type Popup, type PopupOptions } from 'main.popup';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import 'ui.design-tokens';

/**
 * BX.Main.PopupManager of main.popup; the application passes it in.
 */
export type HintPopupManager = {
	create(options: PopupOptions): Popup,
};

/**
 * BX.UI.A11y.LiveAnnouncer of ui.a11y; the application passes it in.
 */
export type HintAnnouncer = {
	announce(message: string): unknown,
};

export type OnboardingHintOptions = {
	bindElement: HTMLElement,
	onClose: () => void,
	popupManager: HintPopupManager,
	announcer: HintAnnouncer,
};

const POPUP_ID = 'disk-favorites-onboarding';
const TITLE_ID = `${POPUP_ID}-title`;
const POPUP_WIDTH = 320;
const CLOSE_ICON_SELECTOR = '.popup-window-close-icon';
// main.popup places an angled popup this far left of the bind element and draws the arrow this wide.
const ANGLE_BIND_SHIFT = 40;
const ANGLE_ARROW_WIDTH = 33;

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

/**
 * The one-step hint about the star and the filter of the favorites, hung under the field of the filter.
 * Every way to close it - the action, the cross, Escape - ends in onClose.
 */
export class OnboardingHint
{
	#options: OnboardingHintOptions;
	#popup: Popup | null = null;

	constructor(options: OnboardingHintOptions)
	{
		this.#options = options;
	}

	show(): void
	{
		this.#popup = this.#createPopup();
		this.#popup.show();
		this.#announce();
	}

	close(): void
	{
		this.#popup?.close();
	}

	#createPopup(): Popup
	{
		const popup = this.#options.popupManager.create({
			id: POPUP_ID,
			bindElement: this.#options.bindElement,
			content: this.#getContent(),
			width: POPUP_WIDTH,
			angle: { offset: this.#getAngleOffset() },
			closeIcon: true,
			closeByEsc: true,
			autoHide: false,
			cacheable: false,
			// Nobody asked for the hint, so it does not take the focus away from the list.
			focusTrap: false,
			ariaLabelledBy: TITLE_ID,
			events: {
				onClose: (): void => this.#options.onClose(),
			},
		});

		const closeIcon = popup.getPopupContainer().querySelector<HTMLElement>(CLOSE_ICON_SELECTOR);
		if (closeIcon)
		{
			Dom.attr(closeIcon, 'aria-label', phrase('DISK_FAVORITES_ONBOARDING_CLOSE_ARIA'));
		}

		return popup;
	}

	// The arrow lands on the horizontal center of the filter box; the popup itself stays where main.popup puts it.
	#getAngleOffset(): number
	{
		const width = this.#options.bindElement.offsetWidth;

		return Math.max(0, Math.round((width / 2) + ANGLE_BIND_SHIFT - (ANGLE_ARROW_WIDTH / 2)));
	}

	#getContent(): HTMLElement
	{
		const action = new Button({
			text: phrase('DISK_FAVORITES_ONBOARDING_ACTION'),
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.SMALL,
			wide: true,
			dataset: { testid: 'disk-favorites-onboarding-action' },
			onclick: (): void => this.close(),
		}).render();
		Dom.addClass(action, 'disk-favorites-onboarding__action');

		// The hint has no stylesheet of its own: the few rules it needs stay with the markup, on design tokens.
		return Tag.render`
			<div
				class="disk-favorites-onboarding"
				data-testid="disk-favorites-onboarding"
				style="display: flex; flex-direction: column; gap: var(--ui-space-stack-xs);
					padding: var(--ui-space-inset-xs) var(--ui-space-inset-sm);"
			>
				<div
					id="${TITLE_ID}"
					class="disk-favorites-onboarding__title"
					style="color: var(--ui-color-base-1); font-size: var(--ui-font-size-xl);
						font-weight: var(--ui-font-weight-semi-bold); line-height: var(--ui-font-line-height-md);"
				>${phrase('DISK_FAVORITES_ONBOARDING_TITLE')}</div>
				<div
					class="disk-favorites-onboarding__text"
					style="color: var(--ui-color-base-3); font-size: var(--ui-font-size-md);
						line-height: var(--ui-font-line-height-lg);"
				>${phrase('DISK_FAVORITES_ONBOARDING_TEXT')}</div>
				${action}
			</div>
		`;
	}

	#announce(): void
	{
		this.#options.announcer.announce([
			phrase('DISK_FAVORITES_ONBOARDING_TITLE'),
			phrase('DISK_FAVORITES_ONBOARDING_TEXT'),
		].join('. '));
	}
}
