import { Dom, Reflection, Type } from 'main.core';
import { Popup } from 'main.popup';
import 'spotlight';
import { PromoManager } from 'im.v2.lib.promo';

import './aha-moment-notify.css';

type AhaMomentNotifyPosition = 'top' | 'bottom';

type AhaMomentNotifyOptions = {
	id?: string;
	notifyText?: string;
	notifyTitle?: string;
	promoId?: string;
	bindElement?: HTMLElement;
	position?: string;
	centerOnBindElement?: boolean;
	className?: string;
	targetContainer?: HTMLElement;
	testId?: string;
	claim?: () => Promise<boolean> | boolean;
	canShow?: () => boolean;
	onClose?: () => void;
	// the name of the close control, already in the language of the user
	closeAriaLabel: string;
};

type AhaMomentNotifyCallbacks = {
	onClose: () => void;
};

// Dom.create types its listeners for any event, and the keydown of the close control reads only the key
type CloseControlKeydown = Event & { key?: string };

type SpotLight = {
	show(): void;
	close(): void;
	getTargetContainer(): HTMLElement;
};

type SpotLightConstructor = new (options: {
	id: string;
	targetElement: HTMLElement;
	targetVertex: string;
	lightMode: boolean;
	zIndex: number;
}) => SpotLight;

// the two fields of main.popup that the centering in onShow reads, which the popup keeps private
type PopupInternals = {
	bindElement: HTMLElement;
	angle: { element: HTMLElement };
};

const SPOTLIGHT_ID_PREFIX = 'bx-call-aha-moment-notify_spotlight';
// fallback for the angle of main.popup; the real one is measured when it is in the DOM
const DefaultAngleWidth = 33;
const ViewportMargin = 16;

export class AhaMomentNotify
{
	popup: Popup | null;
	id: string;
	notifyText: string;
	notifyTitle: string;
	promoId: string;
	popupTemplate: HTMLElement | null;
	bindElement: HTMLElement | undefined;
	notifyColor: string;
	position: AhaMomentNotifyPosition;
	spotlight: SpotLight | null;
	closed: boolean;
	closedByUser: boolean;
	centerOnBindElement: boolean;
	extraClassName: string;
	targetContainer: HTMLElement;
	testId: string;
	claim: (() => Promise<boolean> | boolean) | null;
	canShow: () => boolean;
	callbacks: AhaMomentNotifyCallbacks;
	#closeAriaLabel: string;

	constructor(config: AhaMomentNotifyOptions)
	{
		this.popup = null;
		this.id = config.id || Math.random().toString(16).slice(2);
		this.notifyText = config.notifyText || '';
		this.notifyTitle = config.notifyTitle || '';
		this.promoId = config.promoId || '';
		this.popupTemplate = null;
		this.bindElement = config.bindElement;
		this.notifyColor = '#22272B';
		// 'bottom' below the element; 'top' above it, for bottom panel buttons, with mirrored accent line and angle
		this.position = config.position === 'top' ? 'top' : 'bottom';
		this.spotlight = null;
		this.closed = false;
		this.closedByUser = false;
		// Placing the popup by hand - centred on its element, angle on the element, kept off the
		// edge of the window - is asked for; without it the hint keeps the placement it always had
		this.centerOnBindElement = config.centerOnBindElement === true;
		this.extraClassName = config.className || '';
		this.targetContainer = config.targetContainer || document.body;
		// shared by every aha moment (also used for the callcontrol promo), so each caller may name its own
		this.testId = Type.isStringFilled(config.testId) ? config.testId : 'call-aha-moment';
		this.#closeAriaLabel = config.closeAriaLabel;
		// Server-side alternative to promoId, claimed at the moment of showing:
		// a claim made in advance would burn the onboarding of a user who never saw it.
		this.claim = Type.isFunction(config.claim) ? config.claim : null;
		// the owner's own conditions of showing (a folded window, a button moved elsewhere), asked around the claim
		this.canShow = Type.isFunction(config.canShow) ? config.canShow : () => true;

		this.callbacks = {
			onClose: Type.isFunction(config.onClose) ? config.onClose : () => {},
		};
	}

	// The accent line runs along the edge the angle grows out of, so that the two read as one line.
	#getAccentLineClass(): string
	{
		return this.position === 'top'
			? 'bx-call-aha-moment-line-bottom'
			: 'bx-call-aha-moment-line-top';
	}

	getPopupTemplate(): void
	{
		if (this.popupTemplate)
		{
			return;
		}

		this.popupTemplate = Dom.create('div', {
			props: { className: 'bx-call-aha-moment-notify__content' },
			attrs: { 'data-testid': this.testId },
			children: [
				Dom.create('div', {
					props: { className: this.#getAccentLineClass() },
				}),
				Dom.create('div', {
					props: { className: 'bx-call-aha-moment-notify__title' },
					attrs: { 'data-testid': `${this.testId}-title` },
					text: this.notifyTitle,
				}),
				Dom.create('div', {
					props: { className: 'bx-call-aha-moment-notify__message' },
					attrs: { 'data-testid': `${this.testId}-text` },
					text: this.notifyText,
				}),
				Dom.create('span', {
					props: { className: 'popup-window-close-icon' },
					attrs: {
						role: 'button',
						tabindex: '0',
						// without a label the control stays unnamed, Dom.create would write "undefined" instead
						...(Type.isStringFilled(this.#closeAriaLabel) ? { 'aria-label': this.#closeAriaLabel } : {}),
						'data-testid': `${this.testId}-close`,
					},
					events: {
						click: () => this.#closeByUser(),
						keydown: (event: CloseControlKeydown) => {
							if (event.key === 'Enter' || event.key === ' ')
							{
								event.preventDefault();
								this.#closeByUser();
							}
						},
					},
					children: [
						Dom.create('span', {
							props: { className: 'ui-icon-set --cross-l --hoverable-default' },
							attrs: { style: '--ui-icon-set__icon-size: 24px;' },
						}),
					],
				}),
			],
		});
	}

	#closeByUser(): void
	{
		this.closedByUser = true;
		this.close();
	}

	// One path for every close: Esc reaches here through main.popup, without close() of this class,
	// so only a close() that the owner called without the user is not a dismissal.
	#handlePopupClose(): void
	{
		const isDismissedByUser = this.closedByUser || !this.closed;
		const hadFocus = this.popupTemplate?.contains(document.activeElement) === true;
		this.closed = true;

		if (isDismissedByUser && this.promoId)
		{
			void PromoManager.getInstance().markAsWatched(this.promoId);
		}

		this.callbacks.onClose();
		this.spotlight?.close();

		// the focused close control goes away with the popup, which would leave the focus on body
		if (hadFocus && this.bindElement?.isConnected)
		{
			this.bindElement.focus({ preventScroll: true });
		}
	}

	#getPopupInternals(): PopupInternals
	{
		return this.popup as unknown as PopupInternals;
	}

	getSpotlight(): SpotLight | null
	{
		if (!this.bindElement)
		{
			return null;
		}

		if (this.spotlight)
		{
			this.spotlight.close();
			this.spotlight = null;
		}

		const id = `${SPOTLIGHT_ID_PREFIX}_${this.id}`;
		const SpotLightClass = Reflection.getClass('BX.SpotLight') as SpotLightConstructor;

		this.spotlight = new SpotLightClass({
			id,
			targetElement: this.bindElement,
			targetVertex: 'middle-center',
			lightMode: true,
			zIndex: 1500,
		});

		return this.spotlight;
	}

	create(): void
	{
		this.getPopupTemplate();

		if (!this.bindElement || !this.popupTemplate || this.popup)
		{
			return;
		}

		this.popup = new Popup({
			className: [
				'bx-call-aha-moment-notify',
				this.position === 'top' ? 'bx-call-aha-moment-notify--above' : '',
				this.extraClassName,
			].filter(Boolean).join(' '),
			bindElement: this.bindElement,
			targetContainer: this.targetContainer,
			content: this.popupTemplate,
			bindOptions: {
				position: this.position,
				forceBindPosition: true,
			},
			offsetTop: 23,
			background: this.notifyColor,
			contentBackground: this.notifyColor,
			darkMode: true,
			borderRadius: '20px',
			animation: 'fading',
			autoHide: false,
			closeByEsc: true,
			...(this.centerOnBindElement ? { angle: true } : {}),
			events: {
				onPopupClose: () => {
					this.#handlePopupClose();
					this.popup?.destroy();
				},
				onPopupDestroy: () => {
					this.popup = null;
				},
				onShow: () => {
					if (this.centerOnBindElement)
					{
						return;
					}

					const popupWidth = this.popup!.getPopupContainer().offsetWidth;
					const elementWidth = this.#getPopupInternals().bindElement.offsetWidth;
					// main.popup shifts a popup with a top or bottom angle left by this option,
					// so centering over the element has to add it back
					const angleLeftOffset = (Popup.getOption('angleLeftOffset') as number) || 0;

					this.popup!.setOffset({
						offsetLeft: ((elementWidth - popupWidth) / 2) + angleLeftOffset,
					});

					// the angle points back at the element, so it lives on the opposite edge of the popup
					const anglePosition = this.position === 'top' ? 'bottom' : 'top';
					this.popup!.setAngle({ offset: 0, position: anglePosition });
					// the angle is placed by its left edge, and its width is known only once main.popup
					// builds it; the offset it is built with is the one adjustPosition() restores later
					const angleWidth = this.#getPopupInternals().angle.element.offsetWidth;
					this.popup!.setAngle(false);
					this.popup!.setAngle({
						offset: (popupWidth - angleWidth) / 2,
						position: anglePosition,
					});
					this.popup!.adjustPosition();
				},
				// the popup gets its place during show(), so the correction below - which needs the
				// rectangle it actually took - belongs after that and not in onShow
				onAfterShow: () => {
					if (this.centerOnBindElement)
					{
						this.alignToBindElement();
					}
				},
				onClose: () => {
					this.spotlight?.close();
				},
			},
		});
	}

	/**
	 * Puts the popup over the middle of the element it explains and lands the angle on that same
	 * middle. Both are measured from the real rectangles, so an element near the edge of the window
	 * keeps its angle while the popup itself is held inside the viewport.
	 */
	alignToBindElement(): void
	{
		if (!this.popup || !this.bindElement)
		{
			return;
		}

		const container = this.popup.getPopupContainer();
		const bindRect = this.bindElement.getBoundingClientRect();
		const bindCenter = bindRect.left + (bindRect.width / 2);

		// centred on the element, but never pressed against the edge of the window: the popup is
		// wider than a button and next to the leftmost one it would otherwise touch the border
		const popupRect = container.getBoundingClientRect();
		const viewportWidth = document.documentElement.clientWidth;
		const rightmostLeft = Math.max(ViewportMargin, viewportWidth - popupRect.width - ViewportMargin);
		const desiredLeft = Math.min(
			Math.max(ViewportMargin, bindCenter - (popupRect.width / 2)),
			rightmostLeft,
		);
		this.popup.setOffset({ offsetLeft: desiredLeft - popupRect.left });
		this.popup.adjustPosition();

		const adjusted = container.getBoundingClientRect();
		const angle = container.querySelector<HTMLElement>('.popup-window-angly');
		const angleWidth = angle ? angle.offsetWidth : DefaultAngleWidth;
		this.popup.setAngle({ offset: bindCenter - adjusted.left - (angleWidth / 2) });
	}

	show(): void
	{
		if (this.claim)
		{
			// claim only a showing that can happen: a claim spent on nothing burns the onboarding
			if (!this.#canShowClaimed())
			{
				this.callbacks.onClose();

				return;
			}

			// spent once: a notification shown again later is the same claimed showing
			const claim = this.claim;
			this.claim = null;

			Promise.resolve(claim())
				.then((allowed) => {
					// the window may have been closed, folded or rebuilt while the claim was on its way
					if (allowed === true && this.#canShowClaimed())
					{
						this.#showNow();

						return;
					}

					// nothing was built, so the close is reported here or a waiting promo queue stalls
					this.callbacks.onClose();
				})
				.catch(() => this.callbacks.onClose());

			return;
		}

		this.#showNow();
	}

	#canShowClaimed(): boolean
	{
		return !this.closed
			&& this.bindElement?.isConnected === true
			&& this.canShow() === true;
	}

	#showNow(): void
	{
		this.create();

		if (!this.bindElement || !this.popupTemplate)
		{
			return;
		}

		if (!this.spotlight)
		{
			this.getSpotlight();
		}

		this.spotlight!.show();
		this.spotlight!.getTargetContainer().hidden = false;

		if (this.popup)
		{
			this.popup.show();
		}
	}

	close(): void
	{
		this.closed = true;

		if (this.popup)
		{
			this.popup.close();
		}

		if (this.spotlight)
		{
			this.spotlight.close();
		}
	}
}
