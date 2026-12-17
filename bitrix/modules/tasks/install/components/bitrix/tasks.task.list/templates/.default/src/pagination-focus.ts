import { Type } from 'main.core';
import { FocusNavigator, RESTORE_FOCUS_EVENT } from 'ui.a11y';

export class PaginationFocus
{
	#grid;
	#container;
	#intent = null;
	#generation = 0;
	#timer = null;
	#observer = null;
	#automaticFocus = null;

	constructor(grid)
	{
		this.#grid = grid;
		this.#container = grid.getContainer();
	}

	init()
	{
		this.destroy();
		this.#container.addEventListener('click', this.#handleClick, true);
		BX.addCustomEvent(window, 'Grid::beforeRequest', this.#handleBeforeRequest);
		BX.addCustomEvent(window, 'Grid::updated', this.#handleUpdated);
		this.#observer = new MutationObserver(() => {
			if (!this.#ownsGrid())
			{
				this.destroy();
			}
		});
		this.#observer.observe(document.body, { childList: true, subtree: true });
		this.#namePager();
	}

	destroy()
	{
		this.#clear();
		this.#container.removeEventListener('click', this.#handleClick, true);
		BX.removeCustomEvent(window, 'Grid::beforeRequest', this.#handleBeforeRequest);
		BX.removeCustomEvent(window, 'Grid::updated', this.#handleUpdated);
		this.#observer?.disconnect();
		this.#observer = null;
	}

	#ownsGrid()
	{
		return this.#container.isConnected
			&& BX.Main.gridManager.getInstanceById(this.#grid.getId()) === this.#grid
			&& this.#grid.getContainer() === this.#container;
	}

	#pager()
	{
		return this.#container.querySelector('.main-grid-bottom-panels .modern-page-navigation');
	}

	#namePager()
	{
		const pager = this.#pager();
		const title = pager?.querySelector('.modern-page-title');
		if (pager && title?.textContent.trim() && !pager.hasAttribute('aria-labelledby'))
		{
			title.id ||= `${this.#grid.getId()}-pagination-title`;
			pager.setAttribute('aria-labelledby', title.id);
		}
	}

	#handleClick = (event) => {
		this.#clear();
		if (!event.isTrusted || event.detail !== 0 || !Type.isElementNode(event.target) || !this.#ownsGrid())
		{
			return;
		}
		const link = event.target.closest('a[href]');
		if (!link || !this.#pager()?.contains(link))
		{
			return;
		}
		const url = new URL(link.href, document.baseURI);
		const expectedPage = url.searchParams.get('page');
		if (!expectedPage || !/^(-1|[1-9]\d*)$/.test(expectedPage))
		{
			return;
		}
		this.#intent = {
			generation: ++this.#generation, expectedPage, url, dataOwner: null,
			ajaxUid: this.#grid.getAjaxId(), xhr: null, config: null, updated: false, expiresAt: Date.now() + 30_000,
		};
		BX.addCustomEvent('onAjaxSuccess', this.#handleSuccess);
		BX.addCustomEvent('onAjaxSuccessFinish', this.#handleFinish);
		BX.addCustomEvent('onAjaxFailure', this.#handleFailure);
		for (const name of ['pointerdown', 'keydown', 'click'])
		{
			document.addEventListener(name, this.#handleAction, true);
		}
		document.addEventListener('focusin', this.#handleFocus, true);
		document.addEventListener(RESTORE_FOCUS_EVENT, this.#handleRestoreFocus, true);
		const intent = this.#intent;
		this.#timer = setTimeout(() => {
			if (this.#intent === intent && !intent.dataOwner)
			{
				this.#clear();
			}
		}, 0);
	};

	#handleAction = (event) => {
		if (event.isTrusted)
		{
			this.#clear();
		}
	};

	#handleRestoreFocus = (event) => {
		this.#automaticFocus = event.target;
		queueMicrotask(() => { this.#automaticFocus = null; });
	};

	#handleFocus = (event) => {
		const target = event.target;
		if (event.isTrusted && target !== this.#automaticFocus && target !== document.body && target.tagName !== 'MAIN'
			&& target !== this.#container && !target.matches('[aria-current="page"]'))
		{
			this.#clear();
		}
	};

	#handleBeforeRequest = (data, args) => {
		const intent = this.#intent;
		if (!intent || data.getParent() !== this.#grid || args.gridId !== this.#grid.getId())
		{
			return;
		}
		if (intent.dataOwner || !args.url)
		{
			this.#clear();
			return;
		}
		const url = new URL(args.url, document.baseURI);
		if (url.href !== intent.url.href)
		{
			this.#clear();
			return;
		}
		intent.dataOwner = data;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#clear(), Math.max(0, intent.expiresAt - Date.now()));
	};

	#matches(config)
	{
		const intent = this.#intent;
		if (!intent?.dataOwner || !config?.url)
		{
			return false;
		}
		const url = new URL(config.url, document.baseURI);
		return url.origin === intent.url.origin && url.pathname === intent.url.pathname
			&& url.searchParams.get('grid_id') === this.#grid.getId()
			&& url.searchParams.get('grid_action') === 'pagination'
			&& url.searchParams.get('page') === intent.expectedPage
			&& url.searchParams.get('bxajaxid') === intent.ajaxUid;
	}

	#handleUpdated = (grid) => {
		if (grid !== this.#grid)
		{
			return;
		}
		this.#namePager();
		if (this.#intent?.dataOwner && this.#intent.dataOwner === grid.getData())
		{
			this.#intent.updated = true;
			this.#intent.xhr = this.#intent.dataOwner.xhr;
		}
	};

	#handleSuccess = (_response, config) => {
		if (this.#matches(config))
		{
			if (!config.xhr || this.#intent?.xhr !== config.xhr)
			{
				this.#clear();
			}
			else
			{
				this.#intent.config = config;
			}
		}
	};

	#handleFailure = (_reason, _status, config) => {
		if (this.#matches(config))
		{
			this.#clear();
		}
	};

	#handleFinish = (config) => {
		if (!this.#matches(config))
		{
			return;
		}
		const intent = this.#intent;
		const pager = this.#pager();
		const current = pager?.querySelector('[aria-current="page"]');
		const renderedPage = pager?.querySelector('.modern-page-current')?.textContent.trim();
		const valid = intent && intent.updated && intent.config === config && intent.xhr
			&& intent.dataOwner?.xhr === intent.xhr && intent.generation === this.#generation
			&& Date.now() < intent.expiresAt && this.#ownsGrid()
			&& (renderedPage === intent.expectedPage
				|| (intent.expectedPage === '-1' && Number(renderedPage) > 0
					&& !pager.querySelector('.modern-page-next')));
		this.#clear();
		if (!valid || !pager)
		{
			return;
		}
		if (current)
		{
			current.setAttribute('tabindex', '-1');
			FocusNavigator.focusTarget(current, { preventScroll: true, focusVisible: true });
		}
		else if (pager.getAttribute('aria-label')?.trim()
			|| document.getElementById(pager.getAttribute('aria-labelledby'))?.textContent.trim())
		{
			FocusNavigator.focusContainer(pager, { preventScroll: true, focusVisible: true });
		}
	};

	#clear()
	{
		this.#intent = null;
		if (this.#timer)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		BX.removeCustomEvent('onAjaxSuccess', this.#handleSuccess);
		BX.removeCustomEvent('onAjaxSuccessFinish', this.#handleFinish);
		BX.removeCustomEvent('onAjaxFailure', this.#handleFailure);
		for (const name of ['pointerdown', 'keydown', 'click'])
		{
			document.removeEventListener(name, this.#handleAction, true);
		}
		document.removeEventListener('focusin', this.#handleFocus, true);
		document.removeEventListener(RESTORE_FOCUS_EVENT, this.#handleRestoreFocus, true);
		this.#automaticFocus = null;
	}
}
