/* eslint-disable */
if (typeof(BX.FilterEntitySelector) === "undefined")
{
	BX.FilterEntitySelector = function() {
		this._id = "";
		this._settings = {};
		this._fieldId = "";
		this._control = null;
		this._selector = null;

		this._inputKeyPressHandler = BX.delegate(this.keypress, this);
	};

	BX.FilterEntitySelector.prototype =
		{
			initialize: function(id, settings) {
				this._id = id;
				this._settings = settings ? settings : {};
				this._fieldId = this.getSetting("fieldId", "");

				BX.addCustomEvent(window, "BX.Main.Filter:customEntityFocus", BX.delegate(this.onCustomEntitySelectorOpen, this));
				BX.addCustomEvent(window, "BX.Main.Filter:customEntityBlur", BX.delegate(this.onCustomEntitySelectorClose, this));

			},
			getId: function() {
				return this._id;
			},
			getSetting: function(name, defaultval) {
				return this._settings.hasOwnProperty(name) ? this._settings[name] : defaultval;
			},
			keypress: function(e) {
				//e.target.value
			},
			open: function(field, query) {
				this._selector = new BX.Tasks.Integration.Socialnetwork.NetworkSelector({
					scope: field,
					id: this.getId() + "-selector",
					mode: this.getSetting("mode"),
					query: false,
					useSearch: true,
					useAdd: false,
					parent: this,
					popupOffsetTop: 5,
					popupOffsetLeft: 40
				});
				this._selector.bindEvent("item-selected", BX.delegate(function(data) {
					this._control.setData(BX.util.htmlspecialcharsback(data.nameFormatted), data.id);
					if (!this.getSetting("multi"))
					{
						this._selector.close();
					}
				}, this));
				this._selector.open();
			},
			close: function() {
				if (this._selector)
				{
					this._selector.close();
				}
			},
			onCustomEntitySelectorOpen: function(control) {
				this._control = control;

				//BX.bind(control.field, "keyup", this._inputKeyPressHandler);

				if (this._fieldId !== control.getId())
				{
					this._selector = null;
					this.close();
				}
				else
				{
					this._selector = control;
					this.open(control.field);
				}
			},
			onCustomEntitySelectorClose: function(control) {
				if (this._fieldId !== control.getId())
				{
					this.close();
					//BX.unbind(control.field, "keyup", this._inputKeyPressHandler);
				}
			}
		};
	BX.FilterEntitySelector.closeAll = function() {
		for (var k in this.items)
		{
			if (this.items.hasOwnProperty(k))
			{
				this.items[k].close();
			}
		}
	};
	BX.FilterEntitySelector.items = {};
	BX.FilterEntitySelector.create = function(id, settings) {
		var self = new BX.FilterEntitySelector(id, settings);
		self.initialize(id, settings);
		this.items[self.getId()] = self;
		return self;
	};
}

'use strict';

BX.namespace('Tasks.Component');

function DeleteTemplate(templateId)
{
	var instance = BX.Tasks.Component.TasksTemplatesList.getInstance();

	instance.deleteTemplate(templateId);
}

function UnlinkTemplate(templateId, relationToId)
{
	const instance = BX.Tasks.Component.TasksTemplatesList.getInstance();

	instance.unlinkTemplate(templateId, relationToId);
}

(function() {

	if (typeof BX.Tasks.Component.TasksTemplatesList != 'undefined')
	{
		return;
	}

	BX.Tasks.Component.TasksTemplatesList = BX.Tasks.Component.extend({
		sys: {
			code: 'templates'
		},
		methodsStatic: {
			instance: {},

			getInstance: function() {
				return BX.Tasks.Component.TasksTemplatesList.instance;
			},

			addInstance: function(obj) {
				BX.Tasks.Component.TasksTemplatesList.instance = obj;
			}
		},
		methods: {
			construct: function() {
				this.callConstruct(BX.Tasks.Component);
				BX.Tasks.Component.TasksTemplatesList.addInstance(this);
				this.deletePending = false;

				this.option('grid', BX.Main.gridManager.getById(this.option('gridId')));

				this.initHints();

				BX.Event.EventEmitter.subscribe('BX.Main.grid:paramsUpdated', this.initHints.bind(this));

				const url = new BX.Uri(location.toString());
				const relationToId = Number(url.getQueryParam('relationToId'));
				if (relationToId > 0)
				{
					const clearParam = url
						.removeQueryParam('relationToId')
						.removeQueryParam('relationType')
						.toString()
					;
					history.replaceState(null, '', clearParam)

					BX.Event.EventEmitter.subscribe('Grid::beforeRequest', (event) => {
						const [, eventArgs] = event.getCompatData();

						eventArgs.url = new BX.Uri(eventArgs.url)
							.setQueryParam('relationToId', relationToId)
							.toString()
						;
					});
				}
			},

			initHints: function() {
				if (BX.UI && BX.UI.Hint)
				{
					const grid = this.getGrid();
					const gridContainer = grid ? grid.getContainer() : null;

					const tooltip = BX.UI.Hint.createInstance({
						popupParameters: {
							className: 'tasks-hint-popup',
							darkMode: false,
							offsetTop: 2,
							background: 'var(--ui-color-bg-content-inapp)',
							padding: 6,
							angle: true,
							targetContainer: document.body,
							events: {
								onPopupShow: (popup) => {
									popup.setOffset({
										offsetLeft: popup.bindElement.getBoundingClientRect()?.width / 2 ?? 0,
									});
								}
							}
						},
						attributeName: 'data-tasks-hint',
					});
					tooltip.init(gridContainer);
				}
			},

			bindEvents: function() {
				BX.addCustomEvent(window, 'onTasksTemplateDeleted', BX.delegate(this.onTasksTemplateDeleted, this));
			},

			onTasksTemplateDeleted: function(control) {
				this.reloadGrid();
			},

			sliderInit: function() {
				var patterns = this.option('patternsUrl');
				var self = this;

				BX.SidePanel.Instance.bindAnchors({
					rules: [
						{
							condition: [patterns.create, patterns.view],
							loader: 'default-loader',
							options: {
								cacheable: false,
								events: {
									onClose: function() {
										// self.reloadGrid();
									}
								}
							}
						}
					]
				});
			},

			deleteTemplate: function(templateId) {
				var self = this;

				BX.ajax.runComponentAction('bitrix:tasks.task.template', 'delete', {
					mode: 'class',
					data: {
						templateId: templateId
					}
				}).then(
					function(response)
					{
						if (
							!response.status
							|| response.status !== 'success'
						)
						{
							return;
						}

						BX.UI.Notification.Center.notify({
							content: BX.message('TEMPLATE_MOVED_TO_RECYCLEBIN')
						});

						self.reloadGrid();
					}.bind(this),
					function(response)
					{

					}.bind(this)
				);
			},
			unlinkTemplate: function(templateId, relationToId) {
				top.BX.Runtime.loadExtension('tasks.v2.provider.service.relation-service').then((exports) => {
					exports.subTasksService.delete(`template${relationToId}`, [`template${templateId}`]).then(() => {
						this.reloadGrid();
					}).catch((error) => {
						console.error(error);
						if (error.errors)
						{
							const content = error.errors[0].message || error.errors[0].MESSAGE;
							BX.UI.Notification.Center.notify({ content });
						}
					});
				});
			},
			reloadGrid: function() {
				var grid = this.getGrid();

				if(!grid)
				{
					return false;
				}

				if (BX.SidePanel && BX.SidePanel.Instance)
				{
					var slider = BX.SidePanel.Instance.getLastOpenSlider();
					if (slider)
					{
						slider.destroy();
					}
				}

				var promise = new BX.Promise();
				var gridData = grid.getData();
				var request = gridData.request;

				gridData.request = function(url, method, data, action, then, error)
				{
					return request.call(this, url, method, data, action, then, function()
					{
						promise.reject();

						if (BX.type.isFunction(error))
						{
							error.apply(this, arguments);
						}
					});
				};

				try
				{
					grid.reloadTable('POST', { apply_filter: 'Y', clear_nav: 'Y' }, function()
					{
						promise.fulfill();
					});
				}
				catch (error)
				{
					promise.reject(error);
				}
				finally
				{
					gridData.request = request;
				}

				return promise;
			},

			getGrid: function(){
				var gridHandle;
				if(BX && BX.Main && BX.Main.gridManager)
				{
					gridHandle = BX.Main.gridManager.getById(this.option('gridId'));
				}

				return gridHandle ? gridHandle.instance : null;
			},

			deleteSelected: function()
			{
				var self = this;
				var grid = this.getGrid();
				if(!grid || this.deletePending)
				{
					return false;
				}

				var selectedIds = grid.getRows().getSelectedIds();
				var isAllSelected = grid.getActionsPanel().getForAllCheckbox().checked;

				if ((!BX.type.isArray(selectedIds) || selectedIds.length === 0) && !isAllSelected)
				{
					return false;
				}

				this.deletePending = true;
				BX.Tasks
					.confirm(BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_CONFIRM'))
					.then(
						function()
						{
							return self.deleteItems(selectedIds, isAllSelected);
						},
						function()
						{
							self.deletePending = false;
						}
					);
			},

			deleteItems: function(itemIds, isAllSelected)
			{
				var complete = function()
				{
					this.deletePending = false;
				}.bind(this);
				var data = {
					isAllSelected: isAllSelected
				};

				if (isAllSelected)
				{
					var contextInput = this.getGrid()
						.getActionsPanel()
						.getPanel()
						.querySelector('[data-role="tasks-templates-list-context"]')
					;
					data.signedListContext = contextInput ? contextInput.value : '';
				}
				else
				{
					data.ids = itemIds;
				}

				return BX.ajax.runComponentAction('bitrix:tasks.templates.list', 'batchDelete', {
					mode: 'class',
					data: data
				}).then(
					function(response)
					{
						return this.notifyAndReload(this.getDeleteResultMessage(response.data));
					}.bind(this),
					function()
					{
						return this.notifyAndReload(BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_ERROR'));
					}.bind(this)
				).then(complete, complete);
			},

			getDeleteResultMessage: function(data)
			{
				if (!data || !data.status)
				{
					return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_ERROR');
				}

				var deleted = Number(data.deleted) || 0;
				var accessDenied = Number(data.accessDenied) || 0;
				var failed = Number(data.failed) || 0;

				if (data.status === 'success')
				{
					if (deleted === 0 && accessDenied === 0 && failed === 0)
					{
						return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_EMPTY');
					}

					return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_SUCCESS')
						.replace('#DELETED#', deleted);
				}

				if (data.status === 'partial')
				{
					return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_PARTIAL')
						.replace('#DELETED#', deleted)
						.replace('#ACCESS_DENIED#', accessDenied)
						.replace('#FAILED#', failed);
				}

				if (data.status === 'failed')
				{
					return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_FAILED')
						.replace('#ACCESS_DENIED#', accessDenied)
						.replace('#FAILED#', failed);
				}

				return BX.message('TASKS_TEMPLATE_LIST_GROUP_ACTION_REMOVE_ERROR');
			},

			notifyAndReload: function(content)
			{
				BX.UI.Notification.Center.notify({ content: content });
				return this.reloadGrid();
			},

			toggleFilter: function (data)
			{
				var tag = data.tag;
				if (typeof tag === 'undefined')
				{
					return;
				}

				BX.SidePanel.Instance.closeAll()
				var filter = top.BX.Main.filterManager.getById(this.option('gridId'));

				if (!filter)
				{
					console.log('BX.Main.filterManager not initialised');
					return;
				}

				var filterApi = filter.getApi();
				filterApi.setFields({ TAGS: tag, TAGS_label: tag });
				filterApi.apply();
			},
		}
	});

	// may be some sub-controllers here...

}).call(this);
