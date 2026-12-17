import { Dom, Loc, Tag } from 'main.core';
import { FocusTrap, LiveAnnouncer } from 'ui.a11y';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import type { SummaryState } from '../../model/summary/types';
import { MetricList } from '../metric-list/metric-list';
import { SavedTexts } from '../saved-texts/saved-texts';
import './popup.css';

type Callbacks = { onClose: () => void, onRetry: () => void };

export class SummaryPopup
{
	#dialog: InstanceType<typeof BX.CDialog>;
	#focusTrap: FocusTrap;
	#destroyed = false;
	#content: HTMLElement;
	#retry: InstanceType<typeof BX.CWindowButton>;
	#closing = false;
	#closeNotified = false;

	constructor(callbacks: Callbacks)
	{
		this.#content = Tag.render`<div class="intranet-annual-summary-popup__content"></div>`;
		const root = Tag.render`<div data-testid="intranet-annual-summary-user-popup"
			class="intranet-annual-summary-popup --ui-context-content-light">${this.#content}</div>`;
		this.#retry = new BX.CWindowButton({
			title: Loc.getMessage('INTRANET_AS_ADMIN_POPUP_RETRY'),
			id: 'intranet-annual-summary-retry',
			action: callbacks.onRetry,
		});
		this.#dialog = new BX.CDialog({
			title: Loc.getMessage('INTRANET_AS_ADMIN_POPUP_LOADING') ?? '',
			content: root,
			width: 900,
			height: 500,
			draggable: true,
			resizable: false,
			buttons: [this.#retry, BX.CDialog.btnClose],
		});
		const container = this.#dialog.Get();
		const title = this.#dialog.PARTS.TITLE_CONTAINER;
		title.id = 'intranet-annual-summary-popup-title';
		Dom.addClass(container, 'intranet-annual-summary-popup-window');
		Dom.attr(container, {
			role: 'dialog',
			'aria-modal': 'true',
			'aria-labelledby': title.id,
		});
		this.#focusTrap = new FocusTrap(container, {
			initialFocus: () => this.#dialog.btnClose.btn,
			restoreFocus: true,
		});
		BX.addCustomEvent(this.#dialog, 'onWindowClose', (_dialog: InstanceType<typeof BX.CDialog>, destroyed: boolean) => {
			this.#destroyed = destroyed === true;
			this.#notifyClose(callbacks.onClose);
		});
		BX.addCustomEvent(this.#dialog, 'onWindowUnRegister', () => {
			this.#focusTrap.deactivate();
			if (this.#destroyed)
			{
				this.#focusTrap.destroy();
			}
		});
	}

	isDestroyed(): boolean
	{
		return this.#destroyed;
	}

	show(): void
	{
		if (!this.#dialog.visible())
		{
			this.#closeNotified = false;
			this.#dialog.Show();
			this.#focusTrap.activate();
		}
	}

	close(): void
	{
		if (!this.#closing && this.#dialog.visible())
		{
			this.#dialog.Close();
		}
	}

	#notifyClose(onClose: () => void): void
	{
		if (this.#closeNotified)
		{
			return;
		}

		this.#closeNotified = true;
		this.#closing = true;
		try
		{
			onClose();
		}
		finally
		{
			this.#closing = false;
		}
	}

	render(state: SummaryState): void
	{
		if (state.status === 'closed')
		{
			this.close();

			return;
		}

		Dom.clean(this.#content);
		Dom.attr(this.#content, 'aria-busy', state.status === 'loading');
		Dom.style(this.#retry.btn, 'display', state.status === 'error' ? '' : 'none');
		if (state.status === 'ready')
		{
			this.#dialog.SetTitle(Loc.getMessage('INTRANET_AS_ADMIN_POPUP_TITLE', {
				'#USER_NAME#': state.summary.user.name,
				'#USER_ID#': String(state.summary.user.id),
			}) ?? '');
			Dom.append(new MetricList().render(state.summary.metrics, state.summary.winnerCodes), this.#content);
			Dom.append(new SavedTexts().render(state.summary), this.#content);
		}
		else
		{
			const key = state.status === 'loading' ? 'LOADING' : 'ERROR';
			this.#dialog.SetTitle(Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '');
			this.#content.textContent = Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '';
			LiveAnnouncer.announce(Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_ARIA_${key}`) ?? '');
		}

		this.show();
	}
}
