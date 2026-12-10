import { bitrix_sessid as getSessionId, Event, Http, loadCSS, processHTML, Reflection, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { subscribePrivateSharingChanged } from 'disk.sharing-events';
import { Options } from './options';

function getGrid()
{
	const id = Options.getGridId();

	return BX.Main.gridManager?.getInstanceById(id) || BX.Main.tileGridManager?.getInstanceById(id);
}

function getPageUrl(page, source = window.location.href)
{
	const url = new URL(source, window.location.href);
	url.searchParams.set('nav', `page-${page || 1}`);

	return url.href;
}

async function readTilePages(request, options, response, firstPage, lastPage, isCurrent)
{
	if (!isCurrent())
	{
		return Promise.reject(new Error('Sharing refresh superseded'));
	}
	const responses = [];
	let nextPage = firstPage;
	let failed = false;
	const readPages = () => {
		if (nextPage >= lastPage || failed || !isCurrent())
		{
			return Promise.resolve();
		}
		const page = nextPage++;

		return Promise.resolve(request.call(BX.ajax, { ...options, url: getPageUrl(page, options.url) }))
			.then((result) => {
				responses[page - firstPage] = result;

				return readPages();
			}, (error) => {
				failed = true;
				throw error;
			});
	};
	await Promise.all([readPages(), readPages()]);
	if (!isCurrent())
	{
		throw new Error('Sharing refresh superseded');
	}
	response.data.tileGrid.items = [
		...responses.flatMap((result) => result.data.tileGrid.items),
		...response.data.tileGrid.items,
	];

	return response;
}

function readTablePage(grid, url, body)
{
	return new Promise((resolve, reject) => {
		const requestUrl = BX.Grid.Utils.addUrlParams(url, {
			sessid: getSessionId(), internal: 'true', grid_id: grid.getId(), grid_action: 'showpage',
		});
		const request = Reflection.getClass('BX.ajax');
		request({
			url: BX.Grid.Utils.ajaxUrl(requestUrl, grid.getAjaxId()),
			data: Http.Data.convertObjectToFormData(body),
			method: 'POST',
			dataType: 'html',
			processData: false,
			preparePost: false,
			headers: [
				{ name: 'X-Ajax-Grid-UID', value: grid.getAjaxId() },
				{ name: 'X-Ajax-Grid-Req', value: JSON.stringify({ action: 'showpage' }) },
			],
			onsuccess: resolve,
			onfailure: reject,
		});
	});
}

function parseTablePage(grid, response)
{
	const parsed = processHTML(response);
	const container = document.createElement('div');
	container.innerHTML = parsed.HTML;
	const data = new BX.Grid.Data(grid);
	data.response = container.querySelector(`#${grid.getContainerId()}`);
	if (!data.response || !data.getContainer())
	{
		throw new Error('Invalid sharing refresh response');
	}

	return { data, scripts: parsed.SCRIPT, styles: parsed.STYLE };
}

function initializeTableCells(rows)
{
	const namespace = Reflection.getClass('BX.Disk.Documents');
	for (const row of rows)
	{
		const objectId = Number(row.dataset.id);
		if (!Type.isInteger(objectId) || objectId <= 0)
		{
			continue;
		}
		const shared = row.querySelector('.bx-disk-sharing');
		if (shared?.id === `bx-disk-user-shared-${objectId}`)
		{
			namespace.showShared(objectId, shared);
		}
		const external = row.querySelector('.bx-disk-external-link');
		if (external?.id === `bx-disk-external-link-${objectId}`)
		{
			namespace.showExternalLink(objectId, external);
		}
	}
}

function reloadTable(grid, body, firstPage, lastPage, isCurrent, isSameContext, finish)
{
	let failed = false;
	const isActive = () => !failed && isCurrent();
	const snapshots = [];
	let nextPage = firstPage;
	const readPages = () => {
		if (nextPage > lastPage || !isActive())
		{
			return Promise.resolve();
		}
		const page = nextPage++;

		return readTablePage(grid, getPageUrl(page), body).then((response) => {
			try
			{
				if (isActive())
				{
					snapshots[page - firstPage] = parseTablePage(grid, response);
				}
			}
			catch (error)
			{
				failed = true;
				throw error;
			}

			return readPages();
		}, (error) => {
			failed = true;
			throw error;
		});
	};
	grid.tableFade();
	Promise.all([readPages(), readPages()]).then(() => {
		if (!isActive())
		{
			return;
		}
		const snapshot = snapshots[snapshots.length - 1];
		const earlierRows = snapshots.slice(0, -1).flatMap((page) => page.data.getBodyRows());
		const external = snapshot.scripts.filter((script) => !script.isInternal).map((script) => script.JS);
		const render = () => {
			if (!isActive())
			{
				return;
			}
			const data = grid.getData();
			const request = data.request;
			const view = { selectedIds: grid.getRows().getSelectedIds?.() || [], scrollTop: grid.getContainer().scrollTop };
			snapshot.data.bodyRows = [...earlierRows, ...snapshot.data.getBodyRows()];
			data.request = function(...args) {
				if (args[2] !== body || args[3] !== '')
				{
					return request.apply(data, args);
				}
				data.request = request;

				return args[4].call(snapshot.data);
			};

			try
			{
				grid.reloadTable('POST', body, null, getPageUrl(lastPage));
			}
			finally
			{
				data.request = request;
			}

			if (failed || !isSameContext())
			{
				return;
			}

			for (const id of view.selectedIds)
			{
				grid.getRows().getById(id)?.select();
			}

			const container = grid.getContainer();
			container.scrollTop = view.scrollTop;
			grid.updateCounterSelected();
			initializeTableCells(earlierRows);
			loadCSS(snapshot.styles);
			BX.ajax.processScripts(snapshot.scripts.filter((script) => script.isInternal));
			finish(true);
		};

		if (external.length > 0)
		{
			Reflection.getClass('BX.load')(external, render);
		}
		else
		{
			render();
		}
	}).catch(() => {
		if (isCurrent())
		{
			grid.tableUnfade();
			finish(false);
		}
	});

	return () => {
		failed = true;
	};
}

function reloadTile(grid, body, isCurrent, finish)
{
	const request = BX.ajax.promise;
	const firstPage = Number(new URL(window.location.href).searchParams.get('nav')?.replace('page-', '')) || 1;
	const lastPage = grid.navigation?.currentPage || firstPage;
	let gate = null;
	// Tile reload registers its redraw before returning the transport promise.
	BX.ajax.promise = function(options) {
		if (options.data !== body)
		{
			return request.call(BX.ajax, options);
		}
		BX.ajax.promise = request;
		gate = new BX.Promise();
		Promise.resolve(request.call(BX.ajax, options))
			.then((response) => readTilePages(request, options, response, firstPage, lastPage, isCurrent))
			.then((response) => {
				if (gate.state === null)
				{
					if (isCurrent())
					{
						gate.fulfill(response);
					}
					else
					{
						gate.reject(new Error('Sharing refresh superseded'));
					}
				}

				return response;
			}).catch((error) => {
				if (gate.state === null)
				{
					gate.reject(error);
				}
			});

		return gate;
	};

	try
	{
		grid.reload(getPageUrl(lastPage), body)
			.then(() => finish(true)).catch(() => {
				if (isCurrent())
				{
					grid.loader?.destroy();
					grid.unSetFadeContainer();
					grid.unSetHeightContainer();
					finish(false);
				}
			});
	}
	finally
	{
		BX.ajax.promise = request;
	}

	return () => {
		if (gate?.state === null)
		{
			gate.reject(new Error('Sharing refresh superseded'));
		}
	};
}

class SharingRefresh
{
	#disposed = false;
	#scheduled = false;
	#pending = false;
	#revision = 0;
	#running = false;
	#body = null;
	#url = null;
	#cancel = () => {};
	#grid = null;
	#unsubscribe;
	#dispose;
	#watchdog = null;
	#rangeFollowup = false;
	#suspended = false;
	#tableGrid = null;
	#tableFirstPage = 1;

	constructor(dispose)
	{
		this.#dispose = dispose;
		this.#tableGrid = getGrid();
		this.#tableFirstPage = Number(this.#tableGrid?.getCurrentPage?.()) || 1;
		this.#unsubscribe = subscribePrivateSharingChanged(() => {
			this.#rangeFollowup = false;
			if (this.#running && (this.#grid !== getGrid() || this.#url !== window.location.href))
			{
				this.#invalidate();
			}
			this.#pending = true;
			this.#schedule();
		});
		EventEmitter.subscribe('Grid::beforeRequest', this.#beforeRequest);
		EventEmitter.subscribe('BX.TileGrid.Grid:beforeReload', this.#beforeRequest);
		EventEmitter.subscribe('BX.Main.Filter:apply', this.#beforeFilter);
		Event.bind(window, 'pagehide', this.#pageHide);
		Event.bind(window, 'pageshow', this.#pageShow);
	}

	#pageHide = (event) => {
		if (event.persisted)
		{
			this.#suspended = true;
			this.#invalidate(true);
		}
		else
		{
			this.#dispose();
		}
	};

	#pageShow = (event) => {
		if (event.persisted && this.#suspended && !this.#disposed)
		{
			this.#suspended = false;
			this.#rangeFollowup = false;
			this.#pending = true;
			this.#schedule();
		}
	};

	#invalidate(clearLoading = false)
	{
		if (clearLoading)
		{
			this.#clearLoading();
		}
		this.#revision++;
		clearTimeout(this.#watchdog);
		this.#cancel();
		this.#cancel = () => {};
		this.#pending = false;
		this.#running = false;
	}

	#clearLoading()
	{
		if (this.#grid !== getGrid())
		{
			return;
		}

		if (Type.isFunction(this.#grid.reloadTable))
		{
			this.#grid.tableUnfade();
		}
		else
		{
			this.#grid.loader?.destroy();
			this.#grid.unSetFadeContainer();
			this.#grid.unSetHeightContainer();
		}
	}

	#beforeRequest = (event) => {
		const [instance, args] = event.getCompatData();
		if (args?.data !== this.#body
			&& (args?.gridId === Options.getGridId() || instance?.getId?.() === Options.getGridId()))
		{
			this.#invalidate();
			const grid = getGrid();
			if (Type.isFunction(grid?.reloadTable))
			{
				const moreLink = grid.getMoreButton()?.getLink?.();
				if (!moreLink || args?.url !== moreLink)
				{
					this.#tableGrid = grid;
					this.#tableFirstPage = args?.data?.clear_nav === 'Y' ? 1
						: Number(new URL(args?.url || window.location.href, window.location.href)
							.searchParams.get('nav')?.replace('page-', '')) || 1;
				}
			}
		}
	};

	#beforeFilter = (event) => {
		if (event.getCompatData()[0] === Options.getFilterId())
		{
			this.#invalidate();
			this.#tableFirstPage = 1;
		}
	};

	#schedule()
	{
		if (this.#disposed || this.#suspended || this.#scheduled || this.#running)
		{
			return Promise.resolve();
		}
		this.#scheduled = true;

		return Promise.resolve().then(() => {
			this.#scheduled = false;
			if (!this.#disposed && !this.#suspended && this.#pending && !this.#running)
			{
				this.#reload();
			}
		});
	}

	#reload()
	{
		const grid = getGrid();
		this.#pending = false;
		if (!grid)
		{
			return;
		}

		this.#running = true;
		this.#grid = grid;
		const revision = this.#revision;
		const url = window.location.href;
		this.#url = url;
		this.#body = {};
		const page = grid.navigation?.currentPage;
		const tablePage = Number(grid.getCurrentPage?.()) || 1;
		const tableRows = [...grid.getContainer().querySelectorAll('.main-grid-row-body')];
		if (Type.isFunction(grid.reloadTable) && this.#tableGrid !== grid)
		{
			this.#tableGrid = grid;
			this.#tableFirstPage = Number(new URL(window.location.href).searchParams.get('nav')
				?.replace('page-', '')) || 1;
		}
		const isSameContext = () => !this.#disposed && this.#revision === revision
			&& getGrid() === grid && window.location.href === url;
		const isCurrent = () => {
			const isTable = Type.isFunction(grid.reloadTable);
			const currentRows = isTable
				? [...grid.getContainer().querySelectorAll('.main-grid-row-body')] : [];
			const rangeChanged = isTable
				? Number(grid.getCurrentPage()) !== tablePage || tableRows.length !== currentRows.length
					|| tableRows.some((row, index) => row !== currentRows[index])
				: grid.navigation?.currentPage !== page;
			if (isSameContext() && rangeChanged)
			{
				this.#invalidate(true);
				if (!this.#rangeFollowup)
				{
					this.#rangeFollowup = true;
					this.#pending = true;
					this.#schedule();
				}
			}

			return isSameContext();
		};

		const finish = (success) => {
			if (isSameContext())
			{
				this.#running = false;
				clearTimeout(this.#watchdog);
				this.#cancel = () => {};

				if (!success)
				{
					this.#pending = false;
				}

				this.#schedule();
			}
		};
		// This bounds the invalidation queue; the underlying transport has no timeout by default.
		this.#watchdog = setTimeout(() => {
			if (isCurrent())
			{
				this.#invalidate(true);
			}
		}, 60000);
		try
		{
			this.#cancel = Type.isFunction(grid.reloadTable)
				? reloadTable(
					grid,
					this.#body,
					Math.min(this.#tableFirstPage, tablePage),
					tablePage,
					isCurrent,
					isSameContext,
					finish,
				)
				: reloadTile(grid, this.#body, isCurrent, finish);
		}
		catch
		{
			finish(false);
		}
	}

	destroy()
	{
		if (this.#disposed)
		{
			return;
		}
		this.#disposed = true;
		this.#invalidate();
		this.#unsubscribe();
		EventEmitter.unsubscribe('Grid::beforeRequest', this.#beforeRequest);
		EventEmitter.unsubscribe('BX.TileGrid.Grid:beforeReload', this.#beforeRequest);
		EventEmitter.unsubscribe('BX.Main.Filter:apply', this.#beforeFilter);
		Event.unbind(window, 'pagehide', this.#pageHide);
		Event.unbind(window, 'pageshow', this.#pageShow);
	}
}

export function bindSharingRefresh()
{
	const namespace = Reflection.namespace('BX.Disk.Documents');
	if (namespace.sharingRefreshUnsubscribe)
	{
		return namespace.sharingRefreshUnsubscribe;
	}

	const dispose = () => {
		refresh.destroy();
		delete namespace.sharingRefreshUnsubscribe;
	};
	const refresh = new SharingRefresh(dispose);
	namespace.sharingRefreshUnsubscribe = dispose;

	return dispose;
}
