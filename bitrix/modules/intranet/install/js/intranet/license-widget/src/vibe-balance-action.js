import { ajax, Loc, Page, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

export class VibeBalanceAction
{
	#operationInProgress = false;
	#onWaiting;
	#onSettled;
	#onActionChange;
	#onError;
	#purchaseUrl: ?string;
	#refreshInProgress = false;
	#onRefresh;
	#onRefreshWaiting;
	#onRefreshSettled;

	constructor({
		purchaseUrl = null, onWaiting, onSettled, onActionChange, onError,
		onRefresh = () => {}, onRefreshWaiting = () => {}, onRefreshSettled = () => {},
	} = {})
	{
		this.#purchaseUrl = purchaseUrl;
		this.#onRefresh = onRefresh;

		this.#onRefreshWaiting = onRefreshWaiting;

		this.#onRefreshSettled = onRefreshSettled;

		this.#onWaiting = Type.isFunction(onWaiting) ? onWaiting : () => {};

		this.#onSettled = Type.isFunction(onSettled) ? onSettled : () => {};

		this.#onActionChange = Type.isFunction(onActionChange) ? onActionChange : () => {};

		this.#onError = Type.isFunction(onError) ? onError : () => {};
	}

	async run(action)
	{
		if (action === 'purchase')
		{
			this.#purchase();

			return;
		}

		if (this.#operationInProgress || action !== 'request')
		{
			return;
		}

		this.#operationInProgress = true;
		this.#onWaiting();

		try
		{
			await this.#request();
		}
		catch
		{
			const message = Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_ACTION_ERROR');
			this.#onError(message);
			LiveAnnouncer.announce(message, 'assertive');
		}
		finally
		{
			this.#operationInProgress = false;
			this.#onSettled();
		}
	}

	async refresh()
	{
		if (this.#refreshInProgress)
		{
			return;
		}

		this.#refreshInProgress = true;
		this.#onRefreshWaiting();
		try
		{
			const { data } = await ajax.runAction('vibecodeconnector.VibeBalance.refresh');
			this.#onRefresh(data);
		}
		catch
		{
			const message = Loc.getMessage('INTRANET_VIBE_BALANCE_REFRESH_ERROR');
			this.#onError(message);
			LiveAnnouncer.announce(message, 'assertive');
		}
		finally
		{
			this.#refreshInProgress = false;
			this.#onRefreshSettled();
		}
	}

	#purchase()
	{
		const url = this.#purchaseUrl;
		Page.redirect(url, { allowedOrigins: [new URL(url).origin], newTab: true });
	}

	async #request()
	{
		await ajax.runAction('vibecodeconnector.VibeBalance.requestTopUp', { data: {} });
		this.#onActionChange('requested');
		LiveAnnouncer.announce(
			Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_REQUEST_SENT'),
			'polite',
		);
	}
}
