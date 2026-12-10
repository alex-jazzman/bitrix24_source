(function() {
	'use strict';

	BX.namespace('BX.Bizproc');

	class TemplateJournal
	{
		constructor(options)
		{
			this.summaryGridId = options.summaryGridId;
			this.recordsGridId = options.recordsGridId;
			this.filterId = options.filterId;
			this.group = null;
			this.action = null;
			this.initialized = false;
			this.disabledControls = [];
			this.inputEvents = ['click', 'mousedown', 'pointerdown', 'keydown', 'keyup',
				'beforeinput', 'input', 'change', 'submit'];
			this.inputHandler = this.onInput.bind(this);
			this.beforeRequestHandler = this.onBeforeRequest.bind(this);
			this.beforeFilterApplyHandler = this.onBeforeFilterApply.bind(this);
			this.updatedHandler = this.onUpdated.bind(this);
			this.destroyHandler = this.destroy.bind(this);
			this.ajaxFailureHandler = this.onAjaxFailure.bind(this);
			this.ajaxSuccessHandler = this.onAjaxSuccess.bind(this);
		}

		init()
		{
			if (this.initialized)
			{
				return;
			}
			this.initialized = true;
			BX.addCustomEvent(window, 'Grid::beforeRequest', this.beforeRequestHandler);
			BX.addCustomEvent(window, 'BX.Main.Filter:beforeApply', this.beforeFilterApplyHandler);
			BX.addCustomEvent(window, 'Grid::updated', this.updatedHandler);
			BX.addCustomEvent('onAjaxFailure', this.ajaxFailureHandler);
			BX.addCustomEvent('onAjaxSuccess', this.ajaxSuccessHandler);
			this.inputEvents.forEach((name) => window.addEventListener(name, this.inputHandler, true));
			window.addEventListener('pagehide', this.destroyHandler);
		}

		destroy(event)
		{
			if (event?.persisted)
			{
				return;
			}
			BX.removeCustomEvent(window, 'Grid::beforeRequest', this.beforeRequestHandler);
			BX.removeCustomEvent(window, 'BX.Main.Filter:beforeApply', this.beforeFilterApplyHandler);
			BX.removeCustomEvent(window, 'Grid::updated', this.updatedHandler);
			BX.removeCustomEvent('onAjaxFailure', this.ajaxFailureHandler);
			BX.removeCustomEvent('onAjaxSuccess', this.ajaxSuccessHandler);
			this.inputEvents.forEach((name) => window.removeEventListener(name, this.inputHandler, true));
			window.removeEventListener('pagehide', this.destroyHandler);
			this.initialized = false;
			this.finishAction();
		}

		getFilter()
		{
			return BX.Main.filterManager.getById(this.filterId);
		}

		getInputAreas()
		{
			const filter = this.getFilter();
			const areas = [
				document.querySelector('[data-testid="bizproc-template-journal-refresh"]'),
				document.getElementById('bizproc-template-journal-records-head'),
				filter.getSearch().container,
				filter.getPopup().getPopupContainer(),
			];
			[this.summaryGridId, this.recordsGridId].forEach((id) => {
				const grid = this.getGrid(id);
				areas.push(grid.getContainer());
				const dropdownId = `${grid.getContainerId()}_${grid.settings.get('pageSizeId')}`;
				const menu = BX.PopupMenu.getMenuById(`${dropdownId}_menu`);
				if (menu)
				{
					areas.push(menu.getPopupWindow().getPopupContainer());
				}
			});
			const popups = BX.PopupWindowManager.getPopups();
			popups.forEach((popup) => {
				if (BX.type.isDomNode(popup.bindElement)
					&& areas.some((area) => area?.contains(popup.bindElement)))
				{
					areas.push(popup.getPopupContainer());
				}
			});
			return areas.filter(Boolean);
		}

		rememberControls(areas)
		{
			areas.forEach((area) => {
				[area, ...area.querySelectorAll('a, button, input, select, textarea, [tabindex]')]
					.forEach((control) => {
						if (!this.disabledControls.some((saved) => saved.control === control))
						{
							this.disabledControls.push({
								control, tabindex: control.getAttribute('tabindex'),
								ariaDisabled: control.getAttribute('aria-disabled'), disabled: control.disabled,
							});
						}
					});
			});
		}

		onInput(event)
		{
			const target = event.target;
			if (!BX.type.isElementNode(target) || !this.getInputAreas().some((area) => area.contains(target)))
			{
				return;
			}
			if (this.action)
			{
				event.preventDefault();
				event.stopImmediatePropagation();
				return;
			}
			if (event.type === 'click')
			{
				const groupLink = target.closest('[data-journal-group]');
				const refresh = target.closest('[data-testid="bizproc-template-journal-refresh"]');
				if (groupLink || refresh)
				{
					event.preventDefault();
					event.stopImmediatePropagation();
					if (refresh)
					{
						this.refresh();
					}
					else if (this.beginAction(this.recordsGridId, 'group', groupLink.dataset.journalGroup))
					{
						this.getGrid(this.recordsGridId).reloadTable('POST', {
							journal_group: groupLink.dataset.journalGroup,
						});
					}
					return;
				}
				const processLink = target.closest('[data-journal-process]');
				if (processLink)
				{
					event.preventDefault();
					BX.SidePanel.Instance.open(processLink.href, { cacheable: false });
					return;
				}
			}
			if (event.type !== 'click')
			{
				return;
			}
			for (const id of [this.summaryGridId, this.recordsGridId])
			{
				const grid = this.getGrid(id);
				const dropdownId = `${grid.getContainerId()}_${grid.settings.get('pageSizeId')}`;
				const menu = BX.PopupMenu.getMenuById(`${dropdownId}_menu`);
				const item = target.closest('.menu-popup-item');
				if (item && menu?.getPopupWindow().getPopupContainer().contains(item))
				{
					this.beginAction(id, 'navigation', this.group);
					return;
				}
				if (event.type === 'click' && target.closest('a[href]')
					&& grid.getPagination().getContainer()?.contains(target))
				{
					this.beginAction(id, 'navigation', this.group);
					return;
				}
			}
			const filter = this.getFilter();
			const preset = target.closest('.main-ui-filter-sidebar-item');
			const appliesPreset = preset && !filter.isEditEnabled() && !target.closest(
				'.main-ui-filter-icon-edit, .main-ui-filter-sidebar-item-input, '
				+ '.main-ui-filter-icon-grab, .main-ui-delete',
			);
			const searchAction = filter.getSearch().container.contains(target)
				&& target.closest('.main-ui-search, .main-ui-delete, .main-ui-square-delete');
			if (appliesPreset || searchAction
				|| target.closest('.main-ui-filter-find, .main-ui-filter-reset'))
			{
				this.beginAction(this.recordsGridId, 'filter', null);
			}
		}

		beginAction(gridId, kind, group)
		{
			if (this.action || !this.initialized)
			{
				return false;
			}
			const activeElement = BX.UI.Accessibility.FocusNavigator.getActiveElement(document.body);
			const areas = this.getInputAreas();
			this.focusedControl = areas.some((area) => area.contains(activeElement))
				? activeElement : null;
			this.rememberControls(areas);
			this.action = { gridId, kind, group: group || null, sent: false };
			const status = document.getElementById('bizproc-template-journal-busy');
			status.hidden = false;
			status.dataset.journalState = 'busy';
			status.querySelector('.ui-alert-message').textContent = BX.message('JS_CORE_LOADING');
			const refresh = document.querySelector('[data-testid="bizproc-template-journal-refresh"]');
			BX.addClass(refresh, 'ui-btn-wait');
			// Let the admitted event reach its core handler before disabling its control.
			Promise.resolve().then(() => {
				if (!this.action || !this.initialized)
				{
					return;
				}
				const filterPopup = this.getFilter().getPopup();
				const areas = this.getInputAreas();
				BX.PopupWindowManager.getPopups().forEach((popup) => {
					if (popup !== filterPopup && BX.type.isDomNode(popup.bindElement)
						&& areas.some((area) => area.contains(popup.bindElement)))
					{
						popup.close();
					}
				});
				this.rememberControls(areas);
				areas.forEach((area) => {
					area.setAttribute('aria-busy', 'true');
					const controls = [area, ...area.querySelectorAll('a, button, input, select, textarea, [tabindex]')];
					controls.forEach((control) => {
						control.setAttribute('aria-disabled', 'true');
						control.setAttribute('tabindex', '-1');
						if ('disabled' in control)
						{
							control.disabled = true;
						}
					});
				});
				const { FocusNavigator } = BX.UI.Accessibility;
				if (this.focusedControl && (FocusNavigator.isFocusLost(document.body)
					|| areas.some((area) => area.contains(FocusNavigator.getActiveElement(document.body)))))
				{
					FocusNavigator.focusTarget(status, { preventScroll: true });
				}
			});
			return true;
		}

		refresh()
		{
			if (this.beginAction(this.recordsGridId, 'refresh', null))
			{
				this.getGrid(this.recordsGridId).reloadTable('POST', { journal_refresh: 'Y' });
			}
		}

		onBeforeFilterApply(filterId)
		{
			if (filterId === this.filterId)
			{
				this.beginAction(this.recordsGridId, 'filter', null);
			}
		}

		onBeforeRequest(data, args)
		{
			if (![this.summaryGridId, this.recordsGridId].includes(args.gridId))
			{
				return;
			}
			if (!this.action)
			{
				this.beginAction(args.gridId, 'navigation', this.group);
			}
			if (this.action.sent || this.action.gridId !== args.gridId)
			{
				args.cancelRequest = true;
				return;
			}
			const params = args.data;
			if (params.journal_refresh === 'Y' || params.apply_filter === 'Y')
			{
				this.action.kind = params.journal_refresh === 'Y' ? 'refresh' : 'filter';
				this.action.group = null;
			}
			else if ('journal_group' in params)
			{
				this.action.kind = 'group';
				this.action.group = params.journal_group || null;
			}
			const grid = this.getGrid(args.gridId);
			const otherId = args.gridId === this.recordsGridId ? this.summaryGridId : this.recordsGridId;
			let url = args.url || BX.Grid.Utils.addUrlParams(grid.baseUrl, this.getPageNavigation(args.gridId));
			url = BX.Grid.Utils.addUrlParams(url, this.getPageNavigation(otherId));
			if ((this.action.kind === 'group' || (this.action.kind === 'refresh' && this.group))
				&& args.gridId === this.recordsGridId)
			{
				url = BX.util.remove_url_param(url, this.recordsGridId);
				url = BX.Grid.Utils.addUrlParams(url, { [this.recordsGridId]: 'page-1' });
			}
			url = BX.util.remove_url_param(url, ['journal_group', 'journal_refresh']);
			delete params.journal_group;
			if (this.action.group)
			{
				params.journal_group = this.action.group;
				url = BX.Grid.Utils.addUrlParams(url, { journal_group: this.action.group });
			}
			args.url = url;
			this.action.sent = true;
		}

		getPageNavigation(gridId)
		{
			const active = this.getGrid(gridId).getContainer().querySelector('.main-ui-pagination-active');
			const page = Number.parseInt(active?.textContent, 10);
			return { [gridId]: `page-${Number.isInteger(page) && page > 0 ? page : 1}` };
		}

		prepareResponse(grid)
		{
			let answer = grid.getData().getResponse();
			while (answer?.parentElement)
			{
				answer = answer.parentElement;
			}
			const ids = ['bizproc-template-journal-notices', 'bizproc-template-journal-lists',
				'bizproc-template-journal-records-head', this.summaryGridId, this.recordsGridId];
			if (!answer || ids.some((id) => answer.querySelectorAll(`[id="${id}"]`).length !== 1))
			{
				return null;
			}
			const notices = answer.querySelector('#bizproc-template-journal-notices');
			if (!['READY', 'EMPTY', 'NOT_SAMPLED', 'NO_SELECTION', 'NO_TEMPLATE'].includes(notices.dataset.state)
				|| !notices.hasAttribute('data-title'))
			{
				return null;
			}
			const activityItems = JSON.parse(notices.dataset.activityItems);
			if (!BX.type.isPlainObject(activityItems)
				|| Object.values(activityItems).some((name) => !BX.type.isString(name)))
			{
				return null;
			}
			const summary = new BX.Grid.Data(this.getGrid(this.summaryGridId));
			summary.response = answer.querySelector(`[id="${this.summaryGridId}"]`);
			if ([this.summaryGridId, this.recordsGridId].some((id) => (
				!answer.querySelector(`[id="${id}"] table`)
			)))
			{
				return null;
			}
			return { answer, summary, activityItems };
		}

		onUpdated(grid)
		{
			if (!this.initialized || !this.action?.sent || this.action.failed || grid.getId() !== this.action.gridId)
			{
				return;
			}
			try
			{
				if (grid.getData().xhr?.status === 0)
				{
					this.finishAction();
					return;
				}
				const prepared = this.prepareResponse(grid);
				if (!prepared)
				{
					this.failAction();
					return;
				}
				if (['refresh', 'filter'].includes(this.action.kind))
				{
					this.updateGrid(this.getGrid(this.summaryGridId), prepared.summary);
				}
				this.updateNotices(prepared.answer.querySelector('#bizproc-template-journal-notices'));
				this.updateActivityItems(prepared.activityItems);
				document.getElementById('bizproc-template-journal-records-head')?.replaceWith(
					prepared.answer.querySelector('#bizproc-template-journal-records-head'),
				);
				this.group = this.action.group;
				this.getGrid(this.summaryGridId).getContainer().querySelectorAll('.main-grid-row-body')
					.forEach((row) => {
						const link = row.querySelector('[data-journal-group]');
						if (this.group && link?.dataset.journalGroup === this.group)
						{
							row.setAttribute('data-journal-selected', 'Y');
						}
						else
						{
							row.removeAttribute('data-journal-selected');
						}
					});
				this.finishAction();
			}
			catch (error)
			{
				this.failAction();
				console.error('Template journal update failed', error);
			}
		}

		onAjaxSuccess(result, config)
		{
			if (this.action && !this.action.sent && config?.xhr?.status === 0)
			{
				this.onAjaxFailure(null, 0, config);
			}
		}

		onAjaxFailure(reason, status, config)
		{
			if (!this.action || !config?.url)
			{
				return;
			}
			const url = new URL(config.url, window.location.href);
			const params = new URLSearchParams(url.search);
			if (BX.type.isString(config.data))
			{
				new URLSearchParams(config.data).forEach((value, key) => params.set(key, value));
			}
			else if (BX.type.isFunction(config.data?.forEach))
			{
				config.data.forEach((value, key) => params.set(key, value));
			}
			else if (BX.type.isPlainObject(config.data))
			{
				Object.entries(config.data).forEach(([key, value]) => params.set(key, value));
			}
			if (!this.action.sent)
			{
				const failedPageSizeSave = this.action.kind === 'navigation'
					&& url.pathname.endsWith('/main.ui.grid/settings.ajax.php')
					&& params.get('action') === 'setPageSize'
					&& params.get('GRID_ID') === this.action.gridId;
				const failedFilterSave = this.action.kind === 'filter'
					&& url.pathname === '/bitrix/services/main/ajax.php'
					&& params.get('c') === 'bitrix:main.ui.filter'
					&& params.get('action') === 'setFilter'
					&& (params.get('params[FILTER_ID]') || params.get('analyticsLabel[FILTER_ID]')) === this.filterId
					&& (params.get('params[GRID_ID]') || params.get('analyticsLabel[GRID_ID]'))
						=== this.recordsGridId;
				if (failedFilterSave)
				{
					this.getFilter().getSearch().lastPromise = null;
				}
				if (failedPageSizeSave || failedFilterSave)
				{
					this.finishAction();
				}
				return;
			}
			const base = new URL(this.getGrid(this.action.gridId).baseUrl, window.location.href);
			if (url.pathname === base.pathname
				&& params.get('TEMPLATE_ID') === base.searchParams.get('TEMPLATE_ID')
				&& params.get('grid_id') === this.action.gridId && params.get('internal') === 'true')
			{
				if (this.action.kind === 'filter')
				{
					this.getFilter().getSearch().lastPromise = null;
				}
				this.finishAction();
			}
		}

		failAction()
		{
			this.action.failed = true;
			document.getElementById('bizproc-template-journal-busy').dataset.journalState = 'failed';
		}

		finishAction()
		{
			this.disabledControls.forEach(({ control, tabindex, ariaDisabled, disabled }) => {
				for (const [name, value] of [['tabindex', tabindex], ['aria-disabled', ariaDisabled]])
				{
					if (BX.type.isString(value))
					{
						control.setAttribute(name, value);
					}
					else
					{
						control.removeAttribute(name);
					}
				}
				if ('disabled' in control)
				{
					control.disabled = disabled;
				}
			});
			this.disabledControls = [];
			this.getInputAreas().forEach((area) => area.removeAttribute('aria-busy'));
			const status = document.getElementById('bizproc-template-journal-busy');
			const { FocusNavigator, InteractivityChecker } = BX.UI.Accessibility;
			const restoreFocus = this.initialized && this.focusedControl
				&& FocusNavigator.getActiveElement(document.body) === status;
			status.hidden = true;
			status.dataset.journalState = 'idle';
			BX.removeClass(document.querySelector('[data-testid="bizproc-template-journal-refresh"]'), 'ui-btn-wait');
			this.action = null;
			if (restoreFocus)
			{
				const group = this.focusedControl.dataset.journalGroup;
				const groupLink = group && [...this.getGrid(this.summaryGridId).getContainer()
					.querySelectorAll('[data-journal-group]')].find((link) => link.dataset.journalGroup === group);
				const filter = this.getFilter();
				const filterPopup = filter.getPopup().getPopupContainer();
				const target = [this.focusedControl, groupLink].find((control) => (
					InteractivityChecker.isFocusable(control) && !InteractivityChecker.isDisabled(control)
					&& (!filterPopup.contains(control)
						|| BX.hasClass(filter.getSearch().container, 'main-ui-filter-search--showed'))
				));
				if (target)
				{
					FocusNavigator.restoreFocus(target, { preventScroll: true });
				}
				else
				{
					const heading = document.querySelector('[data-testid="bizproc-template-journal-records-title"]');
					if (InteractivityChecker.isVisible(heading) && !heading.closest('[inert]'))
					{
						FocusNavigator.focusContainer(heading, { preventScroll: true });
					}
					else
					{
						const notices = document.getElementById('bizproc-template-journal-notices');
						if (InteractivityChecker.isVisible(notices) && !notices.closest('[inert]'))
						{
							FocusNavigator.focusContainer(notices, { preventScroll: true });
						}
					}
				}
			}
			this.focusedControl = null;
		}

		updateGrid(grid, data)
		{
			const updater = grid.getUpdater();
			const bodyRows = data.getBodyRows();
			BX.onCustomEvent(window, 'BX.Main.Grid:onBeforeReload', [grid]);
			grid.getRows().reset();
			updater.updateContainer(data.getContainer());
			updater.updateHeadRows(data.getHeadRows());
			updater.updateBodyRows(bodyRows);
			updater.updateFootRows(data.getFootRows());
			updater.updatePagination(data.getPagination());
			updater.updateMoreButton(data.getMoreButton());
			updater.updateCounterTotal(data.getCounterTotal());
			grid.adjustEmptyTable(bodyRows);
			grid.bindOnRowEvents();
			grid.bindOnMoreButtonEvents();
			grid.bindOnClickPaginationLinks();
			grid.bindOnClickHeader();
			grid.bindOnCheckAll();
			grid.updateCounterDisplayed();
			grid.updateCounterSelected();
			grid.disableActionsPanel();
			grid.disableForAllCounter();
		}

		updateActivityItems(activityItems)
		{
			const filter = BX.Main.filterManager.getById(this.filterId);
			const field = filter.getFieldByName('ACTIVITY');
			const items = Object.entries(activityItems).map(([VALUE, NAME]) => ({ NAME, VALUE }));
			if (field.ITEMS.length === items.length && field.ITEMS.every((item, index) => (
				item.VALUE === items[index].VALUE && item.NAME === items[index].NAME
			)))
			{
				return;
			}
			field.ITEMS = items;
			for (const preset of [...filter.getParam('PRESETS', []), ...filter.getParam('DEFAULT_PRESETS', [])])
			{
				for (const presetField of [...(preset.FIELDS || []), ...(preset.ADDITIONAL || [])])
				{
					if (presetField.NAME === 'ACTIVITY')
					{
						presetField.ITEMS = items;
					}
				}
			}
			const preset = filter.getPreset();
			const control = preset.getField({ NAME: 'ACTIVITY' });
			if (control)
			{
				const value = filter.getFilterFieldsValues().ACTIVITY;
				control.replaceWith(preset.createControl({
					...field,
					VALUE: filter.prepareSelectValue(value, items),
				}));
			}
		}

		updateNotices(notices)
		{
			document.getElementById('bizproc-template-journal-notices')?.replaceWith(notices);
			const lists = document.getElementById('bizproc-template-journal-lists');
			if (lists)
			{
				lists.hidden = notices.dataset.state !== 'READY';
			}
			const title = document.getElementById('pagetitle');
			if (title && BX.type.isNotEmptyString(notices.dataset.title))
			{
				title.textContent = notices.dataset.title;
			}
		}


		getGrid(gridId)
		{
			return BX.Main.gridManager?.getInstanceById(gridId) || null;
		}
	}

	BX.Bizproc.TemplateJournal = TemplateJournal;
})();
