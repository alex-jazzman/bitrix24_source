import { Loc, Tag, Type } from 'main.core';
import { type Popup, PopupManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { LiveAnnouncer } from 'ui.a11y';
import { BannerDispatcher } from 'ui.banner-dispatcher';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import 'ui.design-tokens';

import { markOnboardingShown } from '../feature/mark-onboarding-shown/mark-onboarding-shown';

import './restrictions-onboarding.css';

export type RestrictionsOnboardingOptions = {
	sectionUrl?: string | null,
};

const POPUP_ID = 'disk-restrictions-onboarding';
const TITLE_ID = `${POPUP_ID}-title`;
const POPUP_WIDTH = 320;

// The width is the one of the layout of the section: the rail of sections stands beside a card
// wide enough to hold the table of limits, and a narrower slider wraps the card.
const SECTION_SLIDER_WIDTH = 1120;

// The settings button of the toolbar. The entry of the menu the hint speaks about reaches the page
// only once the menu is opened, so the button that opens it is what the hint points at.
const SETTINGS_BUTTON_SELECTOR = '.js-disk-settings-button';

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

/**
 * The hint about the section of Disk restrictions, shown once to an administrator who has not been
 * offered the section yet. Whether there is anything to offer is decided by the page: it carries
 * the answer along with itself and raises the hint only when there is.
 */
export class RestrictionsOnboarding
{
	#bindElement: HTMLElement;
	#sectionUrl: string | null;
	#popup: Popup | null = null;

	static show(options: RestrictionsOnboardingOptions = {}): void
	{
		const bindElement = document.querySelector<HTMLElement>(SETTINGS_BUTTON_SELECTOR);
		if (!Type.isDomNode(bindElement))
		{
			return;
		}

		new this(bindElement, options).show();
	}

	constructor(bindElement: HTMLElement, options: RestrictionsOnboardingOptions = {})
	{
		this.#bindElement = bindElement;
		this.#sectionUrl = options.sectionUrl ?? null;
	}

	show(): void
	{
		BannerDispatcher.normal.toQueue((onDone: Function): Object => {
			this.#popup = this.#createPopup(onDone);
			this.#popup.show();
			this.#announce();
			markOnboardingShown();

			// ui.auto-launch types the callback as `(done) => {}` and discards what it returns.
			return {};
		});
	}

	#createPopup(onDone: Function): Popup
	{
		return PopupManager.create({
			id: POPUP_ID,
			bindElement: this.#bindElement,
			content: this.#getContent(),
			width: POPUP_WIDTH,
			offsetLeft: this.#getPopupOffsetLeft(),
			angle: true,
			closeIcon: true,
			closeByEsc: true,
			autoHide: false,
			cacheable: false,
			// Nobody asked for the hint, so it does not take the focus away from what the
			// administrator is doing. Esc closes it wherever the focus is.
			focusTrap: false,
			ariaLabelledBy: TITLE_ID,
			events: {
				onClose: () => onDone(),
			},
		});
	}

	#getPopupOffsetLeft(): number
	{
		return this.#bindElement.getBoundingClientRect().width / 2;
	}

	#getContent(): HTMLElement
	{
		return Tag.render`
			<div class="disk-restrictions-onboarding" data-testid="disk-restrictions-onboarding">
				<div
					id="${TITLE_ID}"
					class="disk-restrictions-onboarding__title"
					data-testid="disk-restrictions-onboarding-title"
				>${phrase('DISK_RESTRICTIONS_ONBOARDING_TITLE')}</div>
				<div
					class="disk-restrictions-onboarding__text"
					data-testid="disk-restrictions-onboarding-text"
				>${phrase('DISK_RESTRICTIONS_ONBOARDING_TEXT')}</div>
				${this.#renderAction()}
			</div>
		`;
	}

	// The hint offers the section only when the page has told where it is: an administrator whose
	// tariff keeps the section closed is left with the hint alone.
	#renderAction(): HTMLElement | null
	{
		const sectionUrl = this.#sectionUrl;
		if (sectionUrl === null)
		{
			return null;
		}

		return new Button({
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.SMALL,
			wide: true,
			// The button never collapses - it is here for its text - but ui.buttons asks for the icon anyway.
			collapsedIcon: '',
			text: phrase('DISK_RESTRICTIONS_ONBOARDING_ACTION'),
			className: 'disk-restrictions-onboarding__action',
			dataset: { testid: 'disk-restrictions-onboarding-action' },
			onclick: (): Object => {
				this.#openSection(sectionUrl);

				// ui.buttons types the click handler as `() => {}` and discards what it returns.
				return {};
			},
		}).render();
	}

	// A cached slider brings the previous page back with its unsaved edits: the section is raised anew.
	#openSection(sectionUrl: string): void
	{
		this.#popup?.close();
		SidePanel.Instance.open(sectionUrl, { width: SECTION_SLIDER_WIDTH, cacheable: false });
	}

	#announce(): void
	{
		LiveAnnouncer.announce([
			phrase('DISK_RESTRICTIONS_ONBOARDING_TITLE'),
			phrase('DISK_RESTRICTIONS_ONBOARDING_TEXT'),
		].join('. '));
	}
}
