;(function() {
	"use strict";

	/**
	 * @namespace BX.Main
	 */
	BX.namespace('BX.Main');

	var STATE_FIELD = 'visibilityLoad';
	var SENTINEL_CLASS = 'main-ui-grid-tile-sentinel';

	function hasState(grid)
	{
		return Object.prototype.hasOwnProperty.call(grid, STATE_FIELD);
	}

	function isNavigation(navigation)
	{
		return BX.Type.isObjectLike(navigation);
	}

	function hasTiles(grid)
	{
		return Array.isArray(grid.items) && grid.items.length > 0;
	}

	/**
	 * Threshold P in px: the height of the first tile multiplied by a half of the rows of a portion.
	 */
	function getThreshold(grid)
	{
		if (!hasTiles(grid) || !grid.items[0] || !grid.items[0].layout || !grid.items[0].layout.container)
		{
			return 0;
		}

		var itemHeight = grid.items[0].layout.container.getBoundingClientRect().height;
		var multiplier = 1;
		var navigation = grid.navigation;
		if (isNavigation(navigation) && BX.Type.isNumber(navigation.pageSize) && Number.isFinite(navigation.pageSize))
		{
			var perRow = Math.max(1, grid.countItemsPerRow || 1);
			multiplier = Math.max(1, Math.floor(Math.floor(navigation.pageSize / perRow) * 0.5));
		}

		return Math.round(itemHeight * multiplier);
	}

	/**
	 * The area the grid scrolls in: the first scrolling ancestor below body, otherwise the document.
	 */
	function findRoot(grid)
	{
		var doc = grid.container.ownerDocument;
		var view = doc.defaultView || window;
		var node = grid.container.parentNode;

		while (node && node.nodeType === 1 && node !== doc.body && node !== doc.documentElement)
		{
			var overflowY = view.getComputedStyle(node).overflowY;
			if (
				(overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay')
				&& node.scrollHeight > node.clientHeight
			)
			{
				return node;
			}

			node = node.parentNode;
		}

		return doc;
	}

	function canAutoload(grid)
	{
		var state = grid[STATE_FIELD];

		return (
			isNavigation(grid.navigation)
			&& Boolean(grid.navigation.hasNextPage)
			&& hasTiles(grid)
			&& !grid.isLoadingNextPortion
			&& state.portionToken === null
			&& state.reloadGeneration === null
			&& !state.waitExit
		);
	}

	function handleIntersection(grid, entries)
	{
		if (!entries || entries.length === 0)
		{
			return;
		}

		var state = grid[STATE_FIELD];
		if (!entries[entries.length - 1].isIntersecting)
		{
			state.waitExit = false;

			return;
		}

		if (canAutoload(grid))
		{
			grid.showNextPortion();
		}
	}

	function arm(grid)
	{
		var state = grid[STATE_FIELD];
		var sentinel = state.sentinel;
		if (sentinel === null || !sentinel.isConnected)
		{
			return;
		}

		var root = findRoot(grid);
		var rootMargin = '0px 0px ' + getThreshold(grid) + 'px 0px';

		if (state.observer === null || state.root !== root || state.rootMargin !== rootMargin)
		{
			if (state.observer !== null)
			{
				state.observer.disconnect();
			}

			state.root = root;
			state.rootMargin = rootMargin;
			state.observer = new window.IntersectionObserver(function(entries) {
				handleIntersection(grid, entries);
			}, {
				root: root,
				rootMargin: rootMargin,
				threshold: 0,
			});
		}
		else
		{
			state.observer.unobserve(sentinel);
		}

		state.observer.observe(sentinel);
	}

	function setBusy(grid, busy)
	{
		var container = grid.container;
		if (!container || !container.setAttribute)
		{
			return;
		}

		if (busy)
		{
			container.setAttribute('aria-busy', 'true');
		}
		else
		{
			container.removeAttribute('aria-busy');
		}
	}

	/**
	 * The data of a portion answer, or null when the answer has no items array or no navigation object.
	 */
	function getPortionData(response)
	{
		var data = BX.Type.isObjectLike(response) ? response.data : null;
		if (
			!BX.Type.isObjectLike(data)
			|| !BX.Type.isObjectLike(data.tileGrid)
			|| !Array.isArray(data.tileGrid.items)
			|| !isNavigation(data.navigation)
		)
		{
			return null;
		}

		return data;
	}

	function settlePortion(grid, generation, token, response)
	{
		var stateful = hasState(grid);
		var state = stateful ? grid[STATE_FIELD] : null;
		if (stateful && (state.generation !== generation || state.portionToken !== token))
		{
			return;
		}

		Object.assign(grid, { isLoadingNextPortion: false });
		if (stateful)
		{
			state.portionToken = null;
			setBusy(grid, false);
		}

		try
		{
			var data = getPortionData(response);
			if (stateful && (data === null || data.tileGrid.items.length === 0))
			{
				state.waitExit = true;
			}

			if (data !== null)
			{
				Object.assign(grid, { navigation: data.navigation });
				if (
					BX.type.isFunction(grid.appendItems)
					&& grid.appendItem === BX.TileGrid.Grid.prototype.appendItem
				)
				{
					grid.appendItems(data.tileGrid.items);
				}
				else
				{
					data.tileGrid.items.forEach(function(item) {
						grid.appendItem(item);
					});
				}
			}
		}
		finally
		{
			if (stateful)
			{
				arm(grid);
			}
		}
	}

	/**
	 * Registers one handler for both outcomes of a BX.Promise; it returns the next promise of the chain.
	 */
	function whenSettled(promise, handler)
	{
		return promise.then(handler, handler);
	}

	function placeSentinel(grid)
	{
		var state = grid[STATE_FIELD];
		var container = grid.container;
		if (!container || !container.parentNode)
		{
			return;
		}

		if (state.sentinel === null)
		{
			var sentinel = container.ownerDocument.createElement('div');
			sentinel.className = SENTINEL_CLASS;
			sentinel.setAttribute('aria-hidden', 'true');
			BX.Dom.style(sentinel, { display: 'block', height: '0', margin: '0', padding: '0' });
			state.sentinel = sentinel;
		}

		if (container.nextSibling !== state.sentinel)
		{
			BX.Dom.insertAfter(state.sentinel, container);
		}
	}

	/**
	 *
	 * @param {object} options
	 * @extends {BX.TileGrid.Grid}
	 * @constructor
	 */
	BX.Main.TileGrid = function(options)
	{
		BX.TileGrid.Grid.apply(this, arguments);

		this.navigation = options.navigation;
		this.isLoadingNextPortion = false;
		this.visibilityLoad = {
			generation: 0,
			portionToken: null,
			reloadGeneration: null,
			waitExit: false,
			sentinel: null,
			observer: null,
			root: null,
			rootMargin: '',
			onResize: null,
			resizeFrame: 0,
		};
		this.visibilityLoad.onResize = function() {
			var state = this.visibilityLoad;
			if (state.resizeFrame !== 0)
			{
				return;
			}

			state.resizeFrame = window.requestAnimationFrame(function() {
				state.resizeFrame = 0;
				arm(this);
			}.bind(this));
		}.bind(this);
		BX.Event.bind(window, 'resize', this.visibilityLoad.onResize);

		this.init(options);
		BX.onCustomEvent(
			window,
			"BX.TileGrid.Grid:initialized",
			[this]
		);
	};

	BX.Main.TileGrid.prototype =
	{
		__proto__: BX.TileGrid.Grid.prototype,
		constructor: BX.Main.TileGrid,

		bindEvents: function()
		{
			BX.TileGrid.Grid.prototype.bindEvents.call(this);
		},

		draw: function()
		{
			BX.TileGrid.Grid.prototype.draw.apply(this, arguments);

			if (hasState(this))
			{
				placeSentinel(this);
				arm(this);
			}
		},

		changeTileSize: function(tileSize)
		{
			BX.TileGrid.Grid.prototype.changeTileSize.apply(this, arguments);

			if (hasState(this))
			{
				arm(this);
			}
		},

		init: function(parameters)
		{
			this.userOptions = new BX.Main.TileGrid.UserOptions(this, parameters.userOptions, parameters.userOptionsActions, parameters.userOptionsHandlerUrl);
		},

		handleScroll: function ()
		{
			if(this.needToShowNextPortion())
			{
				this.showNextPortion();
			}
		},

		handleBackspace: function ()
		{
			window.history.back();
		},

		reload: function(url, data)
		{
			var grid = this;
			var stateful = hasState(this);
			var state = stateful ? this[STATE_FIELD] : null;
			var generation = 0;
			var registered = false;
			if (stateful)
			{
				state.generation += 1;
				generation = state.generation;
				state.reloadGeneration = null;
				state.portionToken = null;
				this.isLoadingNextPortion = false;
				setBusy(this, false);
			}

			if (!BX.type.isString(url))
			{
				url = document.location.toString();
			}

			data = data || {};
			if (BX.message.SITE_ID)
			{
				data.SITE_ID = BX.message.SITE_ID;
			}
			data.sessid = BX.bitrix_sessid();

			var eventArgs =
				{
					gridId: this.getId(),
					url: url,
					data: data
				};
			var promise = null;

			try
			{
				BX.onCustomEvent(
					window,
					'BX.TileGrid.Grid:beforeReload',
					[this, eventArgs]
				);

				promise = BX.ajax.promise({
					url: BX.util.add_url_param(eventArgs.url, {
						grid_id: this.getId(),
						internal: true,
					}),
					data: eventArgs.data,
					method: 'POST',
					dataType: 'json',
				});

				if (stateful)
				{
					state.reloadGeneration = generation;
					var onSettled = function() {
						if (state.reloadGeneration !== generation)
						{
							return;
						}

						state.reloadGeneration = null;
						state.waitExit = false;
						arm(grid);
					};
					whenSettled(promise, onSettled);
					registered = true;
				}
			}
			finally
			{
				if (stateful && !registered)
				{
					arm(this);
				}
			}

			this.setHeightContainer();
			this.setFadeContainer();

			if(!this.loader)
				this.getLoader();

			this.showLoader();

			promise.then(function(response)
			{
				this.navigation = response.data.navigation;
				this.redraw(response.data.tileGrid.items);
				this.loader.destroy();
				this.unSetFadeContainer();
				this.unSetHeightContainer()
			}.bind(this));

			return promise;
		},

		/**
		 * @return {BX.Main.TileGrid.UserOptions}
		 */
		getUserOptions: function()
		{
			return this.userOptions;
		},

		prepareSortUrl: function(header)
		{
			var url = window.location.toString();

			if ('sort_by' in header)
			{
				url = BX.util.add_url_param(url, {by: header.sort_by});
			}

			if ('sort_order' in header)
			{
				url = BX.util.add_url_param(url, {order: header.sort_order});
			}

			return url;
		},

		sortByColumn: function(column)
		{
			var header = column;
			header.sort_url = this.prepareSortUrl(column);

			this.getUserOptions().setSort(header.sort_by, header.sort_order, function() {
				this.reload(header.sort_url, {
					grid_action: 'sort'
				});
			}.bind(this));
		},

		needToShowNextPortion: function()
		{
			if (!isNavigation(this.navigation) || !this.navigation.hasNextPage || !hasTiles(this) || !this.container)
			{
				return false;
			}

			return this.container.getBoundingClientRect().bottom - window.innerHeight <= getThreshold(this);
		},

		showNextPortion: function ()
		{
			if (!isNavigation(this.navigation) || !this.navigation.hasNextPage || this.isLoadingNextPortion)
			{
				return;
			}

			var generation = 0;
			var token = null;
			if (hasState(this))
			{
				token = {};
				generation = this[STATE_FIELD].generation;
				this[STATE_FIELD].portionToken = token;
				setBusy(this, true);
			}

			this.isLoadingNextPortion = true;
			var promise = BX.ajax.promise({
				url: BX.util.add_url_param(this.navigation.urlNextPage, {
					grid_id: this.getId(),
					internal: true
				}),
				method: 'POST',
				dataType: 'json'
			});

			promise.then(function(response) {
				settlePortion(this, generation, token, response);
			}.bind(this), function() {
				settlePortion(this, generation, token, null);
			}.bind(this));
		}
	};
})();