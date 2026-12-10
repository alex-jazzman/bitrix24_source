import { ajax, Dom, Event, Loc, Reflection, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Center } from 'ui.notification';
import { LiveAnnouncer } from 'ui.a11y';

import { ErrorNotification } from './error-notification';

type Options = {
	gridId: string;
	navigationKey: string;
};

type GridData = {
	response: HTMLElement;
	getContainer(): HTMLElement;
	getHeadRows(): HTMLTableRowElement[];
	getBodyRows(): HTMLTableRowElement[];
	getFootRows(): HTMLTableRowElement[];
	getPagination(): HTMLElement | null;
	getMoreButton(): HTMLElement | null;
	getCounterTotal(): HTMLElement | null;
	getActionPanel(): HTMLElement | null;
};

type Grid = {
	baseUrl: string;
	settings: { get(name: string): string };
	colsSortable: { reinit(): void };
	rowsSortable: { reinit(): void };
	getId(): string;
	getAjaxId(): string;
	getContainerId(): string;
	getContainer(): HTMLElement;
	getTable(): HTMLElement | null;
	getCurrentPage(): number;
	getParam(name: string): boolean;
	getRows(): { reset(): void };
	getPinHeader(): { _onGridUpdate(): void };
	getUpdater(): {
		updateContainer(node: HTMLElement): void;
		updateHeadRows(rows: HTMLTableRowElement[]): void;
		updateBodyRows(rows: HTMLTableRowElement[]): void;
		updateFootRows(rows: HTMLTableRowElement[]): void;
		updatePagination(node: HTMLElement | null): void;
		updateMoreButton(node: HTMLElement | null): void;
		updateCounterTotal(node: HTMLElement | null): void;
		updateGroupActions(node: HTMLElement | null): void;
	};
	adjustEmptyTable(rows: HTMLTableRowElement[]): void;
	bindOnRowEvents(): void;
	bindOnMoreButtonEvents(): void;
	bindOnClickPaginationLinks(): void;
	bindOnClickHeader(): void;
	bindOnCheckAll(): void;
	updateCounterDisplayed(): void;
	updateCounterSelected(): void;
	disableActionsPanel(): void;
	disableForAllCounter(): void;
	tableUnfade(): void;
};

type Attempt = {
	generation: number;
	xhr: XMLHttpRequest | null;
};

type GridRequest = { gridId: string; cancelRequest?: boolean };
type AjaxCompletion = {
	url: string;
	processData: boolean;
	headers: Array<{ name: string; value: string }>;
};

type ParsedHtml = {
	HTML: string;
	SCRIPT: Array<{ isInternal: boolean; JS: string }>;
	STYLE: string[];
};

type ParentAjax = {
	UpdatePageData: (data: unknown) => void;
};

type SliderEvent = {
	getSlider(): {
		getFrameWindow(): Window | null;
		getContentContainer(): HTMLElement;
	};
};

// An attempt that never reports back (a hung resource load) or a manual request that never
// completes would otherwise keep automatic updating switched off until the page is reloaded.
const REQUEST_DEADLINE = 60000;
const ERROR_NOTIFICATION = 'sign-safe-auto-update-error';

// The component response ends with parent.BX.ajax.UpdatePageData(...), which retitles the opener
// page and the browser tab with the title of this grid. BX.Grid.Data suppresses that call around
// its own update of the same response, so the background transport has to suppress it as well.
function getParentAjax(): ParentAjax | null
{
	try
	{
		const parentWindow = window.parent as Window & { BX?: { ajax?: ParentAjax } };
		const parentAjax = parentWindow.BX?.ajax ?? null;

		return Type.isFunction(parentAjax?.UpdatePageData) ? parentAjax : null;
	}
	catch
	{
		return null;
	}
}

function getGrid(gridId: string): Grid | null
{
	const manager = Reflection.getClass('BX.Main.gridManager') as unknown as {
		getInstanceById(id: string): Grid | null;
	};

	return manager?.getInstanceById(gridId) ?? null;
}

export class SafeAutoUpdater
{
	static #instances: Map<string, SafeAutoUpdater> = new Map();

	#grid: Grid;
	#container: HTMLElement;
	#navigationKey: string;
	#generation: number = 0;
	#dirty: boolean = false;
	#disposed: boolean = false;
	#paused: boolean = false;
	#attempt: Attempt | null = null;
	#deadline: ReturnType<typeof setTimeout> | null = null;
	#scheduled: ReturnType<typeof setTimeout> | null = null;
	#manualRequests: Map<GridRequest, ReturnType<typeof setTimeout>> = new Map();
	#completedRequests: WeakSet<AjaxCompletion> = new WeakSet();
	#notification: ErrorNotification | null = null;

	constructor({ gridId, navigationKey }: Options)
	{
		const grid = getGrid(gridId);
		if (!grid)
		{
			throw new Error(`Grid ${gridId} is not initialized`);
		}

		SafeAutoUpdater.#instances.get(gridId)?.dispose();
		this.#grid = grid;
		this.#container = grid.getContainer();
		this.#navigationKey = navigationKey;
		SafeAutoUpdater.#instances.set(gridId, this);
		this.#subscribeGridEvents();
		EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
		EventEmitter.subscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
		EventEmitter.subscribe('SidePanel.Slider:onDestroy', this.#handleSliderDestroy);
		Event.bind(window, 'pagehide', this.#handlePageHide);
		Event.bind(window, 'pageshow', this.#handlePageShow);
	}

	refresh(): void
	{
		if (this.#disposed || this.#paused)
		{
			return;
		}

		this.#dirty = true;
		this.#schedule();
	}

	dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#stop();
		this.#clearManualRequests();
		this.#unsubscribeGridEvents();
		EventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
		EventEmitter.unsubscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
		EventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.#handleSliderDestroy);
		Event.unbind(window, 'pagehide', this.#handlePageHide);
		Event.unbind(window, 'pageshow', this.#handlePageShow);
		SafeAutoUpdater.#instances.delete(this.#grid.getId());
	}

	#subscribeGridEvents(): void
	{
		EventEmitter.subscribe('Grid::beforeRequest', this.#handleBeforeRequest);
		EventEmitter.subscribe('onAjaxSuccess', this.#handleAjaxApplied);
		EventEmitter.subscribe('onAjaxSuccessFinish', this.#handleAjaxSuccess);
		EventEmitter.subscribe('onAjaxFailure', this.#handleAjaxFailure);
	}

	#unsubscribeGridEvents(): void
	{
		EventEmitter.unsubscribe('Grid::beforeRequest', this.#handleBeforeRequest);
		EventEmitter.unsubscribe('onAjaxSuccess', this.#handleAjaxApplied);
		EventEmitter.unsubscribe('onAjaxSuccessFinish', this.#handleAjaxSuccess);
		EventEmitter.unsubscribe('onAjaxFailure', this.#handleAjaxFailure);
	}

	#schedule(): void
	{
		if (this.#disposed || this.#paused || this.#scheduled !== null
			|| this.#attempt || this.#manualRequests.size > 0 || !this.#dirty)
		{
			return;
		}

		this.#scheduled = setTimeout(() => {
			this.#scheduled = null;
			if (this.#isAlive() && !this.#paused && this.#manualRequests.size === 0 && this.#dirty)
			{
				this.#start();
			}
		}, 0);
	}

	#start(): void
	{
		this.#dirty = false;
		const attempt: Attempt = { generation: this.#generation, xhr: null };
		this.#attempt = attempt;
		this.#deadline = setTimeout(() => this.#fail(attempt), REQUEST_DEADLINE);
		try
		{
			attempt.xhr = ajax({
				url: this.#getUrl(),
				method: 'GET',
				dataType: 'html',
				processData: false,
				timeout: 30,
				headers: [
					{ name: 'X-Ajax-Grid-UID', value: this.#grid.getAjaxId() },
					{ name: 'X-Ajax-Grid-Req', value: JSON.stringify({ action: 'showpage' }) },
				],
				onsuccess: (html: string) => this.#accept(attempt, html),
				onfailure: () => this.#fail(attempt),
			});
			if (!attempt.xhr)
			{
				this.#fail(attempt);
			}
		}
		catch
		{
			this.#fail(attempt);
		}
	}

	#getUrl(): string
	{
		const url = new URL(this.#grid.baseUrl, window.location.href);
		const parameterNames = [...url.searchParams.keys()];
		for (const name of parameterNames)
		{
			if (['apply_filter', 'clear_nav', 'mode', 'ncc'].includes(name)
				|| name.startsWith('selectedIds') || name.startsWith('selectedFolderIds'))
			{
				url.searchParams.delete(name);
			}
		}

		url.searchParams.set(this.#navigationKey, `page-${Math.max(1, this.#grid.getCurrentPage())}`);
		url.searchParams.set('sessid', Loc.getMessage('bitrix_sessid') ?? '');
		url.searchParams.set('internal', 'true');
		url.searchParams.set('grid_id', this.#grid.getId());
		url.searchParams.set('grid_action', 'showpage');
		url.searchParams.set('bxajaxid', this.#grid.getAjaxId());

		return url.toString();
	}

	#accept(attempt: Attempt, html: string): void
	{
		if (!this.#isCurrent(attempt))
		{
			this.#finish(attempt);

			return;
		}

		try
		{
			// The grid needs separate script processing to discard stale HTML before executing it.
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
			const parsed: ParsedHtml = BX.processHTML(html);
			const response = Dom.create('div', { html: parsed.HTML });
			const container = response.querySelector<HTMLElement>(`#${CSS.escape(this.#grid.getContainerId())}`);
			const tableClass = this.#grid.settings.get('classTable');
			if (!container?.querySelector(`table.${CSS.escape(tableClass)}`))
			{
				this.#fail(attempt);

				return;
			}

			const GridDataReader = Reflection.getClass('BX.Grid.Data') as unknown as new (grid: Grid) => GridData;
			const data = new GridDataReader(this.#grid);
			data.response = container;
			const resources = [
				...parsed.STYLE,
				...parsed.SCRIPT.filter((script) => !script.isInternal).map((script) => script.JS),
			];
			const apply = (): void => {
				if (!this.#isCurrent(attempt))
				{
					this.#finish(attempt);

					return;
				}

				try
				{
					EventEmitter.emit('BX.Main.Grid:onBeforeReload', [this.#grid]);
					if (!this.#isCurrent(attempt))
					{
						this.#finish(attempt);

						return;
					}

					this.#apply(data);
					const scripts = parsed.SCRIPT.filter((script) => script.isInternal);
					this.#runResponseScripts(scripts);
					this.#grid.adjustEmptyTable(data.getBodyRows());
					EventEmitter.emit('Grid::updated', [this.#grid]);
					if (this.#grid.getParam('ALLOW_PIN_HEADER'))
					{
						// eslint-disable-next-line no-underscore-dangle
						this.#grid.getPinHeader()._onGridUpdate();
					}

					this.#finish(attempt);
				}
				catch
				{
					this.#fail(attempt);
				}
			};

			if (resources.length > 0)
			{
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
				BX.load(resources, apply, document, () => this.#fail(attempt));
			}
			else
			{
				apply();
			}
		}
		catch
		{
			this.#fail(attempt);
		}
	}

	#runResponseScripts(scripts: ParsedHtml['SCRIPT']): void
	{
		const parentAjax = getParentAjax();
		if (!parentAjax)
		{
			ajax.processScripts(scripts);

			return;
		}

		const updatePageData = parentAjax.UpdatePageData;
		parentAjax.UpdatePageData = (): void => {};

		try
		{
			ajax.processScripts(scripts);
		}
		finally
		{
			parentAjax.UpdatePageData = updatePageData;
		}
	}

	#apply(data: GridData): void
	{
		const grid = this.#grid;
		const updater = grid.getUpdater();
		grid.getRows().reset();
		updater.updateContainer(data.getContainer());
		updater.updateHeadRows(data.getHeadRows());
		updater.updateBodyRows(data.getBodyRows());
		updater.updateFootRows(data.getFootRows());
		updater.updatePagination(data.getPagination());
		updater.updateMoreButton(data.getMoreButton());
		updater.updateCounterTotal(data.getCounterTotal());
		grid.bindOnRowEvents();
		grid.bindOnMoreButtonEvents();
		grid.bindOnClickPaginationLinks();
		grid.bindOnClickHeader();
		grid.bindOnCheckAll();
		grid.updateCounterDisplayed();
		grid.updateCounterSelected();
		grid.disableActionsPanel();
		grid.disableForAllCounter();
		if (grid.getParam('SHOW_ACTION_PANEL'))
		{
			updater.updateGroupActions(data.getActionPanel());
		}

		if (grid.getParam('ALLOW_COLUMNS_SORT'))
		{
			grid.colsSortable.reinit();
		}

		if (grid.getParam('ALLOW_ROWS_SORT'))
		{
			grid.rowsSortable.reinit();
		}

		// A manual page request fades the table and shows the loader, but the grid drops them only on
		// its own success: after a failed request the rows stay covered and unclickable. The applied
		// response replaces exactly those rows, so it releases the table just as reloadTable does.
		if (Dom.hasClass(grid.getTable(), grid.settings.get('classTableFade')))
		{
			grid.tableUnfade();
		}
	}

	#isAlive(): boolean
	{
		return !this.#disposed && this.#container.isConnected
			&& getGrid(this.#grid.getId()) === this.#grid
			&& this.#grid.getContainer() === this.#container;
	}

	#isCurrent(attempt: Attempt): boolean
	{
		return this.#isAlive() && !this.#paused && this.#attempt === attempt
			&& this.#generation === attempt.generation && this.#manualRequests.size === 0;
	}

	#fail(attempt: Attempt): void
	{
		if (this.#isCurrent(attempt))
		{
			const message = Loc.getMessage('SIGN_V2_GRID_SAFE_AUTO_UPDATE_ERROR') ?? '';
			this.#notify(Text.encode(message));
			LiveAnnouncer.announce(message);
		}

		this.#finish(attempt);
	}

	#notify(content: string): void
	{
		const options = { content, category: ERROR_NOTIFICATION, testId: ERROR_NOTIFICATION };
		// A stream of denials must refresh the single balloon instead of stacking identical ones.
		if (this.#notification)
		{
			this.#notification.repeat(options);

			return;
		}

		const balloon = Center.notify(options);
		if (balloon)
		{
			this.#notification = new ErrorNotification(balloon, this.#container, (notification) => {
				if (this.#notification === notification)
				{
					this.#notification = null;
				}
			});
		}
	}

	#finish(attempt: Attempt): void
	{
		if (this.#attempt === attempt)
		{
			this.#clearDeadline();
			this.#attempt = null;
			this.#schedule();
		}
	}

	#clearDeadline(): void
	{
		if (this.#deadline !== null)
		{
			clearTimeout(this.#deadline);
			this.#deadline = null;
		}
	}

	#cancel(): void
	{
		this.#generation++;
		const attempt = this.#attempt;
		this.#attempt = null;
		this.#clearDeadline();
		attempt?.xhr?.abort();
	}

	#stop(): void
	{
		this.#notification?.dispose();
		this.#dirty = false;
		if (this.#scheduled !== null)
		{
			clearTimeout(this.#scheduled);
			this.#scheduled = null;
		}

		this.#cancel();
	}

	#handleBeforeRequest = (event: BaseEvent): void => {
		const [, request]: [unknown, GridRequest] = event.getData();
		if (request.gridId !== this.#grid.getId() || request.cancelRequest)
		{
			return;
		}

		this.#manualRequests.set(request, setTimeout(() => this.#forgetManualRequest(request), REQUEST_DEADLINE));
		this.#cancel();
		queueMicrotask(() => {
			if (request.cancelRequest)
			{
				this.#forgetManualRequest(request);
			}
		});
	};

	// The grid applies a manual response inside this event, but reports completion only through
	// onAjaxSuccessFinish, which the core defers by 10ms. An attempt started before that response
	// still passes the freshness check in between, so its answer for the page left behind would
	// overwrite the page just opened; the attempt is dropped here, while the response is applied.
	#handleAjaxApplied = (event: BaseEvent): void => {
		const [, config]: [unknown, AjaxCompletion] = event.getData();
		if (this.#isOwnGridRequest(config))
		{
			this.#discardAttempt();
		}
	};

	#handleAjaxSuccess = (event: BaseEvent): void => {
		const [config]: [AjaxCompletion] = event.getData();
		this.#completeManualRequest(config);
	};

	#handleAjaxFailure = (event: BaseEvent): void => {
		const config: AjaxCompletion = event.getData()[2];
		this.#completeManualRequest(config);
	};

	#isOwnGridRequest(config: AjaxCompletion): boolean
	{
		if (!config || config.processData === false)
		{
			return false;
		}

		const url = new URL(config.url, window.location.href);

		return url.searchParams.get('grid_id') === this.#grid.getId()
			&& (config.headers?.some((header) => header.name === 'X-Ajax-Grid-UID'
				&& header.value === this.#grid.getAjaxId()) ?? false);
	}

	#completeManualRequest(config: AjaxCompletion): void
	{
		if (!this.#isOwnGridRequest(config) || this.#completedRequests.has(config))
		{
			return;
		}

		this.#completedRequests.add(config);
		this.#discardAttempt();
		const request = this.#manualRequests.keys().next().value;
		if (request)
		{
			this.#forgetManualRequest(request);
		}
		else
		{
			this.#schedule();
		}
	}

	// A manual request released by its deadline keeps running, and its response decides the visible
	// page. An attempt started meanwhile answers the page left behind, so it is dropped here instead
	// of overwriting the manual result; the update it carried is requested again for the new page.
	#discardAttempt(): void
	{
		if (this.#attempt === null)
		{
			return;
		}

		this.#dirty = true;
		this.#cancel();
	}

	#forgetManualRequest(request: GridRequest): void
	{
		const deadline = this.#manualRequests.get(request);
		if (deadline === undefined)
		{
			return;
		}

		clearTimeout(deadline);
		this.#manualRequests.delete(request);
		this.#schedule();
	}

	#clearManualRequests(): void
	{
		for (const deadline of this.#manualRequests.values())
		{
			clearTimeout(deadline);
		}

		this.#manualRequests.clear();
	}

	#isOwnSlider(event: BaseEvent): boolean
	{
		const [sliderEvent]: [SliderEvent] = event.getData();
		const slider = sliderEvent.getSlider();

		return slider.getFrameWindow() === window || slider.getContentContainer().contains(this.#container);
	}

	#handleSliderClose = (event: BaseEvent): void => {
		if (this.#isOwnSlider(event))
		{
			this.#paused = true;
			this.#stop();
		}
	};

	#handleSliderOpen = (event: BaseEvent): void => {
		if (this.#isOwnSlider(event))
		{
			this.#paused = false;
		}
	};

	#handleSliderDestroy = (event: BaseEvent): void => {
		if (this.#isOwnSlider(event))
		{
			this.dispose();
		}
	};

	// The page may be restored from the back-forward cache, so leaving it pauses the updater
	// exactly like a closed slider does instead of destroying the instance.
	#handlePageHide = (): void => {
		this.#paused = true;
		this.#stop();
	};

	#handlePageShow = (): void => {
		this.#paused = false;
	};
}
