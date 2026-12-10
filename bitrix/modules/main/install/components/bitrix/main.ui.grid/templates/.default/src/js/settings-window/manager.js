import { Tag, Text, Type } from 'main.core';

(function() {
	'use strict';

	BX.namespace('BX.Grid.SettingsWindow');

	/**
	 * @param {BX.Main.grid} parent
	 * @constructor
	 */
	BX.Grid.SettingsWindow.Manager = function(parent)
	{
		this.parent = null;

		this.fieldsSettingsInstance = null;
		this.popupStateTracked = false;
		this.pendingRefresh = false;
		this.freshWindow = null;
		this.init(parent);
	};

	BX.Grid.SettingsWindow.Manager.prototype = {
		init(parent)
		{
			this.parent = parent;

			// BX.proxy returns a new function every call, so the handlers have to be kept to be
			// unbound later: passing a fresh proxy to unbind left them in place.
			this.boundContainerClick = BX.proxy(this._onContainerClick, this);
			this.boundColumnMoved = BX.proxy(this._onColumnMoved, this);
			this.boundParamsUpdated = BX.proxy(this._onParamsUpdated, this);

			BX.bind(this.parent.getContainer(), 'click', this.boundContainerClick);
			BX.addCustomEvent(window, 'Grid::columnMoved', this.boundColumnMoved);

			// A second, helping trigger: the params the window is built from are refreshed by
			// a script of the response, which runs after the markup has been put in place.
			// The window is released by the update itself, so the grid does not depend on this
			// subscription surviving - catalog.entity-card drops every listener of the event.
			BX.addCustomEvent(window, 'BX.Main.grid:paramsUpdated', this.boundParamsUpdated);
		},

		destroy()
		{
			BX.unbind(this.parent.getContainer(), 'click', this.boundContainerClick);
			BX.removeCustomEvent(window, 'Grid::columnMoved', this.boundColumnMoved);
			BX.removeCustomEvent(window, 'BX.Main.grid:paramsUpdated', this.boundParamsUpdated);

			// getPopup() builds the window when there is none, so asking it here used to raise
			// one on a grid whose settings were never opened, only to take it down again.
			if (this.fieldsSettingsInstance)
			{
				this.dropFieldsSettingsInstance();
			}
		},

		/**
		 * Drops the window built from the markup the grid was drawn with, so that the next
		 * opening is built from what the server has just sent.
		 * @param {?HTMLElement} [freshWindow] markup of the window taken from the response
		 */
		refresh(freshWindow)
		{
			// Nothing has been built yet: the window will read the fresh markup by itself
			// when it is first opened. Building it here would only cost a reload its time.
			if (this.fieldsSettingsInstance === null)
			{
				return;
			}

			// The markup and the params of one update arrive in two calls, and only the first
			// of them carries the markup: it must survive the second.
			this.freshWindow = freshWindow ?? this.freshWindow;

			// The user is choosing columns right now: dropping the instance would throw away
			// the choice that has not been applied yet. The window is rebuilt once it closes,
			// which is noticed the next time the instance is asked for.
			if (this.fieldsSettingsInstance.isShown())
			{
				this.pendingRefresh = true;

				return;
			}

			this.dropFieldsSettingsInstance();
		},

		dropFieldsSettingsInstance()
		{
			const instance = this.fieldsSettingsInstance;

			this.pendingRefresh = false;
			this.fieldsSettingsInstance = null;

			// The next window comes with a popup of its own: the state of the settings button
			// has to follow that one, not the popup being destroyed here.
			this.popupStateTracked = false;

			instance.destroy(this.freshWindow);
			this.freshWindow = null;
		},

		/**
		 * Applies a refresh that had to wait for the user to close the window.
		 */
		applyPendingRefresh()
		{
			if (
				this.pendingRefresh
				&& this.fieldsSettingsInstance !== null
				&& !this.fieldsSettingsInstance.isShown()
			)
			{
				this.dropFieldsSettingsInstance();
			}
		},

		_onContainerClick(event)
		{
			if (BX.hasClass(event.target, this.parent.settings.get('classSettingsButton')))
			{
				this._onSettingsButtonClick(event);
			}
		},

		_onSettingsButtonClick()
		{
			this.getFieldsSettingsInstance().then((fieldsSettingsInstance) => {
				this.fieldsSettingsInstance = fieldsSettingsInstance;
				this.trackPopupState(fieldsSettingsInstance);
				this.fieldsSettingsInstance.show();

				BX.onCustomEvent(window, 'BX.Grid.SettingsWindow:show', [this.fieldsSettingsInstance]);
			});
		},

		/**
		 * Keeps `aria-expanded` of the settings button in step with the dialog: a screen reader
		 * has to hear the state change, not only the initial collapsed one. The dialog closes on
		 * its own too (Esc, the close icon, an applied change), so the state is read from the
		 * popup rather than from the click.
		 *
		 * @param {Object} fieldsSettingsInstance
		 */
		trackPopupState(fieldsSettingsInstance)
		{
			if (this.popupStateTracked)
			{
				return;
			}

			const popup = fieldsSettingsInstance.getMainPopup?.();

			if (!popup?.subscribe)
			{
				return;
			}

			this.popupStateTracked = true;

			popup.subscribe('onShow', () => this.setButtonExpanded(true));
			popup.subscribe('onAfterClose', () => this.setButtonExpanded(false));
			popup.subscribe('onDestroy', () => this.setButtonExpanded(false));
		},

		setButtonExpanded(expanded)
		{
			const button = this.getSettingsButton();

			if (button)
			{
				button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			}
		},

		getSettingsButton()
		{
			// The head of the grid itself: the pinned copy of it carries a button of its own.
			const head = this.parent.getHead();

			return head ? head.querySelector(`.${this.parent.settings.get('classSettingsButton')}`) : null;
		},

		getFieldsSettingsInstance()
		{
			this.applyPendingRefresh();

			if (this.fieldsSettingsInstance)
			{
				return Promise.resolve(this.fieldsSettingsInstance);
			}

			return new Promise((resolve) => {
				const fieldsSettingsInstance = this.createFieldsSettingsInstance();

				resolve(fieldsSettingsInstance);
			});
		},

		createFieldsSettingsInstance()
		{
			let fieldsSettingsInstance = null;
			const { parent } = this;

			const params = {
				grid: parent,
				parent,
				isUseLazyLoadColumns: this.useLazyLoadColumns(),
				title: this.getPopupTitle(),
				placeholder: parent.getParam('SETTINGS_FIELD_SEARCH_PLACEHOLDER'),
				emptyStateTitle: parent.getParam('SETTINGS_FIELD_SEARCH_EMPTY_STATE_TITLE'),
				emptyStateDescription: parent.getParam('SETTINGS_FIELD_SEARCH_EMPTY_STATE_DESCRIPTION'),
				allSectionsDisabledTitle: parent.getParam('SETTINGS_FIELD_SEARCH_ALL_SECTIONS_DISABLED'),
			};

			if (this.useCheckboxList())
			{
				fieldsSettingsInstance = new BX.Grid.SettingsWindow.CheckboxList(params);
			}
			else
			{
				fieldsSettingsInstance = new BX.Grid.SettingsWindow.Popup(params);
			}

			fieldsSettingsInstance.createPopup();

			BX.onCustomEvent(window, 'BX.Grid.SettingsWindow:init', [fieldsSettingsInstance]);

			return fieldsSettingsInstance;
		},

		useCheckboxList()
		{
			return Boolean(this.parent.getParam('USE_CHECKBOX_LIST_FOR_SETTINGS_POPUP'))
				&& Type.isFunction(BX.UI?.CheckboxList)
			;
		},

		useLazyLoadColumns()
		{
			return Boolean(this.parent.getParam('LAZY_LOAD'));
		},

		/**
		 * @param {?BX.Main.grid} [grid] the grid whose params have been refreshed
		 */
		_onParamsUpdated(grid)
		{
			// A page can carry several grids, and the event goes to the window: rebuilding
			// the window of a grid nobody has updated would cost it its state for nothing.
			// An event without a grid is one from an older response - it belongs to us.
			if (grid && grid !== this.parent)
			{
				return;
			}

			this.refresh();
		},

		/**
		 * @param {?BX.Main.grid} [grid] the grid whose column has been moved
		 * @param {string[]} [columns] showed column ids in the order chosen by the user
		 */
		_onColumnMoved(grid, columns)
		{
			// The event reaches every grid of the page, and only the moved one has a new order.
			if (grid && grid !== this.parent)
			{
				return;
			}

			this.sortItems(columns);
			this.reset();
		},

		sortItems(columns)
		{
			this.getPopup().sortItems(columns);
		},

		reset()
		{
			this.getPopup().reset();
		},

		getSelectedColumns()
		{
			return this.getPopup().getSelectedColumns();
		},

		getPopup()
		{
			this.applyPendingRefresh();

			if (this.fieldsSettingsInstance === null)
			{
				this.fieldsSettingsInstance = this.createFieldsSettingsInstance();
			}

			return this.fieldsSettingsInstance;
		},

		getPopupTitle(): string
		{
			const customSettingsTitle = this.parent.getParam('SETTINGS_WINDOW_TITLE');
			const settingsTitle = this.parent.getParam('SETTINGS_TITLE');
			const tmpDiv = Tag.render`<div></div>`;

			if (Type.isStringFilled(customSettingsTitle))
			{
				tmpDiv.innerHTML = `<span>${settingsTitle} &laquo;${customSettingsTitle}&raquo;</span>`;

				return tmpDiv.firstChild.innerText;
			}

			const gridsCount = BX.Main.gridManager.data.length;

			if (gridsCount === 1)
			{
				const getTitleFromNodeById = (nodeId: string): string => {
					const node = document.getElementById(nodeId);

					return (
						Type.isDomNode(node) && Type.isStringFilled(node.innerText)
							? Text.encode(node.innerText)
							: ''
					);
				};

				const pageTitle = getTitleFromNodeById('pagetitle');
				const pageTitleBtnWrapper = getTitleFromNodeById('pagetitle_btn_wrapper');

				const fullTitle = `${pageTitle} ${pageTitleBtnWrapper}`.trim();

				tmpDiv.innerHTML = `<span>${settingsTitle} &laquo;${fullTitle}&raquo;</span>`;

				return tmpDiv.firstChild.innerText;
			}

			return settingsTitle;
		},

		getShowedColumns(): string[]
		{
			const result = [];
			const cells = this.parent.getRows().getHeadFirstChild().getCells();

			[].slice.call(cells).forEach((column) => {
				if ('name' in column.dataset)
				{
					result.push(column.dataset.name);
				}
			});

			return result;
		},

		getItems(): []
		{
			return this.getPopup().getItems();
		},

		saveColumns(columns: string[], callback: Function): void
		{
			this.getPopup().saveColumnsByNames(columns, callback);
		},

		select(name: string, value: boolean = true): void
		{
			this.getPopup().select(name, value);
		},
	};
})();
