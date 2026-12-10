import { Tag, Dom } from 'main.core';
import { BaseCache, MemoryCache } from 'main.core.cache';
import { EventEmitter } from 'main.core.events';
import { Popup, PopupManager, type PopupTargetOptions } from 'main.popup';
import { BitrixVue, VueCreateAppResult } from 'ui.vue3';

import { UserMiniProfileComponent } from './components/app';
import { MiniProfileDirection } from './type';
import type { UserMiniProfileOptions } from './type';
import { resolveViewportDirection } from './lib/resolve-popup-direction';
import type { PopupVerticalPosition, ReservedHeight } from './lib/resolve-popup-direction';
import { Tracking } from './utils/tracking';

import 'ui.design-tokens';
import './style.css';

export const PopupPrefixId = 'intranet-user-mini-profile-';
const FixedAngleOffset = 23;
const PopupMaxHeight = 517;

export class UserMiniProfile
{
	#options: UserMiniProfileOptions;

	#cache: BaseCache = new MemoryCache();
	#tracking: Tracking;

	#app: VueCreateAppResult | null = null;
	#popupDirection: ?PopupVerticalPosition = null;

	#closeHandler: () => void = null;

	constructor(options: UserMiniProfileOptions)
	{
		this.#options = options;

		this.#tracking = new Tracking({
			popup: this.#getPopup(),
			bindElement: options.bindElement,
		});
		this.#closeHandler = () => this.close();

		this.#bindEvents();
	}

	destroy(): void
	{
		this.#tracking.unbindTracking();
		this.#getPopup().destroy();
		this.#app?.unmount();

		EventEmitter.unsubscribe('SidePanel.Slider:onOpen', this.#closeHandler);
		EventEmitter.unsubscribe('Intranet.User.MiniProfile:close', this.#closeHandler);
	}

	show(): void
	{
		this.#createAppIfNeed();

		const popup = this.#getPopup();
		if (!popup.isShown())
		{
			this.#popupDirection = null;
		}

		popup.show();
	}

	close(): void
	{
		this.#popupDirection = null;
		this.#getPopup().close();

		PopupManager.getPopups()
			.filter((popup) => popup.isShown() && popup.getId().includes(PopupPrefixId))
			.forEach((popup) => {
				popup.close();
			})
		;
	}

	setBindElement(element: ?HTMLElement): void
	{
		if (this.#options.bindElement === element)
		{
			return;
		}

		const popup = this.#getPopup();
		this.#popupDirection = null;
		popup.close();
		popup.setBindElement(element);
		this.#tracking.setBindElement(element);

		this.#options.bindElement = element;
	}

	setDirection(direction: ?string): void
	{
		if (this.#options.direction === direction)
		{
			return;
		}

		this.#options.direction = direction;
		this.#popupDirection = null;

		const popup = this.#getPopup();
		if (popup.isShown())
		{
			popup.adjustPosition();
		}
	}

	getBindElement(): ?HTMLElement
	{
		return this.#options.bindElement;
	}

	#getPopup(): Popup
	{
		return this.#cache.remember('popup', () => {
			const popup = new Popup({
				className: 'intranet-user-mini-profile-popup',
				content: this.#getContainer(),
				targetContainer: document.body,
				bindElement: this.#options.bindElement,
				maxWidth: 643,
				maxHeight: PopupMaxHeight,
				padding: 0,
				contentNoPaddings: true,
				angle: {
					offset: Dom.getPosition(this.#options.bindElement).width / 2 + FixedAngleOffset,
				},
				animation: 'fading',
				bindOptions: this.#getBindOptions(),
			});

			this.#interceptAdjustPosition(popup);

			return popup;
		});
	}

	// the direction is read on every call: an anchor may ask for another one after the popup has been created
	#interceptAdjustPosition(popup: Popup): void
	{
		const adjustPosition = popup.adjustPosition.bind(popup);
		popup.adjustPosition = (targetOptions?: PopupTargetOptions) => {
			if (this.#options.direction !== MiniProfileDirection.Viewport)
			{
				// own bind options, otherwise the popup keeps the side the viewport branch has left in them
				adjustPosition(targetOptions ?? this.#getBindOptions());

				return;
			}

			const bindOptions = this.#getBindOptions();
			bindOptions.position = this.#popupDirection ?? bindOptions.position;

			this.#pointAngleAt(popup, bindOptions.position);

			adjustPosition(bindOptions);

			if (popup.isShown() && this.#popupDirection === null)
			{
				this.#popupDirection = popup.isBottomAngle() ? 'top' : 'bottom';
			}
		};
	}

	/**
	 * main.popup measures the card against the angle the previous show has left on it: opening
	 * downwards with the angle still at the bottom costs angleTopOffset twice - once as the angle
	 * height, once on the flip - so the card takes more room than #getReservedHeight() counted for
	 * it. Turning the angle over first keeps the geometry that reserve is built on.
	 *
	 * An upward card is left to main.popup: it checks the top edge of the document against the angle
	 * the card still carries and turns the angle over only after that check, so turning it over here
	 * makes the check angleTopOffset stricter. A card sent upwards for having more room there would
	 * then be pushed under the anchor - into the room the rule has just found smaller.
	 */
	#pointAngleAt(popup: Popup, position: PopupVerticalPosition): void
	{
		if (position !== 'bottom' || !popup.isTopOrBottomAngle())
		{
			return;
		}

		popup.setAngle({ position: 'top' });
	}

	#getBindOptions(): Object
	{
		const defaultOptions = {
			forceBindPosition: true,
			forceTop: true,
			position: 'top',
		};

		const { bindElement, direction } = this.#options;
		if (direction !== MiniProfileDirection.Viewport || !bindElement)
		{
			return defaultOptions;
		}

		return {
			...defaultOptions,
			position: resolveViewportDirection(
				bindElement.getBoundingClientRect(),
				window.innerHeight,
				window.pageYOffset,
				this.#getReservedHeight(),
			),
		};
	}

	/**
	 * Room the popup really takes on each side. main.popup shifts a popup with a vertical angle by
	 * angleTopOffset, so a side chosen against the container height alone is short by that offset.
	 * Above the anchor it also applies positionTopXOffset, negative by default, which lifts the card
	 * that much higher again - so the sides cost differently and a single reserve is wrong for one
	 * of them.
	 */
	#getReservedHeight(): ReservedHeight
	{
		return this.#cache.remember('reservedHeight', () => {
			const angleTopOffset = Number(Popup.getOption('angleTopOffset')) || 0;
			const positionTopXOffset = Number(Popup.getOption('positionTopXOffset')) || 0;

			return {
				bottom: PopupMaxHeight + angleTopOffset,
				top: PopupMaxHeight + angleTopOffset - positionTopXOffset,
			};
		});
	}

	#getContainer(): HTMLElement
	{
		return this.#cache.remember('container', () => {
			return Tag.render`
				<div class="intranet-user-mini-profile --ui-context-content-light"></div>
			`;
		});
	}

	#createAppIfNeed(): void
	{
		if (this.#app)
		{
			return;
		}

		const { userId, openChatInNewTab = false } = this.#options;
		const popup = this.#getPopup();

		this.#app = BitrixVue.createApp(UserMiniProfileComponent, {
			userId,
			popup,
			openChatInNewTab,
		});

		this.#app.mount(this.#getContainer());
	}

	#bindEvents(): void
	{
		this.#tracking.setupTracking();
		this.#tracking.subscribe('close', () => this.close());
		this.#tracking.subscribe('show', () => this.show());

		EventEmitter.subscribe('SidePanel.Slider:onOpen', this.#closeHandler);
		EventEmitter.subscribe('Intranet.User.MiniProfile:close', this.#closeHandler);
	}
}
