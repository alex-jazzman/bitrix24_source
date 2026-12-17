import { Dom, Loc, Tag, Type } from 'main.core';
import { PopupManager, type Popup } from 'main.popup';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { renderSkeleton } from 'ui.system.skeleton';

import { type PopupShell, type SanitizedOptions } from '../../const/types';

const POPUP_WIDTH = 600;

export class InvitationPopupShell implements PopupShell
{
	#popup: Popup | null = null;
	#content: HTMLElement;

	constructor(options: SanitizedOptions, onClose: () => void)
	{
		this.#content = Tag.render`
			<div class="intranet-invitation-popup-shell__content">
				${this.#renderLoadingContent(options)}
			</div>
		`;

		this.#popup = PopupManager.create(null, undefined, {
			content: this.#content,
			width: POPUP_WIDTH,
			padding: 0,
			contentPadding: 0,
			borderRadius: '20px',
			contentBorderRadius: '20px',
			closeIcon: true,
			closeByEsc: true,
			autoHide: false,
			cacheable: false,
			overlay: true,
			focusTrap: {
				initialFocus: 'container',
				restoreFocus: Type.isDomNode(options.bindElement) ? options.bindElement : true,
				looped: true,
				isolateOutside: true,
				preventScroll: true,
			},
			ariaLabel: message('INTRANET_INVITATION_POPUP_LOADING_TITLE'),
			role: 'dialog',
			className: 'intranet-invitation-popup-shell',
			compatibleMode: false,
			events: {
				onClose,
				onDestroy: onClose,
			},
		});
		this.#renderCloseIcon();
	}

	show(): void
	{
		this.#popup?.show();
		this.#renderCloseIcon();
	}

	close(): void
	{
		this.#popup?.destroy();
		this.#popup = null;
	}

	focus(): void
	{
		this.#popup?.getFocusTrap()?.focusContainer();
	}

	setContent(content: HTMLElement): void
	{
		this.#popup?.setContent(content);
		this.#content = content;
		const popupContainer = this.#popup?.getPopupContainer();
		if (popupContainer)
		{
			Dom.addClass(popupContainer, '--content-ready');
		}
		this.#recenter();
		this.focus();
	}

	showError(): void
	{
		this.setContent(Tag.render`
			<div class="intranet-invitation-popup-shell__state" role="alert" data-testid="intranet-invitation-popup-shell">
				<div class="intranet-invitation-popup-shell__title">
					${message('INTRANET_INVITATION_POPUP_LOADING_TITLE')}
				</div>
				<div class="intranet-invitation-popup-shell__text">
					${message('INTRANET_INVITATION_POPUP_LOAD_ERROR')}
				</div>
			</div>
		`);
	}

	isConnected(): boolean
	{
		return this.#popup?.isShown() === true && this.#popup?.isDestroyed() !== true;
	}

	recenter(): void
	{
		this.#recenter();
	}

	#renderLoadingContent(options: SanitizedOptions): HTMLElement
	{
		const skeleton = Tag.render`
			<div class="intranet-invitation-popup-shell__skeleton --${options.variant}" aria-hidden="true"></div>
		`;
		void renderSkeleton('/bitrix/js/intranet/invitation-popup/src/skeleton.html', skeleton).catch(() => {});

		return Tag.render`
			<div
				class="intranet-invitation-popup-shell__loading --${options.variant}"
				role="status"
				aria-label="${message('INTRANET_INVITATION_POPUP_LOADING_TEXT')}"
				aria-busy="true"
				data-testid="intranet-invitation-popup-shell"
			>
				${skeleton}
			</div>
		`;
	}

	#recenter(): void
	{
		this.#popup?.adjustPosition?.({ forceBindPosition: true });

		const schedule = window.requestAnimationFrame ?? ((callback) => window.setTimeout(callback, 0));
		schedule(() => {
			this.#popup?.adjustPosition?.({ forceBindPosition: true });
		});
	}

	#renderCloseIcon(): void
	{
		const closeButton = this.#popup?.getPopupContainer()?.querySelector('.popup-window-close-icon');
		if (!Type.isElementNode(closeButton))
		{
			return;
		}

		Dom.clean(closeButton);
		new Icon({
			icon: Outline.CROSS_M,
			size: 24,
			color: 'var(--ui-color-base-4)',
		}).renderTo(closeButton);
	}
}

function message(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
