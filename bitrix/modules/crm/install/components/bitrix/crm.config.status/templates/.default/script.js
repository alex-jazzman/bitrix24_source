BX.namespace('BX.Crm.Config.Status');

BX.CrmConfigStatusClass = (function ()
{
	var CrmConfigStatusClass = function (parameters)
	{
		this.randomString = parameters.randomString;
		this.instanceId = parameters.instanceId || '';
		this.rendererUrl = parameters.rendererUrl || '';
		this.sessid = parameters.sessid || '';
		this.tabs = parameters.tabs;
		this.ajaxUrl = parameters.ajaxUrl;
		this.data = parameters.data;
		this.oldData = BX.clone(this.data);
		this.max_sort = {};
		this.requestIsRunning = false;
		this.totalNumberFields = parameters.totalNumberFields;
		this.checkSubmit = false;

		this.defaultColors = [ '#39A8EF', '#2FC6F6', '#55D0E0', '#47E4C2', '#FFA900' ];
		this.defaultFinalSuccessColor = '#7BD500';
		this.defaultFinalUnSuccessColor = '#FF5752';

		this.defaultLineColor = '#D3EEF9';
		this.textColorLight = '#FFF';
		this.textColorDark = '#545C69';

		this.entityId = parameters.entityId;
		this.hasSemantics = !!parameters.hasSemantics;

		this.jsClass = 'CrmConfigStatusClass_'+parameters.randomString;
		this.contentIdPrefix = 'content_';
		this.contentClass = 'crm-status-content';
		this.contentActiveClass = 'crm-status-content active';

		this.fieldNameIdPrefix = 'field-name-';
		this.fieldEditNameIdPrefix = 'field-edit-name-';
		this.fieldHiddenNameIdPrefix = 'field-hidden-name-';
		this.spanStoringNameIdPrefix = 'field-title-inner-';
		this.mainDivStorageFieldIdPrefix = 'field-phase-';
		this.fieldSortHiddenIdPrefix = 'field-sort-';
		this.fieldHiddenNumberIdPrefix = 'field-number-';
		this.extraStorageFieldIdPrefix = 'extra-storage-';
		this.finalSuccessStorageFieldIdPrefix = 'final-success-storage-';
		this.finalStorageFieldIdPrefix = 'final-storage-';
		this.previouslyScaleIdPrefix = 'previously-scale-';
		this.previouslyScaleNumberIdPrefix = 'previously-scale-number-';
		this.previouslyScaleFinalSuccessIdPrefix = 'previously-scale-final-success-';
		this.previouslyScaleNumberFinalSuccessIdPrefix = 'previously-scale-number-final-success-';
		this.previouslyScaleFinalUnSuccessIdPrefix = 'previously-scale-final-un-success-';
		this.previouslyScaleNumberFinalUnSuccessIdPrefix = 'previously-scale-number-final-un-success-';
		this.previouslyScaleFinalCellIdPrefix = 'previously-scale-final-cell-';
		this.previouslyScaleNumberFinalCellIdPrefix = 'previously-scale-number-final-cell-';
		this.funnelSuccessIdPrefix = 'config-funnel-success-';
		this.funnelUnSuccessIdPrefix = 'config-funnel-unsuccess-';

		this.successFields = parameters.successFields;
		this.unSuccessFields = parameters.unSuccessFields;
		this.initialFields = parameters.initialFields;
		this.extraFields = parameters.extraFields;
		this.finalFields = parameters.finalFields;
		this.extraFinalFields = parameters.extraFinalFields;

		this.dataFunnel = [];
		this.colorFunnel = [];
		this.initAmChart = false;

		this.footer = BX('crm-configs-footer');
		this.windowSize = {};
		this.scrollPosition = {};
		this.contentPosition = {};
		this.footerPosition = {};
		this.limit = 0;
		this.footerFixed = true;
		this.blockFixed = !!parameters.blockFixed;

		this.dragStartParentElement = null;
		this.saving = false;
		this.submitContainer = null;
		this.seed = parameters.seed ? this.deepFreeze(parameters.seed) : null;
		if(this.seed && this.seed.entities)
		{
			this.seed = {
				version: this.seed.version,
				entityOrder: this.seed.entityOrder,
				entities: Object.assign({}, this.seed.entities)
			};
		}
		this.entityStates = {};
		this.amChartsReadyPromise = null;
		this.initLazyController();

		this.showError();
		this.init();
		this.initStageEditorIntegration();
		this.initAmCharts();
	};

	CrmConfigStatusClass.prototype.selectTab = function(tabId)
	{
		var div = this.getEntityContent(tabId);
		var state = this.entityStates[tabId];
		if(!div || (this.seed && !state) || this.saving)
		{
			return Promise.resolve();
		}
		if(div.className == this.contentActiveClass && (!state || state.status !== 'error'))
		{
			return state && state.inflight ? state.inflight : Promise.resolve();
		}

		for (var i = 0, cnt = this.tabs.length; i < cnt; i++)
		{
			var content = this.getEntityContent(this.tabs[i]);
			if(content && content.className == this.contentActiveClass)
			{
				this.showTab(this.tabs[i], false);
				content.className = this.contentClass;
				break;
			}
		}

		this.showTab(tabId, true);
		div.className = this.contentActiveClass;

		BX('ACTIVE_TAB').value = 'status_tab_' + tabId;
		this.entityId = tabId;
		this.hasSemantics = CrmConfigStatusClass.hasSemantics(this.entityId);

		this.processingFooter();

		if(!state)
		{
			return Promise.resolve();
		}

		state.visited = true;
		if(state.status === 'loaded')
		{
			this.bindEntity(tabId);
			return this.markEntityReady(tabId, state.generation);
		}

		if(state.status === 'loading')
		{
			return state.inflight;
		}

		return this.loadEntity(tabId);
	};

	CrmConfigStatusClass.prototype.showTab = function(tabId, on)
	{
		var sel = (on? 'status_tab_active':'');
		BX('status_tab_'+tabId).className = 'status_tab '+sel;
	};

	CrmConfigStatusClass.prototype.deepFreeze = function(value)
	{
		if(!value || typeof value !== 'object' || Object.isFrozen(value))
		{
			return value;
		}

		Object.freeze(value);
		Object.keys(value).forEach(function(key) {
			this.deepFreeze(value[key]);
		}.bind(this));

		return value;
	};

	CrmConfigStatusClass.prototype.initLazyController = function()
	{
		if(!this.seed || !Array.isArray(this.seed.entityOrder) || !this.seed.entities)
		{
			return;
		}

		for(var i = 0; i < this.seed.entityOrder.length; i++)
		{
			var entityId = this.seed.entityOrder[i];
			var active = entityId === this.entityId;
			// Below the server threshold every entity is rendered with the page; only the active one has legacy data.
			var loaded = active || !!this.seed.entities[entityId];
			if(loaded && !active)
			{
				this.data[entityId] = this.seedRowsToModel(entityId);
				this.oldData[entityId] = BX.clone(this.data[entityId]);
				this.applySeedGroups(entityId);
			}
			this.entityStates[entityId] = {
				status: loaded ? 'loaded' : 'unloaded',
				visited: active,
				generation: 0,
				inflight: null,
				bound: false,
				model: loaded ? this.data[entityId] : null,
				baseline: loaded ? BX.clone(this.data[entityId]) : null,
				successChart: null,
				failureChart: null
			};
		}
	};

	CrmConfigStatusClass.prototype.getEntityContent = function(entityId)
	{
		return BX(this.contentIdPrefix+entityId);
	};

	CrmConfigStatusClass.prototype.seedRowsToModel = function(entityId)
	{
		var model = {};
		var entity = this.seed.entities[entityId];
		for(var i = 0; i < entity.rows.length; i++)
		{
			var row = entity.rows[i];
			model[row.id] = {
				ID: row.id,
				NUMBER: row.number,
				NAME: row.name,
				NAME_INIT: row.nameInit,
				SORT: row.sort,
				SYSTEM: row.system,
				COLOR: row.color,
				DESCRIPTION: row.description,
				STATUS_ID: row.statusId,
				SEMANTICS: row.semantics,
				CATEGORY_ID: row.categoryId
			};
		}

		return model;
	};

	CrmConfigStatusClass.prototype.applySeedGroups = function(entityId)
	{
		var entity = this.seed.entities[entityId];
		var groups = entity.groups;
		var model = this.data[entityId];
		var byIds = function(ids) {
			return ids.filter(function(id) {
				return id !== null && model[id];
			}).map(function(id) {
				return model[id];
			});
		};

		this.initialFields[entityId] = groups.initial !== null ? model[groups.initial] : {};
		this.extraFields[entityId] = byIds(groups.extra);
		this.finalFields[entityId] = {
			SUCCESSFUL: groups.successful !== null ? model[groups.successful] : {},
			UNSUCCESSFUL: groups.unsuccessful !== null ? model[groups.unsuccessful] : {}
		};
		this.extraFinalFields[entityId] = byIds(groups.extraFinal);
		this.successFields[entityId] = byIds(
			[groups.initial].concat(groups.extra, [groups.successful])
		);
		this.unSuccessFields[entityId] = byIds(
			[groups.unsuccessful].concat(groups.extraFinal)
		);
	};

	CrmConfigStatusClass.prototype.loadEntity = function(entityId)
	{
		var state = this.entityStates[entityId];
		if(!state || this.saving)
		{
			return Promise.resolve();
		}
		if(state.status === 'loading')
		{
			return state.inflight;
		}

		if(state.loadErrorNotificationId)
		{
			var notification = BX.UI.Notification.Center.getBalloonById(state.loadErrorNotificationId);
			if(notification)
			{
				notification.close();
			}
			state.loadErrorNotificationId = null;
		}

		state.status = 'loading';
		state.generation++;
		var generation = state.generation;
		var slot = this.getEntityContent(entityId);
		if(slot)
		{
			slot.setAttribute('data-load-state', 'loading');
			slot.setAttribute('aria-busy', 'true');
		}

		var settled = false;
		state.inflight = new Promise(function(resolve) {
			BX.ajax({
				url: this.rendererUrl,
				method: 'POST',
				dataType: 'json',
				data: {
					ACTION: 'RENDER_ENTITY',
					ENTITY_ID: entityId,
					INSTANCE_ID: this.instanceId,
					sessid: this.sessid
				},
				onsuccess: function(result) {
					if(settled)
					{
						return;
					}
					settled = true;
					if(this.saving || state.generation !== generation)
					{
						resolve();
						return;
					}
					try
					{
						if(!result || !result.entity || result.entity.entityId !== entityId)
						{
							throw new Error('Invalid renderer response.');
						}
						this.seed.entities[entityId] = this.deepFreeze(result.entity);
						this.mountEntity(entityId, result);
						state.status = 'loaded';
						state.model = this.seedRowsToModel(entityId);
						state.baseline = BX.clone(state.model);
						this.data[entityId] = state.model;
						this.oldData[entityId] = BX.clone(state.model);
						this.applySeedGroups(entityId);
						if(this.entityId === entityId)
						{
							this.bindEntity(entityId);
							this.markEntityReady(entityId, generation).then(resolve);
							return;
						}
						resolve();
					}
					catch(error)
					{
						this.failEntity(entityId, generation);
						resolve();
					}
				}.bind(this),
				onfailure: function() {
					if(settled)
					{
						return;
					}
					settled = true;
					this.failEntity(entityId, generation);
					resolve();
				}.bind(this)
			});
		}.bind(this));

		return state.inflight;
	};

	CrmConfigStatusClass.prototype.mountEntity = function(entityId, result)
	{
		if(!result || result.entityId !== entityId || typeof result.html !== 'string')
		{
			throw new Error('Invalid renderer response.');
		}

		var wrapper = document.createElement('div');
		wrapper.innerHTML = result.html;
		var content = wrapper.firstElementChild;
		var expectedId = this.contentIdPrefix+entityId;
		if(
			!content
			|| content.id !== expectedId
			|| content.getAttribute('data-entity-id') !== entityId
		)
		{
			throw new Error('Invalid renderer markup.');
		}

		var slot = this.getEntityContent(entityId);
		if(!slot || !slot.parentNode)
		{
			throw new Error('Entity slot is unavailable.');
		}
		content.className = this.entityId === entityId ? this.contentActiveClass : this.contentClass;
		slot.parentNode.replaceChild(content, slot);
	};

	CrmConfigStatusClass.prototype.failEntity = function(entityId, generation)
	{
		var state = this.entityStates[entityId];
		if(!state || this.saving || state.generation !== generation)
		{
			return;
		}

		state.status = 'error';
		state.inflight = null;
		var slot = this.getEntityContent(entityId);
		if(slot)
		{
			slot.removeAttribute('aria-busy');
			slot.setAttribute('data-load-state', 'error');
		}
		state.loadErrorNotificationId = 'crm-config-status-load-error-'
			+ this.randomString + '-' + this.instanceId + '-' + entityId;
		BX.UI.Notification.Center.notify({
			id: state.loadErrorNotificationId,
			content: BX.message('CRM_STATUS_LOAD_ERROR')
		});
	};

	CrmConfigStatusClass.prototype.bindEntity = function(entityId)
	{
		var state = this.entityStates[entityId];
		if(!state || state.bound || !this.stageEditorIntegration)
		{
			return;
		}
		if(this.seed && !this.seed.entities[entityId].hasSemantics)
		{
			state.bound = true;
			return;
		}

		var stages = this.data[entityId] || {};
		for(var fieldId in stages)
		{
			if(stages.hasOwnProperty(fieldId) && this.findStageElement(entityId, fieldId))
			{
				this.stageEditorIntegration.registerStage(entityId, fieldId);
				this.previewStageEditorData(entityId, fieldId, stages[fieldId]);
			}
		}
		state.bound = true;
	};

	CrmConfigStatusClass.prototype.nextAnimationFrame = function()
	{
		return new Promise(function(resolve) {
			var requestFrame = window.requestAnimationFrame || function(callback) {
				return window.setTimeout(callback, 0);
			};
			requestFrame(resolve);
		});
	};

	CrmConfigStatusClass.prototype.markEntityReady = function(entityId, generation)
	{
		var state = this.entityStates[entityId];
		if(!state || state.status !== 'loaded')
		{
			return Promise.resolve();
		}

		return this.ensureEntityCharts(entityId).then(function() {
			return this.nextAnimationFrame();
		}.bind(this)).then(function() {
			return this.nextAnimationFrame();
		}.bind(this)).then(function() {
			if(
				!this.saving
				&& this.entityId === entityId
				&& state.status === 'loaded'
				&& state.generation === generation
			)
			{
				var slot = this.getEntityContent(entityId);
				if(slot)
				{
					slot.removeAttribute('aria-busy');
					slot.setAttribute('data-load-state', 'ready');
				}
			}
		});
	};

	CrmConfigStatusClass.prototype.statusReset = function()
	{
		var sidePanel = top.BX && top.BX.SidePanel;
		if (sidePanel && sidePanel.Instance)
		{
			var slider = sidePanel.Instance.getSliderByWindow(window);
			if (slider)
			{
				slider.close();
				return;
			}
		}

		BX('ACTION').value = 'reset';
		document.forms["crmStatusForm"].submit();
	};

	CrmConfigStatusClass.prototype.recoveryName = function(fieldId, name)
	{
		var fieldHiddenNumber = this.searchElement('input', this.fieldHiddenNumberIdPrefix+fieldId),
			fieldName = this.searchElement('span', this.fieldNameIdPrefix+fieldId),
			fieldHiddenName = this.searchElement('input', this.fieldHiddenNameIdPrefix+fieldId);

		fieldName.innerHTML = BX.util.htmlspecialchars(fieldHiddenNumber.value+'. '+name);
		fieldHiddenName.value = name;
		this.data[this.entityId][fieldId].NAME = name;

		if(this.initAmChart)
		{
			this.recalculateSort();
		}
	};

	CrmConfigStatusClass.prototype.editField = function(fieldId)
	{
		if(this.hasSemantics && this.stageEditorIntegration)
		{
			this.stageEditorIntegration.openEdit(this.entityId, fieldId);
			return;
		}

		var domElement, fieldDiv = this.searchElement('div', this.mainDivStorageFieldIdPrefix+fieldId),
			spanStoring = this.searchElement('span', this.spanStoringNameIdPrefix+fieldId),
			fieldName = this.searchElement('span', this.fieldNameIdPrefix+fieldId),
			fieldHiddenName = this.searchElement('input', this.fieldHiddenNameIdPrefix+fieldId);

		if(!fieldHiddenName)
		{
			return;
		}

		domElement = BX.create('span', {
			props: {className: 'transaction-stage-phase-title-input-container'},
			children: [
				BX.create('input', {
					props: {id: this.fieldEditNameIdPrefix+fieldId},
					attrs: {
						type: 'text',
						value: fieldHiddenName.value,
						onkeydown: 'if (event.keyCode==13) {BX["'+this.jsClass+'"].saveFieldValue(\''+fieldId+'\', this);}',
						onblur: 'BX["'+this.jsClass+'"].saveFieldValue(\''+fieldId+'\', this);',
						'data-onblur': '1'
					}
				})
			]
		});

		spanStoring.style.width = "100%";
		fieldDiv.setAttribute('ondblclick', '');
		fieldName.innerHTML = '';
		fieldName.appendChild(domElement);

		var fieldEditName = this.searchElement('input', this.fieldEditNameIdPrefix+fieldId);
		fieldEditName.focus();
		fieldEditName.selectionStart = fieldEditName.value.length;
	};

	CrmConfigStatusClass.prototype.openPopupBeforeDeleteField = function(fieldId)
	{
		if(isNaN(parseInt(fieldId)))
		{
			this.deleteField(fieldId);
			return;
		}

		BX.ajax({
			url: this.ajaxUrl,
			method: 'POST',
			dataType: 'json',
			data: {
				'ACTION' : 'CHECK_ENTITY_EXISTENCE',
				'ENTITY_ID': this.entityId,
				'FIELD_ID': fieldId
			},
			onsuccess: BX.delegate(function(result) {
				if (result.ERROR)
				{
					var popup = new BX.PopupWindow({
						titleBar: result.TITLE,
						closeIcon: true,
						autoHide: true,
						closeByEsc: true,
						content: result.ERROR,
						width: 400,
						buttons: [
							new BX.PopupWindowButton({
								text : BX.message('CRM_STATUS_CLOSE_POPUP_REMOVE_ERROR'),
								className : 'popup-window-button popup-window-button-link ' +
									'popup-window-button-link-cancel',
								events : {
									click: function() {
										popup.close();
									}.bind(this)
								}
							})
						]
					});
					popup.show();
				}
				else
				{
					this.deleteField(fieldId);
				}
			}, this)
		});
	};

	CrmConfigStatusClass.prototype.deleteField = function(fieldId)
	{
		var fieldDiv = this.searchElement('div', this.mainDivStorageFieldIdPrefix+fieldId),
			parentNode = fieldDiv.parentNode;

		var fieldHidden = BX.create('input', {
			attrs: {
				type: 'hidden',
				value: fieldId,
				name: 'LIST['+this.entityId+'][REMOVE]['+fieldId+'][FIELD_ID]'
			}
		});

		this.getEntityContent(this.entityId).appendChild(fieldHidden);
		parentNode.removeChild(fieldDiv);
		this.recalculateSort();
	};

	CrmConfigStatusClass.prototype.modalWindow = function(params)
	{
		params = params || {};
		params.title = params.title || false;
		params.bindElement = params.bindElement || null;
		params.overlay = typeof params.overlay == "undefined" ? true : params.overlay;
		params.autoHide = params.autoHide || false;
		params.closeIcon = typeof params.closeIcon == "undefined"? {right: "20px", top: "10px"} : params.closeIcon;
		params.modalId = params.modalId || 'crm' + (Math.random() * (200000 - 100) + 100);
		params.withoutContentWrap = typeof params.withoutContentWrap == "undefined" ? false : params.withoutContentWrap;
		params.contentClassName = params.contentClassName || '';
		params.contentStyle = params.contentStyle || {};
		params.content = params.content || [];
		params.buttons = params.buttons || false;
		params.events = params.events || {};
		params.withoutWindowManager = !!params.withoutWindowManager || false;

		var contentDialogChildren = [];
		if (params.title) {
			contentDialogChildren.push(BX.create('div', {
				props: {
					className: 'bx-crm-popup-title'
				},
				text: params.title
			}));
		}
		if (params.withoutContentWrap) {
			contentDialogChildren = contentDialogChildren.concat(params.content);
		}
		else {
			contentDialogChildren.push(BX.create('div', {
				props: {
					className: 'bx-crm-popup-content ' + params.contentClassName
				},
				style: params.contentStyle,
				children: params.content
			}));
		}
		var buttons = [];
		if (params.buttons) {
			for (var i in params.buttons) {
				if (!params.buttons.hasOwnProperty(i)) {
					continue;
				}
				if (i > 0) {
					buttons.push(BX.create('SPAN', {html: '&nbsp;'}));
				}
				buttons.push(params.buttons[i]);
			}

			contentDialogChildren.push(BX.create('div', {
				props: {
					className: 'bx-crm-popup-buttons'
				},
				children: buttons
			}));
		}

		var contentDialog = BX.create('div', {
			props: {
				className: 'bx-crm-popup-container'
			},
			children: contentDialogChildren
		});

		params.events.onPopupShow = BX.delegate(function () {
			if (buttons.length) {
				firstButtonInModalWindow = buttons[0];
				BX.bind(document, 'keydown', BX.proxy(this._keyPress, this));
			}

			if(params.events.onPopupShow)
				BX.delegate(params.events.onPopupShow, BX.proxy_context);
		}, this);
		var closePopup = params.events.onPopupClose;
		params.events.onPopupClose = BX.delegate(function () {

			firstButtonInModalWindow = null;
			try
			{
				BX.unbind(document, 'keydown', BX.proxy(this._keypress, this));
			}
			catch (e) { }

			if(closePopup)
			{
				BX.delegate(closePopup, BX.proxy_context)();
			}

			if(params.withoutWindowManager)
			{
				delete windowsWithoutManager[params.modalId];
			}

			BX.proxy_context.destroy();
		}, this);

		var modalWindow;
		if(params.withoutWindowManager)
		{
			if(!!windowsWithoutManager[params.modalId])
			{
				return windowsWithoutManager[params.modalId]
			}
			modalWindow = new BX.PopupWindow(params.modalId, params.bindElement, {
				content: contentDialog,
				closeByEsc: true,
				closeIcon: params.closeIcon,
				autoHide: params.autoHide,
				overlay: params.overlay,
				events: params.events,
				buttons: [],
				zIndex : isNaN(params["zIndex"]) ? 0 : params.zIndex
			});
			windowsWithoutManager[params.modalId] = modalWindow;
		}
		else
		{
			modalWindow = BX.PopupWindowManager.create(params.modalId, params.bindElement, {
				content: contentDialog,
				closeByEsc: true,
				closeIcon: params.closeIcon,
				autoHide: params.autoHide,
				overlay: params.overlay,
				events: params.events,
				buttons: [],
				zIndex : isNaN(params["zIndex"]) ? 0 : params.zIndex
			});

		}

		modalWindow.show();

		return modalWindow;
	};

	CrmConfigStatusClass.prototype.saveFieldValue = function(fieldId, input)
	{
		var newFieldName = '', newFieldValue = input.value,
			fieldHiddenNumber = this.searchElement('input', this.fieldHiddenNumberIdPrefix+fieldId),
			fieldName = this.searchElement('span', this.fieldNameIdPrefix+fieldId),
			fieldDiv = this.searchElement('div', this.mainDivStorageFieldIdPrefix+fieldId),
			spanStoring = this.searchElement('span', this.spanStoringNameIdPrefix+fieldId),
			fieldHiddenName = this.searchElement('input', this.fieldHiddenNameIdPrefix+fieldId);

		newFieldName += fieldHiddenNumber.value+'. '+newFieldValue;
		input.onblur = '';

		if(newFieldValue == '')
		{
			if(fieldHiddenNumber.value == 1)
			{
				newFieldValue = this.data[this.entityId][fieldId].NAME_INIT;
			}
			else
			{
				var name = BX.message('CRM_STATUS_NEW');
				if(this.hasSemantics)
				{
					name = BX.Crm.Config.Status.resolveDefaultStageName(
						this.entityId,
						CrmConfigStatusClass.entityInfos,
						name
					);
				}
				newFieldValue = name;
			}

		}

		fieldName.innerHTML = BX.util.htmlspecialchars(newFieldName);
		fieldDiv.setAttribute('ondblclick', 'BX["'+this.jsClass+'"].editField(\''+fieldId+'\');');
		spanStoring.style.width = "";
		fieldHiddenName.value = newFieldValue;

		this.data[this.entityId][fieldId].NAME = newFieldValue;
		if(this.initAmChart)
		{
			this.recalculateSort();
		}
	};

	CrmConfigStatusClass.prototype.searchElement = function(tag, id)
	{
		var element = BX.findChildren(this.getEntityContent(this.entityId),
			{'tag': tag, 'attribute': {'id': id}}, true);
		if(element[0])
		{
			return element[0];
		}
		return null;
	};

	CrmConfigStatusClass.prototype.findStageElement = function(entityId, fieldId)
	{
		var elements = BX.findChildren(
			this.getEntityContent(entityId),
			{'tag': 'div', 'attribute': {'id': this.mainDivStorageFieldIdPrefix+fieldId}},
			true
		);

		return elements && elements[0] ? elements[0] : null;
	};

	CrmConfigStatusClass.prototype.findStageControl = function(entityId, tag, id)
	{
		var elements = BX.findChildren(
			this.getEntityContent(entityId),
			{'tag': tag, 'attribute': {'id': id}},
			true
		);

		return elements && elements[0] ? elements[0] : null;
	};

	CrmConfigStatusClass.prototype.initStageEditorIntegration = function()
	{
		if(
			!BX.Crm.Config
			|| !BX.Crm.Config.Status
			|| !BX.Crm.Config.Status.StageEditorIntegration
		)
		{
			return;
		}

		this.stageEditorIntegration = new BX.Crm.Config.Status.StageEditorIntegration({
			editorFactory: this.createLazyStageEditorFactory(),
			tooltipFactory: CrmConfigStatusClass.LazyStageDescriptionTooltip,
			editLabel: BX.message('CRM_STATUS_EDIT_NAME'),
			getStage: function(entityId, fieldId) {
				return this.data[entityId] ? this.data[entityId][fieldId] : null;
			}.bind(this),
			getStageElement: this.findStageElement.bind(this),
			getStageNameElement: function(entityId, fieldId) {
				return this.findStageControl(entityId, 'span', this.fieldNameIdPrefix+fieldId);
			}.bind(this),
			getEntityTypeId: function(entityId) {
				var entityInfo = CrmConfigStatusClass.entityInfos[entityId] || {};

				return entityInfo.ENTITY_TYPE_ID || 0;
			},
			getEntityTypeName: function(entityId) {
				var entityInfo = CrmConfigStatusClass.entityInfos[entityId] || {};

				return entityInfo.ENTITY_TYPE_NAME || '';
			},
			canDeleteStage: function(entityId, fieldId) {
				var stageElement = this.findStageElement(entityId, fieldId);
				var stage = this.data[entityId] ? this.data[entityId][fieldId] : null;

				return stageElement
					&& stage
					&& stage.SYSTEM !== 'Y'
					&& stageElement.getAttribute('data-stage-can-delete') === 'Y';
			}.bind(this),
			getDeleteBlockReasons: function() {
				return [];
			},
			previewStage: this.previewStageEditorData.bind(this),
			restoreStage: this.restoreStageEditorData.bind(this),
			applyStage: this.applyStageEditorData.bind(this),
			activateStage: this.activateStageForDragging.bind(this),
			deleteStage: this.deleteStageFromEditor.bind(this),
			removeDraft: this.removeStageEditorDraft.bind(this)
		});

		if(this.seed)
		{
			this.bindEntity(this.entityId);
			return;
		}

		for(var i = 0; i < CrmConfigStatusClass.semanticEntityTypes.length; i++)
		{
			var entityId = CrmConfigStatusClass.semanticEntityTypes[i];
			var stages = this.data[entityId] || {};
			for(var fieldId in stages)
			{
				if(stages.hasOwnProperty(fieldId))
				{
					this.stageEditorIntegration.registerStage(entityId, fieldId);
					this.previewStageEditorData(entityId, fieldId, stages[fieldId]);
				}
			}
		}
	};

	CrmConfigStatusClass.prototype.createLazyStageEditorFactory = function()
	{
		return BX.Crm.Config.Status.createLazyStageEditorFactory(function() {
			return BX.Crm.Config.Status.getStageEditorExtension();
		});
	};

	CrmConfigStatusClass.prototype.cancelStageEditor = function()
	{
		if(this.stageEditorIntegration)
		{
			this.stageEditorIntegration.cancelEditing();
		}
	};

	CrmConfigStatusClass.prototype.previewStageEditorData = function(entityId, fieldId, payload)
	{
		var stageElement = this.findStageElement(entityId, fieldId);
		var stage = this.data[entityId] ? this.data[entityId][fieldId] : null;
		if(!stageElement || !stage)
		{
			return;
		}

		var name = typeof payload.name === 'string' ? payload.name : (payload.NAME || '');
		var rawColor = typeof payload.color === 'string'
			? payload.color
			: (typeof payload.COLOR === 'string' ? payload.COLOR : stage.COLOR);
		var fieldName = this.findStageControl(entityId, 'span', this.fieldNameIdPrefix+fieldId);
		var fieldNumber = this.findStageControl(entityId, 'input', this.fieldHiddenNumberIdPrefix+fieldId);
		if(fieldName && fieldNumber)
		{
			fieldName.innerHTML = BX.util.htmlspecialchars(fieldNumber.value+'. '+name);
		}

		var visual = this.resolveStageVisual(rawColor, stage.SEMANTICS, entityId);
		this.applyStageVisual(stageElement, visual);
	};

	CrmConfigStatusClass.prototype.resolveStageVisual = function(color, semantics, entityId)
	{
		return BX.Crm.Config.Status.resolveStageVisual(color, semantics, {
			defaultProcessColor: this.getDefaultColor(entityId),
			defaultSuccessColor: this.defaultFinalSuccessColor,
			defaultFailureColor: this.defaultFinalUnSuccessColor
		});
	};

	CrmConfigStatusClass.prototype.applyStageVisual = function(stageElement, visual)
	{
		stageElement.style.background = visual.backgroundColor;
		stageElement.style.color = visual.textColor;

		// Server markup has no repeated id markers, so parts are found by their base classes.
		var icons = stageElement.querySelectorAll('[data-class^="transaction-stage-phase-icon"]');
		for(var i = 0; i < icons.length; i++)
		{
			icons[i].className = visual.iconClass+' '+icons[i].getAttribute('data-class');
		}

		var phasePanels = stageElement.querySelectorAll(
			'[data-class="transaction-stage-phase-panel"], [data-class="transaction-stage-phase-title"]'
		);
		for(var j = 0; j < phasePanels.length; j++)
		{
			phasePanels[j].className = visual.blockClass+' '+phasePanels[j].getAttribute('data-class');
		}
	};

	CrmConfigStatusClass.prototype.restoreStageEditorData = function(entityId, fieldId, snapshot)
	{
		this.previewStageEditorData(entityId, fieldId, snapshot);
	};

	CrmConfigStatusClass.prototype.activateStageForDragging = function(entityId, fieldId)
	{
		var stageElement = this.findStageElement(entityId, fieldId);
		if(stageElement)
		{
			stageElement.setAttribute('data-stage-editor-draft', 'N');
		}
		if(this.data[entityId] && this.data[entityId][fieldId])
		{
			this.data[entityId][fieldId].IS_DRAFT = false;
		}
	};

	CrmConfigStatusClass.prototype.applyStageEditorData = function(entityId, fieldId, payload)
	{
		var stage = this.data[entityId] ? this.data[entityId][fieldId] : null;
		if(!stage)
		{
			return;
		}

		var name = payload.name || '';
		var description = payload.description || '';
		var color = '#'+String(payload.color || '').replace('#', '');
		var fieldHiddenName = this.findStageControl(entityId, 'input', this.fieldHiddenNameIdPrefix+fieldId);
		var fieldDescription = this.findStageControl(entityId, 'input', 'stage-description-'+fieldId);

		this.previewStageEditorData(entityId, fieldId, payload);
		stage.NAME = name;
		stage.DESCRIPTION = description;
		if(fieldHiddenName)
		{
			fieldHiddenName.value = name;
		}
		if(fieldDescription)
		{
			fieldDescription.value = description;
		}

		var activeEntityId = this.entityId;
		var activeHasSemantics = this.hasSemantics;
		this.entityId = entityId;
		this.hasSemantics = true;
		try
		{
			this.paintElement(color, {
				pWnd: {
					getAttribute: function(attribute) {
						return attribute === 'data-img' ? fieldId : null;
					}
				}
			});
		}
		finally
		{
			this.entityId = activeEntityId;
			this.hasSemantics = activeHasSemantics;
		}
	};

	CrmConfigStatusClass.prototype.removeStageEditorDraft = function(entityId, fieldId)
	{
		var stageElement = this.findStageElement(entityId, fieldId);
		if(stageElement && stageElement.parentNode)
		{
			stageElement.parentNode.removeChild(stageElement);
		}
		if(this.data[entityId])
		{
			delete this.data[entityId][fieldId];
		}

		var activeEntityId = this.entityId;
		var activeHasSemantics = this.hasSemantics;
		this.entityId = entityId;
		this.hasSemantics = true;
		try
		{
			this.recalculateSort();
		}
		finally
		{
			this.entityId = activeEntityId;
			this.hasSemantics = activeHasSemantics;
		}
	};

	CrmConfigStatusClass.prototype.deleteStageFromEditor = function(entityId, fieldId)
	{
		if(isNaN(parseInt(fieldId)))
		{
			this.removeStageEditorDraft(entityId, fieldId);

			return Promise.resolve();
		}

		return new Promise(function(resolve, reject) {
			BX.ajax({
				url: this.ajaxUrl,
				method: 'POST',
				dataType: 'json',
				data: {
					'ACTION': 'CHECK_ENTITY_EXISTENCE',
					'ENTITY_ID': entityId,
					'FIELD_ID': fieldId
				},
				onsuccess: function(result) {
					if(result.ERROR)
					{
						var errorContainer = document.createElement('div');
						errorContainer.innerHTML = result.ERROR;
						reject(errorContainer.textContent || result.ERROR);
						return;
					}

					var activeEntityId = this.entityId;
					var activeHasSemantics = this.hasSemantics;
					this.entityId = entityId;
					this.hasSemantics = true;
					try
					{
						this.deleteField(fieldId);
					}
					catch(error)
					{
						reject(error.message || BX.message('CRM_STATUS_REMOVE_ERROR'));
						return;
					}
					finally
					{
						this.entityId = activeEntityId;
						this.hasSemantics = activeHasSemantics;
					}
					resolve();
				}.bind(this),
				onfailure: function() {
					reject(BX.message('CRM_STATUS_REMOVE_ERROR'));
				}
			});
		}.bind(this));
	};

	CrmConfigStatusClass.prototype.getDefaultColor = function(entityId)
	{
		entityId = entityId || this.entityId;
		var currentColorIndex = -1;
		var values = BX.util.objectSort(Object.values(this.data[entityId] || {}), 'SORT', 'asc');
		for(var i = (values.length - 1); i > 0; i--)
		{
			var color = values[i]['COLOR'];
			var colorIndex = BX.util.array_search(color, this.defaultColors);
			if(colorIndex >= 0)
			{
				currentColorIndex = colorIndex;
				break;
			}
		}

		if(currentColorIndex < 0 || currentColorIndex === (this.defaultColors.length - 1))
		{
			currentColorIndex = 0;
		}
		else
		{
			currentColorIndex++;
		}

		return this.defaultColors[currentColorIndex];
	};

	CrmConfigStatusClass.prototype.addField = function(element)
	{
		var parentNode = element.parentNode;
		var fieldId = 1;
		var	color = this.getDefaultColor();
		var name = BX.message('CRM_STATUS_NEW');
		var semantics = '';
		var categoryId = CrmConfigStatusClass.getCategoryId(this.entityId);

		if(parentNode.id == this.finalStorageFieldIdPrefix+this.entityId)
		{
			color = this.defaultFinalUnSuccessColor;
			this.addCellFinalScale();
			semantics = 'F';
		}
		else
		{
			this.addCellMainScale();
		}

		for (var k in this.data[this.entityId])
		{
			fieldId++;
		}

		if(this.hasSemantics)
		{
			name = BX.Crm.Config.Status.resolveDefaultStageName(
				this.entityId,
				CrmConfigStatusClass.entityInfos,
				name
			);
		}
		else
		{
			color = this.defaultLineColor;
		}

		var id = 'n'+fieldId;
		this.data[this.entityId][id] = {
			ID: id,
			SORT: 10,
			NAME: name,
			ENTITY_ID: this.entityId,
			COLOR: color,
			DESCRIPTION: '',
			SEMANTICS: semantics,
			CATEGORY_ID: categoryId,
			SYSTEM: 'N',
			IS_DRAFT: this.hasSemantics
		};

		parentNode.insertBefore(this.createStructureHtml(id), element);
		this.recalculateSort();
		if(this.hasSemantics && this.stageEditorIntegration)
		{
			this.stageEditorIntegration.openCreate(this.entityId, id);
		}
		else
		{
			this.editField(id);
		}
	};

	CrmConfigStatusClass.prototype.recalculateSort = function()
	{
		var fieldId, parentId, number = 0;

		var structureFields = BX.findChildren(this.getEntityContent(this.entityId),
			{'tag': 'div', 'attribute': {'data-calculate': '1'}}, true);
		if(!structureFields)
		{
			return;
		}

		for(var i = 0; i < structureFields.length; i++)
		{
			fieldId = structureFields[i].getAttribute('id').replace(this.mainDivStorageFieldIdPrefix, '');
			if(fieldId === '')
			{
				continue;
			}
			parentId = structureFields[i].parentNode.id;

			if(parentId == this.extraStorageFieldIdPrefix+this.entityId)
			{
				structureFields[i].setAttribute('data-success', '1');
			}
			else if(parentId == this.finalStorageFieldIdPrefix+this.entityId)
			{
				structureFields[i].setAttribute('data-success', '0');
			}

			number++;
			var sort = number*10;

			var inputFields = BX.findChildren(structureFields[i], {'tag': 'input', 'attribute': {'data-onblur': '1'}}, true);
			if(inputFields.length)
			{
				this.saveFieldValue(fieldId, inputFields[0]);
			}

			structureFields[i].setAttribute('data-sort', ''+sort+'');

			var fieldName = this.searchElement('span', this.fieldNameIdPrefix+fieldId),
				fieldHiddenName = this.searchElement('input', this.fieldHiddenNameIdPrefix+fieldId),
				fieldHiddenNumber = this.searchElement('input', this.fieldHiddenNumberIdPrefix+fieldId),
				fieldSortHidden = this.searchElement('input', this.fieldSortHiddenIdPrefix+fieldId);

			fieldName.innerHTML = BX.util.htmlspecialchars(number+'. '+fieldHiddenName.value);
			fieldHiddenNumber.value = number;
			fieldSortHidden.value = sort;

			this.data[this.entityId][fieldId].SORT = sort;
		}

		if(this.initAmChart && this.hasSemantics)
		{
			var successFields = BX.findChildren(this.getEntityContent(this.entityId),
				{'tag': 'div', 'attribute': {'data-success': '1'}}, true);
			if(successFields)
			{
				this.successFields[this.entityId] = [];
				for(var k = 0; k < successFields.length; k++)
				{
					fieldId = successFields[k].getAttribute('id').replace(this.mainDivStorageFieldIdPrefix, '');
					if(fieldId !== '')
					{
						this.successFields[this.entityId].push(this.data[this.entityId][fieldId]);
					}
				}
			}

			var unSuccessFields = BX.findChildren(this.getEntityContent(this.entityId),
				{'tag': 'div', 'attribute': {'data-success': '0'}}, true);
			if(successFields)
			{
				this.unSuccessFields[this.entityId] = [];
				for(var j = 0; j < unSuccessFields.length; j++)
				{
					fieldId = unSuccessFields[j].getAttribute('id').replace(this.mainDivStorageFieldIdPrefix, '');
					if(fieldId !== '')
					{
						this.unSuccessFields[this.entityId].push(this.data[this.entityId][fieldId]);
					}
				}
			}

			this.refreshEntityCharts(this.entityId);
		}

		this.changeCellScale();
	};

	CrmConfigStatusClass.prototype.changeCellScale = function()
	{
		if(!this.hasSemantics)
		{
			return;
		}

		if(!this.successFields[this.entityId] || !this.unSuccessFields[this.entityId])
		{
			return;
		}

		var scale = BX.findChildren(BX(this.previouslyScaleIdPrefix+this.entityId), {'tag': 'td',
				'attribute': {'data-scale-type': 'main'}}, true),
			scaleNumber = BX.findChildren(BX(this.previouslyScaleNumberIdPrefix+this.entityId), {'tag': 'td',
				'attribute': {'data-scale-type': 'main'}}, true),
			scaleFinalSuccess = BX.findChildren(BX(this.previouslyScaleFinalSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true),
			scaleNumberFinalSuccess = BX.findChildren(BX(this.previouslyScaleNumberFinalSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true);

		var mainCount = this.successFields[this.entityId].length - 1,
			scaleCount = scale.length;

		if(mainCount > scaleCount)
		{
			for(var j = scaleCount; j<mainCount; j++)
			{
				this.addCellMainScale();
			}
			this.changeCellScale();
			return;
		}
		else if(mainCount < scaleCount)
		{
			this.deleteCellMainScale(scaleCount-mainCount);
			this.changeCellScale();
			return;
		}

		var number, color;
		for(var i = 0; i < mainCount; i++)
		{
			if(scale[i] && scaleNumber[i])
			{
				if(this.successFields[this.entityId][i].COLOR)
				{
					color = this.successFields[this.entityId][i].COLOR;
				}
				else
				{
					color = this.getDefaultColor();
				}

				scale[i].style.background = color;
				number = i + 1;
				scaleNumber[i].getElementsByTagName('span')[0].innerHTML = number;
			}
		}

		if(scaleFinalSuccess[0] && scaleNumberFinalSuccess[0])
		{
			if(this.successFields[this.entityId][mainCount].COLOR)
			{
				color = this.successFields[this.entityId][mainCount].COLOR;
			}
			else
			{
				color = this.defaultFinalSuccessColor;
			}
			number++;
			scaleFinalSuccess[0].style.background = color;
			scaleNumberFinalSuccess[0].getElementsByTagName('span')[0].innerHTML = number;
		}

		var scaleFinalUnSuccess = BX.findChildren(BX(this.previouslyScaleFinalUnSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true),
			scaleNumberFinalUnSuccess = BX.findChildren(BX(this.previouslyScaleNumberFinalUnSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true);
		var finalCount = this.unSuccessFields[this.entityId].length,
			scaleFinalUnSuccessCount = scaleFinalUnSuccess.length;

		if(finalCount > scaleFinalUnSuccessCount)
		{
			for(var l = scaleFinalUnSuccessCount; l<finalCount; l++)
			{
				this.addCellFinalScale();
			}
			this.changeCellScale();
			return;
		}
		else if(finalCount < scaleFinalUnSuccessCount)
		{
			this.deleteCellFinalScale(scaleFinalUnSuccessCount-finalCount);
			this.changeCellScale();
			return;
		}
		for(var h = 0; h < finalCount; h++)
		{
			if(scaleFinalUnSuccess[h] && scaleNumberFinalUnSuccess[h])
			{
				if(this.unSuccessFields[this.entityId][h].COLOR)
				{
					color = this.unSuccessFields[this.entityId][h].COLOR;
				}
				else
				{
					color = this.defaultFinalUnSuccessColor;
				}

				scaleFinalUnSuccess[h].style.background = color;
				number++;
				scaleNumberFinalUnSuccess[h].getElementsByTagName('span')[0].innerHTML = number;
			}
		}
	};

	CrmConfigStatusClass.prototype.addCellMainScale = function()
	{
		if(!this.hasSemantics)
		{
			return;
		}

		var scaleNumber = BX.findChildren(BX(this.previouslyScaleNumberIdPrefix+this.entityId), {'tag': 'td',
				'attribute': {'data-scale-type': 'main'}}, true),
			scaleHtml = BX.create('td', {
				attrs: {'data-scale-type': 'main'},
				html: '&nbsp;'
			}),
			scaleNumberHtml = BX.create('td', {
				attrs: {'data-scale-type': 'main'},
				children: [
					BX.create('span', {
						props: {className: 'stage-name'},
						html: scaleNumber.length
					})
				]
			});

		BX(this.previouslyScaleIdPrefix+this.entityId).insertBefore(
			scaleHtml, BX(this.previouslyScaleFinalCellIdPrefix+this.entityId));
		BX(this.previouslyScaleNumberIdPrefix+this.entityId).insertBefore(
			scaleNumberHtml, BX(this.previouslyScaleNumberFinalCellIdPrefix+this.entityId));
	};

	CrmConfigStatusClass.prototype.addCellFinalScale = function()
	{
		if(!this.hasSemantics)
		{
			return;
		}

		var scaleNumber = BX.findChildren(BX(this.previouslyScaleNumberFinalUnSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true),
			scaleHtml = BX.create('td', {
				html: '&nbsp;'
			}),
			scaleNumberHtml = BX.create('td', {
				children: [
					BX.create('span', {
						props: {className: 'stage-name'},
						html: scaleNumber.length
					})
				]
			});

		BX(this.previouslyScaleFinalUnSuccessIdPrefix+this.entityId).appendChild(scaleHtml);
		BX(this.previouslyScaleNumberFinalUnSuccessIdPrefix+this.entityId).appendChild(scaleNumberHtml);
	};

	CrmConfigStatusClass.prototype.deleteCellMainScale = function(quantity)
	{
		if(!this.hasSemantics)
		{
			return;
		}

		var scaleCell = BX.findChildren(BX(this.previouslyScaleIdPrefix+this.entityId),
				{'tag': 'td', 'attribute': {'data-scale-type': 'main'}}, true),
			scaleCellNumber = BX.findChildren(BX(this.previouslyScaleNumberIdPrefix+this.entityId),
				{'tag': 'td', 'attribute': {'data-scale-type': 'main'}}, true);

		for(var k = 0; k < quantity; k++)
		{
			BX(this.previouslyScaleIdPrefix+this.entityId).removeChild(scaleCell[k]);
			BX(this.previouslyScaleNumberIdPrefix+this.entityId).removeChild(scaleCellNumber[k]);
		}

	};

	CrmConfigStatusClass.prototype.deleteCellFinalScale = function(quantity)
	{
		if(!this.hasSemantics)
		{
			return;
		}

		var scaleCell = BX.findChildren(BX(this.previouslyScaleFinalUnSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true),
			scaleCellNumber = BX.findChildren(BX(this.previouslyScaleNumberFinalUnSuccessIdPrefix+this.entityId),
				{'tag': 'td'}, true);

		for(var k = 0; k < quantity; k++)
		{
			BX(this.previouslyScaleFinalUnSuccessIdPrefix+this.entityId).removeChild(scaleCell[k]);
			BX(this.previouslyScaleNumberFinalUnSuccessIdPrefix+this.entityId).removeChild(scaleCellNumber[k]);
		}

	};

	CrmConfigStatusClass.prototype.createStructureHtml = function(fieldId)
	{
		var domElement, fieldObject = this.data[this.entityId][fieldId];

		var iconClass = '', color = this.textColorDark, blockClass='';
		if(this.hasSemantics)
		{
			var visual = this.resolveStageVisual(fieldObject.COLOR, fieldObject.SEMANTICS, this.entityId);
			fieldObject.COLOR = visual.backgroundColor;
			iconClass = visual.iconClass;
			color = visual.textColor;
			blockClass = visual.blockClass;
		}

		domElement = BX.create('div', {
			props: {
				id: this.mainDivStorageFieldIdPrefix+fieldObject.ID,
				className: 'transaction-stage-phase draghandle'
			},
			attrs: {
				ondblclick: 'BX["'+this.jsClass+'"].editField(\''+fieldObject.ID+'\');',
				'data-sort': fieldObject.SORT,
				'data-calculate': 1,
				'data-stage-can-delete': 'Y',
				'data-stage-editor-draft': fieldObject.IS_DRAFT ? 'Y' : 'N',
				'data-space': fieldObject.ID,
				'style': 'background: '+fieldObject.COLOR+'; color:'+color+';'
			},
			children: [
				BX.create('div', {
					props: {
						id: 'phase-panel',
						className: blockClass+' transaction-stage-phase-panel'
					},
					attrs: {
						"data-class": 'transaction-stage-phase-panel'
					},
					children: [
						BX.create('div', {
							props: {className: 'transaction-stage-phase-panel-button ' +
							'transaction-stage-phase-panel-button-close'},
							attrs: {
								onclick: 'BX["'+this.jsClass+'"].openPopupBeforeDeleteField(\''+fieldObject.ID+'\');'
							}
						})
					]
				}),
				BX.create('span', {
					props: {
						id: 'transaction-stage-phase-icon',
						className: iconClass+' transaction-stage-phase-icon transaction-stage-phase-icon-move draggable'
					},
					attrs: {
						"data-class": 'transaction-stage-phase-icon transaction-stage-phase-icon-move draggable'
					},
					children: [
						BX.create('span', {
							props: {className: 'transaction-stage-phase-icon-burger'}
						})
					]
				}),
				BX.create('span', {
					props: {
						id: 'phase-panel',
						className: blockClass+' transaction-stage-phase-title'
					},
					attrs: {
						"data-class": 'transaction-stage-phase-title'
					},
					children: [
						BX.create('span', {
							props: {
									id: this.spanStoringNameIdPrefix+fieldObject.ID,
								className: 'transaction-stage-phase-title-inner'
							},
							children: [
								BX.create('span', {
									props: {
										id: this.fieldNameIdPrefix+fieldObject.ID,
										className: 'transaction-stage-phase-name'
									},
									html: fieldObject.ID+'. '+BX.util.htmlspecialchars(fieldObject.NAME)
								}),
								BX.create('span', {
									props: {className: 'transaction-stage-phase-icon-edit'},
									attrs: {
										onclick: 'BX["'+this.jsClass+'"].editField(\''+fieldObject.ID+'\')'
									}
								})
							]
						})
					]
				}),
				BX.create('input', {
					props: {id: this.fieldHiddenNumberIdPrefix+fieldObject.ID},
					attrs: {type: 'hidden', value: fieldObject.ID}
				}),
				BX.create('input', {
					props: {id: this.fieldSortHiddenIdPrefix+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][SORT]',
						value: fieldObject.SORT
					}
				}),
				BX.create('input', {
					props: {id: this.fieldHiddenNameIdPrefix+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][VALUE]',
						value: BX.util.htmlspecialchars(fieldObject.NAME)
					}
				}),
				BX.create('input', {
					props: {id: 'stage-color-'+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][COLOR]',
						value: fieldObject.COLOR
					}
				}),
				BX.create('input', {
					props: {id: 'stage-description-'+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][DESCRIPTION]',
						value: fieldObject.DESCRIPTION || ''
					}
				}),
				BX.create('input', {
					props: {id: 'stage-status-id-'+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][STATUS_ID]',
						'data-status-id': '1',
						value: this.getNewStatusId()
					}
				}),
				BX.create('input', {
					props: {id: 'stage-semantics-'+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][SEMANTICS]',
						value: fieldObject.SEMANTICS
					}
				}),
				BX.create('input', {
					props: {id: 'stage-categoryId-'+fieldObject.ID},
					attrs: {
						type: 'hidden',
						name: 'LIST['+this.entityId+']['+fieldObject.ID+'][CATEGORY_ID]',
						value: fieldObject.CATEGORY_ID
					}
				})
			]
		});

		return domElement;
	};

	CrmConfigStatusClass.prototype.getNewStatusId = function()
	{
		var newStatusId = 0;
		var listInputStatusId = BX.findChildren(this.getEntityContent(this.entityId),
			{'tag': 'input', 'attribute': {'data-status-id': '1'}}, true);

		if(!listInputStatusId)
			return newStatusId;

		for(var k = 0; k < listInputStatusId.length; k++)
		{
			var parsedInputValue = listInputStatusId[k].value;
			parsedInputValue = parsedInputValue.indexOf(':') > 0 ?
				parsedInputValue.substring(parsedInputValue.indexOf(':') + 1) : parsedInputValue;

			var statusId = parseInt(parsedInputValue);
			if(!isNaN(statusId))
			{
				if(statusId > newStatusId)
				{
					newStatusId = statusId;
				}
			}
		}
		newStatusId = newStatusId + 1;

		return newStatusId;
	};

	CrmConfigStatusClass.prototype.showPlaceToInsert = function(replaceableElement, e)
	{
		if(replaceableElement.className == 'space-to-insert draghandle')
		{
			return;
		}

		var parentElement = replaceableElement.parentNode,
			spaceId = replaceableElement.getAttribute('data-space');

		var dragStartParentElement = this.getDragStartParentElement(), categoryPrefix = null;
		if (dragStartParentElement)
		{
			categoryPrefix = dragStartParentElement.id.replace(this.entityId, "");
		}
		if (categoryPrefix)
		{
			switch (categoryPrefix)
			{
				case "final-storage-":
					if (parentElement.id.indexOf("extra-storage-") !== -1)
					{
						return;
					}
					break;
				case "extra-storage-":
					if (parentElement.id.indexOf("final-storage-") !== -1)
					{
						return;
					}
					break;
			}
		}

		var spaceToInsert = BX.create('div', {
			props: {
				id: 'space-to-insert-'+spaceId,
				className: 'space-to-insert draghandle'
			},
			attrs: {
				"data-place": '1'
			}
		});

		var coords = getCoords(replaceableElement);
		var displacementHeight = e.pageY - coords.top;
		var middleElement = replaceableElement.offsetHeight/2;
		if(displacementHeight > middleElement)
		{
			if(replaceableElement.className == 'transaction-stage-addphase draghandle')
			{
				return;
			}
			this.deleteSpaceToInsert();
			this.insertAfter(spaceToInsert, replaceableElement);
		}
		else
		{
			this.deleteSpaceToInsert();
			parentElement.insertBefore(spaceToInsert, replaceableElement);
		}
	};

	CrmConfigStatusClass.prototype.setDragStartParentElement = function(element)
	{
		this.dragStartParentElement = element;
	};

	CrmConfigStatusClass.prototype.getDragStartParentElement = function()
	{
		return this.dragStartParentElement;
	};

	CrmConfigStatusClass.prototype.putDomElement = function(element, parentElement, beforeElement)
	{
		if(!element || !parentElement || !beforeElement)
		{
			return false;
		}

		var categoryPrefix = parentElement.id.replace(this.entityId, ""),
			dragStartParentElement = this.getDragStartParentElement();
		switch (categoryPrefix)
		{
			case "final-storage-":
				if (dragStartParentElement && dragStartParentElement.id.indexOf("extra-storage-") !== -1)
				{
					return false;
				}
				break;
			case "extra-storage-":
				if (dragStartParentElement && dragStartParentElement.id.indexOf("final-storage-") !== -1)
				{
					return false;
				}
				break;
		}

		parentElement.insertBefore(element, beforeElement);

		return true;
	};

	CrmConfigStatusClass.prototype.deleteSpaceToInsert = function()
	{
		var spacetoinsert = BX.findChildren(BX('crm-container'),
			{'tag': 'div', 'attribute': {'data-place': '1'}}, true);

		if(spacetoinsert)
		{
			for(var i = 0; i < spacetoinsert.length; i++)
			{
				var parentElement = spacetoinsert[i].parentNode;
				parentElement.removeChild(spacetoinsert[i]);
			}
		}
	};

	CrmConfigStatusClass.prototype.insertAfter = function(node, referenceNode)
	{
		if (!node || !referenceNode)
			return;

		var parent = referenceNode.parentNode, nextSibling = referenceNode.nextSibling;

		if (nextSibling && parent)
		{
			parent.insertBefore(node, referenceNode.nextSibling);
		}
		else if(parent)
		{
			parent.appendChild( node );
		}
	};

	CrmConfigStatusClass.prototype.checkChanges = function()
	{
		if(this.checkSubmit)
		{
			return;
		}

		if(this.seed)
		{
			for(var s = 0; s < this.seed.entityOrder.length; s++)
			{
				var state = this.entityStates[this.seed.entityOrder[s]];
				var visitedAndLoaded = state && state.visited && state.status === 'loaded';
				if(visitedAndLoaded && this.hasEntityChanges(this.seed.entityOrder[s]))
				{
					return BX.message('CRM_STATUS_CHECK_CHANGES');
				}
			}

			return;
		}

		var newTotalNumberFields = 0, changes = false;
		for(var k in this.data)
		{
			for(var i in this.data[k])
			{
				newTotalNumberFields++;
				if(this.oldData[k] && this.oldData[k][i])
				{
					changes = changes
						|| parseInt(this.data[k][i].SORT) !== parseInt(this.oldData[k][i].SORT)
						|| this.data[k][i].NAME.toLowerCase() !== this.oldData[k][i].NAME.toLowerCase()
						|| this.data[k][i].COLOR.toLowerCase() !== this.oldData[k][i].COLOR.toLowerCase()
						|| (this.data[k][i].DESCRIPTION || '') !== (this.oldData[k][i].DESCRIPTION || '');
				}
			}
		}
		if(this.totalNumberFields !== newTotalNumberFields || changes)
		{
			return BX.message('CRM_STATUS_CHECK_CHANGES');
		}
	};

	CrmConfigStatusClass.prototype.seedPostControls = function(entityId)
	{
		var controls = [];
		var rows = this.seed.entities[entityId].postRows;
		for(var i = 0; i < rows.length; i++)
		{
			var fields = rows[i].fields;
			for(var field in fields)
			{
				if(fields.hasOwnProperty(field))
				{
					controls.push({
						name: 'LIST['+entityId+']['+rows[i].id+']['+field+']',
						value: fields[field]
					});
				}
			}
		}

		return controls;
	};

	CrmConfigStatusClass.prototype.serializeLoadedEntity = function(entityId)
	{
		var content = this.getEntityContent(entityId);
		if(!content)
		{
			return this.seedPostControls(entityId);
		}

		var prefix = 'LIST['+entityId+'][';
		var controls = content.querySelectorAll('input[name], select[name], textarea[name]');
		var result = [];
		var seen = {};
		for(var i = 0; i < controls.length; i++)
		{
			if(controls[i].name.indexOf(prefix) !== 0
				|| controls[i].name.indexOf(prefix+'][') === 0
				|| seen[controls[i].name])
			{
				continue;
			}
			seen[controls[i].name] = true;
			result.push({name: controls[i].name, value: controls[i].value});
		}

		return result;
	};

	CrmConfigStatusClass.prototype.hasEntityChanges = function(entityId)
	{
		var original = this.seedPostControls(entityId);
		var current = this.serializeLoadedEntity(entityId);
		if(original.length !== current.length)
		{
			return true;
		}

		var originalByName = {};
		for(var i = 0; i < original.length; i++)
		{
			originalByName[original[i].name] = original[i].value;
		}
		for(var j = 0; j < current.length; j++)
		{
			if(!originalByName.hasOwnProperty(current[j].name))
			{
				return true;
			}
			var field = current[j].name.substring(current[j].name.lastIndexOf('[') + 1, current[j].name.length - 1);
			var oldValue = originalByName[current[j].name];
			var newValue = current[j].value;
			if(field === 'SORT')
			{
				if(parseInt(oldValue) !== parseInt(newValue))
				{
					return true;
				}
			}
			else if(field === 'VALUE' || field === 'COLOR')
			{
				if(String(oldValue).toLowerCase() !== String(newValue).toLowerCase())
				{
					return true;
				}
			}
			else if(field === 'DESCRIPTION'
				&& String(oldValue).replace(/\r\n?/g, '\n') !== String(newValue).replace(/\r\n?/g, '\n'))
			{
				return true;
			}
		}

		return false;
	};

	CrmConfigStatusClass.prototype.freezeListForSubmit = function()
	{
		var fragment = document.createDocumentFragment();
		if(!this.seed)
		{
			return fragment;
		}

		this.saving = true;
		var frozen = [];
		for(var i = 0; i < this.seed.entityOrder.length; i++)
		{
			var entityId = this.seed.entityOrder[i];
			var state = this.entityStates[entityId];
			if(state)
			{
				state.generation++;
			}
			if(!this.seed.entities[entityId] || !state || !state.visited)
			{
				continue;
			}
			var controls = state.status === 'loaded'
				? this.serializeLoadedEntity(entityId)
				: this.seedPostControls(entityId);
			for(var controlIndex = 0; controlIndex < controls.length; controlIndex++)
			{
				frozen.push(controls[controlIndex]);
			}
		}

		var form = document.forms.crmStatusForm;
		var existing = form ? form.querySelectorAll('input[name], select[name], textarea[name]') : [];
		for(var j = 0; j < existing.length; j++)
		{
			if(existing[j].name.indexOf('LIST[') === 0)
			{
				existing[j].disabled = true;
			}
		}
		for(var k = 0; k < frozen.length; k++)
		{
			var hidden = document.createElement('input');
			hidden.type = 'hidden';
			hidden.name = frozen[k].name;
			hidden.value = frozen[k].value;
			fragment.appendChild(hidden);
		}

		return fragment;
	};

	CrmConfigStatusClass.prototype.confirmSubmit = function()
	{
		// A repeated POST would add new stages twice, so the form stays submitted until the page reloads.
		if(this.checkSubmit)
		{
			return false;
		}

		if(this.seed && !this.submitContainer)
		{
			this.submitContainer = document.createElement('div');
			this.submitContainer.style.display = 'none';
			this.submitContainer.setAttribute('data-crm-config-status-submit', this.instanceId);
			this.submitContainer.appendChild(this.freezeListForSubmit());
			document.forms.crmStatusForm.appendChild(this.submitContainer);
		}
		this.checkSubmit = true;

		var saveButton = document.forms.crmStatusForm.querySelector('input[type="submit"]');
		if(saveButton)
		{
			saveButton.disabled = true;
		}

		return true;
	};

	/* For fix statuses */
	CrmConfigStatusClass.prototype.fixStatuses = function()
	{
		if(this.requestIsRunning)
		{
			return;
		}
		this.requestIsRunning = true;
		if(this.ajaxUrl === "")
		{
			throw "Error: Service URL is not defined.";
		}
		BX.ajax({
			url: this.ajaxUrl,
			method: "POST",
			dataType: "json",
			data: {
				"ACTION" : "FIX_STATUSES"
			},
			onsuccess: BX.delegate(function(){
				this.requestIsRunning = false;
				window.location.reload(true);
			}, this),
			onfailure: BX.delegate(function(){
				this.requestIsRunning = false;
			}, this)
		});
	};

	CrmConfigStatusClass.prototype.paintElement = function(color, objColorPicker)
	{
		if(!objColorPicker)
		{
			return;
		}

		var fieldId = objColorPicker.pWnd.getAttribute('data-img');
		var fields = BX.findChildren(this.getEntityContent(this.entityId),
			{'tag': 'div', 'attribute': {
				'id': this.mainDivStorageFieldIdPrefix+fieldId
			}}, true);

		if(fields.length)
		{
			var field = this.data[this.entityId][fieldId] || {};
			if(this.hasSemantics)
			{
				var visual = this.resolveStageVisual(color, field.SEMANTICS, this.entityId);
				color = visual.backgroundColor;
			}
			else
			{
				color = this.defaultLineColor;
				visual = this.resolveStageVisual(color, field.SEMANTICS, this.entityId);
			}

			this.applyStageVisual(fields[0], visual);
		}
		else
		{
			return;
		}

		var hiddenInputColor = BX.findChildren(this.getEntityContent(this.entityId),
			{'tag': 'input', 'attribute': {
				'id': 'stage-color-'+fieldId
			}}, true);
		if(hiddenInputColor[0])
		{
			hiddenInputColor[0].value = color;
		}
		this.data[this.entityId][fieldId].COLOR = color;

		this.recalculateSort();
	};

	CrmConfigStatusClass.prototype.initAmCharts = function()
	{
		this.initAmChart = true;
		this.amChartsReadyPromise = new Promise(function(resolve) {
			if(AmCharts.isReady)
			{
				resolve();
				return;
			}
			AmCharts.ready(resolve);
		});

		if(this.seed && this.entityStates[this.entityId])
		{
			this.bindEntity(this.entityId);
			this.markEntityReady(this.entityId, this.entityStates[this.entityId].generation);
		}
		else
		{
			this.renderAmCharts();
		}
	};

	CrmConfigStatusClass.prototype.renderAmCharts = function()
	{
		if(this.hasSemantics)
		{
			return this.ensureEntityCharts(this.entityId);
		}

		return Promise.resolve();
	};

	CrmConfigStatusClass.prototype.createChart = function(elementId, data)
	{
		return AmCharts.makeChart(elementId, {
					"type": "funnel",
					"theme": "none",
					"titleField": "title",
					"valueField": "value",
					"dataProvider": data.dataProvider,
					"colors": data.colors,
					"labelsEnabled": false,
				"marginRight": 35,
				"marginLeft": 35,
				"labelPosition": "center",
				"funnelAlpha": 0.9,
				"startX": 200,
				"neckWidth": "40%",
				"startAlpha": 0,
				"depth3D": 100,
				"angle": 10,
				"outlineAlpha": 1,
				"outlineColor": "#FFFFFF",
				"outlineThickness": 1,
				"neckHeight": "30%",
				"balloonText": "[[title]]",
					"export": {
						"enabled": true
					}
				});
	};

	CrmConfigStatusClass.prototype.getChartData = function(entityId, success)
	{
		var fields = success ? this.successFields[entityId] : this.unSuccessFields[entityId];
		var color = success ? this.getDefaultColor(entityId) : this.defaultFinalUnSuccessColor;
		var dataProvider = [];
		var colors = [];
		fields = fields || [];
		for(var i = 0; i < fields.length; i++)
		{
			if(i == (fields.length -1) && success)
			{
				color = this.defaultFinalSuccessColor;
			}
			dataProvider[i] = {'title': BX.util.htmlspecialchars(fields[i].NAME), 'value': 1};
			if(fields[i].COLOR)
			{
				colors[i] = fields[i].COLOR;
			}
			else
			{
				colors[i] = color;
			}
		}

		return {dataProvider: dataProvider, colors: colors};
	};

	CrmConfigStatusClass.prototype.getDataForAmCharts = function(chartId)
	{
		var successId = this.funnelSuccessIdPrefix+this.entityId;
		var data = this.getChartData(this.entityId, chartId === successId);
		this.dataFunnel = data.dataProvider;
		this.colorFunnel = data.colors;
	};

	CrmConfigStatusClass.prototype.ensureEntityCharts = function(entityId)
	{
		var state = this.entityStates[entityId];
		var entity = this.seed && this.seed.entities ? this.seed.entities[entityId] : null;
		if(!state || !entity || !entity.hasSemantics)
		{
			return Promise.resolve();
		}

		return this.amChartsReadyPromise.then(function() {
			if(state.status !== 'loaded')
			{
				return;
			}
			if(state.successChart && state.failureChart)
			{
				if(typeof state.successChart.validateSize === 'function')
				{
					state.successChart.validateSize();
				}
				if(typeof state.failureChart.validateSize === 'function')
				{
					state.failureChart.validateSize();
				}
				return;
			}

			var successId = this.funnelSuccessIdPrefix+entityId;
			var failureId = this.funnelUnSuccessIdPrefix+entityId;
			if(!BX(successId) || !BX(failureId))
			{
				return;
			}
			state.successChart = this.createChart(successId, this.getChartData(entityId, true));
			state.failureChart = this.createChart(failureId, this.getChartData(entityId, false));
		}.bind(this));
	};

	CrmConfigStatusClass.prototype.refreshEntityCharts = function(entityId)
	{
		var state = this.entityStates[entityId];
		if(!state || !state.successChart || !state.failureChart)
		{
			return;
		}

		var success = this.getChartData(entityId, true);
		var failure = this.getChartData(entityId, false);
		state.successChart.dataProvider = success.dataProvider;
		state.successChart.colors = success.colors;
		state.failureChart.dataProvider = failure.dataProvider;
		state.failureChart.colors = failure.colors;
		if(typeof state.successChart.validateData === 'function')
		{
			state.successChart.validateData();
		}
		if(typeof state.failureChart.validateData === 'function')
		{
			state.failureChart.validateData();
		}
	};

	CrmConfigStatusClass.prototype.showError = function()
	{
		var error = this.getParameterByName('ERROR');
		if(error)
		{
			var content = BX.create('p', {
				props: {className: 'bx-crm-popup-paragraph'},
				html: BX.util.htmlspecialchars(error)
			});
			this.modalWindow({
				modalId: 'bx-crm-popup',
				title: BX.message("CRM_STATUS_REMOVE_ERROR"),
				overlay: false,
				content: [content],
				events : {
					onPopupClose : function() {
						this.destroy();
					}
				},
				buttons: [
					BX.create('a', {
						text : BX.message("CRM_STATUS_CLOSE_POPUP_REMOVE_ERROR"),
						props: {
							className: 'webform-small-button webform-small-button-accept'
						},
						events : {
							click : BX.delegate(function (e) {
								BX.PopupWindowManager.getCurrentPopup().close();
							}, this)
						}
					})
				]
			});
		}
	};

	CrmConfigStatusClass.prototype.getParameterByName = function(name)
	{
		name = name.replace(/[\[]/, "\\[").replace(/[\]]/, "\\]");
		var regex = new RegExp("[\\?&]" + name + "=([^&#]*)"),
			results = regex.exec(location.search);
		return results === null ? "" : decodeURIComponent(results[1].replace(/\+/g, " "));
	};

	CrmConfigStatusClass.prototype.init = function()
	{
		var footer = BX('crm-configs-footer');
		if (!footer)
		{
			return;
		}

		BX.addCustomEvent(footer, 'onFooterChangeState', BX.delegate(function(state)
		{
			if (state)
			{
				BX.removeClass(footer, 'crm-configs-footer');
				BX.addClass(footer, 'webform-buttons-fixed');
			}
			else
			{
				BX.addClass(footer, 'crm-configs-footer');
				BX.removeClass(footer, 'webform-buttons-fixed');
			}
		}, this));

		BX.bind(window, 'scroll', BX.proxy(this.processingFooter, this));

		this.processingFooter();

		if(!this.blockFixed)
		{
			BX.onCustomEvent(this.footer, 'onFooterChangeState', [false]);
		}
	};

	CrmConfigStatusClass.prototype.processingFooter = function()
	{
		if (!this.footer || !this.blockFixed)
		{
			return;
		}

		this.windowSize = BX.GetWindowInnerSize();
		this.scrollPosition = BX.GetWindowScrollPos();
		this.contentPosition = BX.pos(this.getEntityContent(this.entityId));
		this.footerPosition = BX.pos(this.footer);

		this.limit = this.contentPosition.top;
		var scrollBottom = this.scrollPosition.scrollTop + this.windowSize.innerHeight;
		var pos = this.contentPosition.bottom + this.footerPosition.height;

		if(this.limit > 0 && scrollBottom < this.limit)
		{
			this.footerFixed = false;
		}
		else if(!this.footerFixed && scrollBottom < pos)
		{
			this.footerFixed = true;
		}
		else if(this.footerFixed && scrollBottom >= pos)
		{
			this.footerFixed = false;
		}

		BX.onCustomEvent(this.footer, 'onFooterChangeState', [this.footerFixed]);

		var padding = parseInt(BX.style(this.footer, 'paddingLeft'));

		this.footer.style.left = this.contentPosition.left + 'px';
		this.footer.style.width = (this.contentPosition.width - padding*2) + 'px'

	};

	CrmConfigStatusClass.prototype.fixFooter = function(fixButton)
	{
		this.blockFixed = !this.blockFixed;
		if(this.blockFixed)
		{
			BX.userOptions.save('crm', 'crm_config_status', 'fix_footer', 'on');

			BX.addClass(fixButton, 'crm-fixedbtn-pin');
			fixButton.setAttribute('title', BX.message('CRM_STATUS_FOOTER_PIN_OFF'));

			this.processingFooter();
		}
		else
		{
			BX.userOptions.save('crm', 'crm_config_status', 'fix_footer', 'off');

			BX.removeClass(fixButton, 'crm-fixedbtn-pin');
			fixButton.setAttribute('title', BX.message('CRM_STATUS_FOOTER_PIN_ON'));

			BX.onCustomEvent(this.footer, 'onFooterChangeState', [false]);
		}
	};

	CrmConfigStatusClass.semanticEntityTypes = [];
	CrmConfigStatusClass.entityInfos = [];

	CrmConfigStatusClass.hasSemantics = function(entityTypeId)
	{
		var types = this.semanticEntityTypes;
		if(!BX.type.isArray(types))
		{
			return false;
		}

		for(var i = 0, l = types.length; i < l; i++)
		{
			if(types[i] === entityTypeId)
			{
				return true;
			}
		}
		return false;
	};

	CrmConfigStatusClass.getCategoryId = function(entityId)
	{
		var entityInfos = this.entityInfos;
		if(!entityInfos || !entityInfos[entityId])
		{
			return null;
		}

		return entityInfos[entityId]['CATEGORY_ID'] || null;
	};

	CrmConfigStatusClass.LazyStageDescriptionTooltip = function()
	{
		this.tooltip = null;
		this.requestId = 0;
	};
	CrmConfigStatusClass.LazyStageDescriptionTooltip.prototype.show = function(options)
	{
		var requestId = ++this.requestId;
		BX.Crm.Config.Status.getStageDescriptionTooltipExtension().then(function(Tooltip) {
			if(requestId !== this.requestId || !Tooltip)
			{
				return;
			}

			this.tooltip = this.tooltip || new Tooltip();
			this.tooltip.show(options);
		}.bind(this));
	};
	CrmConfigStatusClass.LazyStageDescriptionTooltip.prototype.hide = function()
	{
		this.requestId++;
		if(this.tooltip)
		{
			this.tooltip.hide();
		}
	};

	BX.Crm.Config.Status._stageEditorExtensionPromise = null;
	BX.Crm.Config.Status._stageDescriptionTooltipExtensionPromise = null;
	BX.Crm.Config.Status.getStageEditorExtension = function()
	{
		this._stageEditorExtensionPromise ??= BX.Runtime.loadExtension('crm.stage.editor')
			.then(function(exports) {
				return BX.type.isFunction(exports?.StageEditor?.open) ? exports.StageEditor : null;
			})
			.catch(function() {
				this._stageEditorExtensionPromise = null;

				return null;
			}.bind(this))
		;

		return this._stageEditorExtensionPromise;
	};
	BX.Crm.Config.Status.getStageDescriptionTooltipExtension = function()
	{
		this._stageDescriptionTooltipExtensionPromise ??= BX.Runtime.loadExtension('crm.stage.description-tooltip')
			.then(function(exports) {
				return BX.type.isFunction(exports?.StageDescriptionTooltip) ? exports.StageDescriptionTooltip : null;
			})
			.catch(function() {
				this._stageDescriptionTooltipExtensionPromise = null;

				return null;
			}.bind(this))
		;

		return this._stageDescriptionTooltipExtensionPromise;
	};

	return CrmConfigStatusClass;
})();
