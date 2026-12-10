/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_loader, disk_users, main_polyfill_intersectionobserver, disk_externalLink, main_core_events, main_popup, clipboard, ui_buttons, disk_airMessageBox, ui_ears, ui_navigationpanel, disk_sharingEvents) {
	'use strict';

	let intersectionObserver;
	function observeIntersection(entity, callback) {
		if (!intersectionObserver) {
			intersectionObserver = new IntersectionObserver(function (entries) {
				entries.forEach(entry => {
					if (entry.isIntersecting) {
						intersectionObserver.unobserve(entry.target);
						const observedCallback = entry.target.observedCallback;
						delete entry.target.observedCallback;
						setTimeout(observedCallback);
					}
				});
			}, {
				threshold: 0
			});
		}
		entity.observedCallback = callback;
		intersectionObserver.observe(entity);
	}
	function keepFocusThroughMenuClose(focusFn) {
		const onRestore = event => {
			event.preventDefault();
			document.removeEventListener('a11y:restore-focus', onRestore, true);
		};
		document.addEventListener('a11y:restore-focus', onRestore, true);
		setTimeout(() => {
			document.removeEventListener('a11y:restore-focus', onRestore, true);
		}, 2000);
		setTimeout(focusFn, 0);
	}

	// every failed cell asks for the same text, and an assertive announcement breaks the current one
	let lastAnnouncement = null;

	// ui.a11y is reached through its namespace: a static import would bind an extension the cells of
	// this bundle have to stay loadable without
	function announceAssertively(message) {
		if (message === lastAnnouncement) {
			return;
		}
		lastAnnouncement = message;
		BX.UI?.Accessibility?.LiveAnnouncer?.announce(message, 'assertive');
	}
	function forgetAnnouncement() {
		lastAnnouncement = null;
	}

	class BackendInner {
		static idsForShared = {};
		static idsForExternalLinks = {};
		static sendForInfo = main_core.Runtime.debounce(function () {
			const requestData = {
				'shared': BackendInner.idsForShared,
				'externalLink': BackendInner.idsForExternalLinks
			};
			BackendInner.idsForShared = {};
			BackendInner.idsForExternalLinks = {};
			const request = {};
			for (let action in requestData) {
				if (requestData.hasOwnProperty(action)) {
					for (let id in requestData[action]) {
						if (requestData[action].hasOwnProperty(id)) {
							request[id] = request[id] || [];
							request[id].push(action);
						}
					}
				}
			}
			main_core.ajax.runComponentAction(Backend.component, 'getInfo', {
				mode: 'ajax',
				data: {
					trackedObjectIds: request
				}
			}).then(({
				data
			}) => {
				for (let action in requestData) {
					if (requestData.hasOwnProperty(action)) {
						for (let id in requestData[action]) {
							if (requestData[action].hasOwnProperty(id)) {
								requestData[action][id][0]({
									data: data[id][action]
								});
							}
						}
					}
				}
			}).catch(({
				errors
			}) => {
				for (let action in requestData) {
					if (requestData.hasOwnProperty(action)) {
						for (let id in requestData[action]) {
							if (requestData[action].hasOwnProperty(id)) {
								requestData[action][id][1]({
									errors
								});
							}
						}
					}
				}
			});
		}, 500);
	}
	class Backend {
		static component = 'bitrix:disk.documents';
		static getShared(id) {
			return new Promise((resolve, reject) => {
				BackendInner.idsForShared[id] = [resolve, reject];
				BackendInner.sendForInfo();
			});
		}
		static getExternalLink(id) {
			return new Promise((resolve, reject) => {
				BackendInner.idsForExternalLinks[id] = [resolve, reject];
				BackendInner.sendForInfo();
			});
		}
		static getMenuActions(id, analytics = null) {
			const data = {
				trackedObjectId: id
			};
			if (analytics !== null) {
				data.analytics = analytics;
			}
			return main_core.ajax.runComponentAction(Backend.component, 'getMenuActions', {
				mode: 'ajax',
				data,
				analyticsLabel: Backend.component + '.gridMenuActions'
			});
		}
		static getMenuOpenAction(id) {
			return main_core.ajax.runComponentAction(Backend.component, 'getMenuOpenAction', {
				mode: 'ajax',
				data: {
					trackedObjectId: id
				},
				analyticsLabel: Backend.component + '.gridMenuOpenAction'
			});
		}
		static renameAction(id, newName) {
			return main_core.ajax.runAction('disk.api.trackedObject.rename', {
				data: {
					objectId: id,
					newName: newName
				}
			});
		}
		static copyToMeAction(id) {
			return main_core.ajax.runComponentAction(Backend.component, 'copyToMe', {
				mode: 'ajax',
				data: {
					trackedObjectId: id
				},
				analyticsLabel: Backend.component + '.copyToMe'
			});
		}
	}

	class Sharing {
		constructor(id, node) {
			this.id = id;
			this.node = node;
			this.init();
			this.observe();
		}
		init() {
			this.actionName = 'getShared';
		}
		observe() {
			observeIntersection(this.node, () => {
				this.showLoading();
				Backend[this.actionName](this.id).then(({
					data
				}) => {
					this.hideLoading();
					this.renderData(data);
					this.node.removeAttribute('aria-busy');
					forgetAnnouncement();
				}, ({
					errors
				}) => {
					this.hideLoading();
					this.renderError(errors);
					this.node.removeAttribute('aria-busy');
				});
			});
		}
		renderError(errors) {
			const lines = [main_core.Loc.getMessage('DISK_DOCUMENTS_CELL_LOAD_ERROR')];
			(errors || []).forEach(error => {
				if (error && error.message) {
					lines.push(error.message);
				}
			});

			// server messages go in as text: the cell must never render markup coming from the answer,
			// and a line of its own keeps the messages apart without a style of the cell
			this.node.textContent = '';
			lines.forEach(line => {
				const lineNode = document.createElement('div');
				lineNode.textContent = line;
				this.node.appendChild(lineNode);
			});
			announceAssertively(lines.join(' '));
		}
		showLoading() {
			this.loader = this.loader || new main_loader.Loader({
				target: this.node,
				mode: 'inline',
				size: 20
			});
			this.loader.show();
			this.node.dataset.bxLoading = 'Y';
		}
		hideLoading() {
			delete this.node.dataset.bxLoading;
			this.loader.hide();
		}
		renderData(data) {
			this.node.innerHTML = '';
			const res = new disk_users.Users(data, null, {
				placeInGrid: true
			});
			this.node.appendChild(res.getContainer());
		}
	}

	class DocumentsExternalLinkForTrackedObject extends disk_externalLink.ExternalLinkForTrackedObject {
		openSettingsPopup() {
			const supportsSharingAccessPopup = this.data?.supportsSharingAccessPopup === true;
			if (!supportsSharingAccessPopup) {
				return this.constructor.showPopup(this.objectId, this.data);
			}
			return super.openSettingsPopup();
		}
	}
	class ExternalLink extends Sharing {
		init() {
			this.actionName = 'getExternalLink';
		}
		showLoading() {}
		hideLoading() {}
		renderData(data) {
			this.node.innerHTML = '';
			const res = new DocumentsExternalLinkForTrackedObject(this.id, data);
			this.node.appendChild(res.getContainer());
		}
	}

	class CommonGrid {
		/**
		 * @type {BX.TileGrid.Grid|BX.Main.grid}
		 */
		gridInstance = null;
		constructor(options) {
			this.gridInstance = options.gridInstance;
		}
		getId() {
			return this.gridInstance.getId();
		}
		isGrid() {
			return !this.isTile();
		}
		isTile() {
			return BX.TileGrid.Grid && this.gridInstance instanceof BX.TileGrid.Grid;
		}
		getContainer() {
			return this.gridInstance.getContainer();
		}
		fade() {
			if (this.isGrid()) {
				this.gridInstance.tableFade();
			} else {
				this.gridInstance.setFadeContainer();
				this.gridInstance.getLoader();
				this.gridInstance.showLoader();
			}
		}
		unFade() {
			if (this.isGrid()) {
				this.gridInstance.tableUnfade();
			} else {
				this.gridInstance.getLoader().hide();
				this.gridInstance.unSetFadeContainer();
			}
		}
		getActionKey() {
			return 'action_button_' + this.gridInstance.getId();
		}
		getSelectedIds() {
			if (this.isGrid()) {
				return this.gridInstance.getRows().getSelectedIds();
			} else {
				return this.gridInstance.getSelectedItems().map(function (item) {
					return item.getId();
				});
			}
		}
		getIds() {
			if (this.isGrid()) {
				return this.gridInstance.getRows().getBodyChild().map(function (row) {
					return row.getId();
				});
			} else {
				return this.gridInstance.items.map(function (item) {
					return item.id;
				});
			}
		}
		countItems() {
			if (this.isGrid()) {
				return this.gridInstance.getRows().getBodyChild().length;
			} else {
				return this.gridInstance.countItems();
			}
		}
		reload(url, data) {
			data = data || {};
			if (this.isGrid()) {
				var promise = new BX.Promise();
				this.gridInstance.reloadTable("POST", data, function () {
					promise.fulfill();
				}, url);
				return promise;
			} else {
				return this.gridInstance.reload(url, data);
			}
		}
		getActionsMenu(itemId) {
			if (this.isGrid()) {
				return this.gridInstance.getRows().getById(itemId).getActionsMenu();
			} else {
				var item = this.gridInstance.getItem(itemId);
				if (item) {
					return item.getActionsMenu();
				}
			}
		}
		getItemById(id) {
			if (this.isGrid()) {
				return this.gridInstance.getRows().getById(id);
			} else {
				return this.gridInstance.getItem(id);
			}
		}
		scrollTo(id) {
			var contentNode;
			if (this.isGrid()) {
				var row = this.gridInstance.getRows().getById(id);
				if (row && row.node) {
					contentNode = row.node;
				}
			} else {
				this.gridInstance.getItem(id);
				if (row && row.node) {
					contentNode = row.getContainer();
				}
			}
			if (contentNode) {
				new BX.easing({
					duration: 500,
					start: {
						scroll: window.pageYOffset || document.documentElement.scrollTop
					},
					finish: {
						scroll: BX.pos(contentNode).top
					},
					transition: BX.easing.makeEaseOut(BX.easing.transitions.quart),
					step: function (state) {
						window.scrollTo(0, state.scroll);
					}
				}).animate();
			}
		}
		getActionById(id, menuItemId) {
			var item = this.getItemById(id);
			if (item) {
				var actions = item.getActions();
				for (var i = 0; i < actions.length; i++) {
					if (actions[i].id && actions[i].id === menuItemId) {
						return actions[i];
					}
				}
			}
			return null;
		}
		removeItemById(itemId) {
			BX.fireEvent(document.body, 'click');
			if (this.isGrid()) {
				this.gridInstance.removeRow(itemId);
			} else {
				var item = this.gridInstance.getItem(itemId);
				if (item) {
					//todo here we have to remove item from server
					this.gridInstance.removeItem(item);
				}
			}
		}
		selectItemById(itemId) {
			var item;
			if (this.isGrid()) {
				item = this.gridInstance.getRows().getById(itemId);
				if (item) {
					item.select();
				}
			} else {
				item = this.gridInstance.getItem(itemId);
				if (item) {
					this.gridInstance.selectItem(item);
				}
			}
		}
		removeSelected() {
			if (this.isGrid()) {
				this.gridInstance.removeSelected();
			}
		}
		sortByColumn(column) {
			this.gridInstance.sortByColumn(column);
		}
	}

	class Options {
		static gridId = 'diskDocumentsGrid'; // $arParams['GRID_ID']
		static filterId = 'diskDocumentsFilter'; // $arParams['GRID_ID']
		static editableExt = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'xodt', 'flp', 'board'];
		static getGridId() {
			return Options.gridId;
		}
		static getCommonGrid() {
			let gridInstance;
			const gridId = this.getGridId();
			if (main_core.Reflection.getClass('BX.Main.gridManager') && BX.Main.gridManager.getInstanceById(gridId)) {
				gridInstance = BX.Main.gridManager.getInstanceById(gridId);
			} else if (main_core.Reflection.getClass('BX.Main.tileGridManager') && BX.Main.tileGridManager.getInstanceById(gridId)) {
				gridInstance = BX.Main.tileGridManager.getInstanceById(gridId);
			}
			return new CommonGrid({
				gridInstance: gridInstance
			});
		}
		static setGridId(gridId) {
			Options.gridId = gridId;
		}
		static getFilterId() {
			return Options.filterId;
		}
		static setFilterId(filterId) {
			Options.filterId = filterId;
		}
		static getEditableExt() {
			return Options.editableExt;
		}
		static setEditableExt(extensions) {
			Options.editableExt = extensions;
		}
		static setViewList() {
			BX.userOptions.save('disk', 'documents', 'viewMode', 'list');
			BX.userOptions.save('disk', 'documents', 'viewSize', '');
			window.location.reload();
		}
		static setViewSmallTile() {
			BX.userOptions.save('disk', 'documents', 'viewMode', 'tile');
			BX.userOptions.save('disk', 'documents', 'viewSize', 'm');
			window.location.reload();
		}
		static setViewBigTile() {
			BX.userOptions.save('disk', 'documents', 'viewMode', 'tile');
			BX.userOptions.save('disk', 'documents', 'viewSize', 'xl');
			window.location.reload();
		}
	}

	class Toolbar {
		static documentHandlers = [];
		static reloadGridAndFocus(rowId) {
			const commonGrid = Options.getCommonGrid();
			commonGrid.reload();
		}
		static runCreating(documentType, service, nodeToBind, nodeName, analytics = '') {
			analytics = JSON.parse(analytics);
			if (BX.message('disk_restriction')) {
				// this.blockFeatures();
				return;
			}
			if (service === 'l' && BX.Disk.Document.Local.Instance.isEnabled()) {
				BX.Disk.Document.Local.Instance.createFile({
					type: documentType
				}).then(response => {
					this.reloadGridAndFocus(response.object.id);
				});
				return;
			}
			let targetNode = null;
			if (BX.Disk.isOfficeEditorCode(service) && nodeToBind !== null) {
				targetNode = [...nodeToBind.children].find(el => el.textContent.trim() === nodeName);
			}
			const byUnifiedLink = this.documentHandlers.some(handler => handler.supportsUnifiedLink && handler.code === service);
			const localAnalytics = {
				...(analytics || {}),
				c_sub_section: 'new_element'
			};
			const createProcess = new BX.Disk.Document.CreateProcess({
				typeFile: documentType,
				serviceCode: service,
				byUnifiedLink,
				triggerNode: targetNode ?? nodeToBind,
				onAfterSave: response => {
					if (response.status === 'success') {
						this.reloadGridAndFocus(response.object.id);
					}
				},
				onAfterCreateFile: response => {
					if (response.status === 'success') {
						this.reloadGridAndFocus(response.data.id);
					}
				},
				analytics: localAnalytics
			});
			createProcess.start();
		}
		static resolveServiceCode(service) {
			if (!service) {
				service = BX.Disk.getDocumentService();
			}
			if (service) {
				return service;
			}
			if (BX.Disk.isAvailableOfficeEditor()) {
				return 'onlyoffice';
			}
			BX.Disk.InformationPopups.openWindowForSelectDocumentService({});
			return null;
		}
		static createBoard(analyticsElement = null) {
			const newTab = window.open('', '_blank');
			BX.Disk.BoardCreate.createBoard({
				newTab,
				analyticsElement,
				onSuccess: () => {
					const manager = BX.Main.gridManager || BX.Main.tileGridManager;
					const grid = manager.getById('diskDocumentsGrid')?.instance;
					if (grid) {
						grid.reload();
					}
				}
			});
		}

		/**
		 * The only way to the file dialog: the hover of the box and the activation of the button both come
		 * here, so the overlay of disk.file.upload is marked the same way whichever path was taken.
		 *
		 * Neither the overlay nor the file input belong to this template - they are created by
		 * disk.file.upload, and the order the components initialize in is not ours to rely on.
		 */
		static openLocalUpload(box, fromKeyboard = false) {
			BX.onCustomEvent(window, 'onDiskUploadPopupShow', [box]);

			// the overlay carries a title of its own and would be read out as a second button
			box.querySelector('label')?.setAttribute('aria-hidden', 'true');
			if (!fromKeyboard) {
				return;
			}

			// synchronous: the browser opens the file dialog only in answer to an action of the user
			document.getElementById('inputContainerDiskDocuments')?.click();
		}
		static createDocx(service, element, nodeName, analytics) {
			const code = this.resolveServiceCode(service);
			if (code) {
				const nodeToBind = this.resolveNodeToBind(element);
				this.runCreating('docx', code, nodeToBind, nodeName, analytics);
			}
		}
		static createXlsx(service, element, nodeName, analytics) {
			const code = this.resolveServiceCode(service);
			if (code) {
				const nodeToBind = this.resolveNodeToBind(element);
				this.runCreating('xlsx', code, nodeToBind, nodeName, analytics);
			}
		}
		static createPptx(service, element, nodeName, analytics) {
			const code = this.resolveServiceCode(service);
			if (code) {
				const nodeToBind = this.resolveNodeToBind(element);
				this.runCreating('pptx', code, nodeToBind, nodeName, analytics);
			}
		}
		static createByDefault(service) {
			console.log('createByDefault:', service);
			console.log('try to upload just for the test');
		}

		/**
		 * Returns a DOM element to bind boost widget
		 * @param element
		 * @returns {*|null}
		 */
		static resolveNodeToBind(element) {
			if (main_core.Type.isElementNode(element))
				// clicked on card button
				{
					return element.querySelector('.disk-documents-control-panel-card-btn') ?? null;
				}
			if (main_core.Type.isElementNode(element?.itemsContainer))
				// clicked on menu item
				{
					return element.itemsContainer;
				}
			return null;
		}
	}

	class Item extends main_core_events.EventEmitter {
		data = {};
		constructor(trackedObjectId, itemData) {
			super();
			this.setEventNamespace('Disk:Documents:');
			this.trackedObjectId = trackedObjectId;
			this.data = Object.assign({}, itemData);
			this.data['className'] = (this.data['className'] || '') + ' disk-folder-list-context-menu-item';
			if (this.data['id']) {
				this.data['dataset'] = Object.assign({
					testid: `disk-documents-action-${this.data['id']}`
				}, this.data['dataset']);
			}
			if (!this.data['text'] && this.data.id !== 'bitrixgpt') {
				this.data['text'] = this.data['id'];
			}
			this.objectId = this.data['objectId'];
			delete this.data['objectId'];
		}
		getData(key) {
			if (key) {
				return this.data[key];
			}
			return this.data;
		}
		showError(errors) {
			console.log('errors: ', errors);
		}
		addPopupMenuItem(popupMenu, beforeItemId = null) {
			this.popupMenuItem = popupMenu.addMenuItem(this.data, beforeItemId);
		}
		showLoad() {
			if (this.popupMenuItem) {
				this.loader = this.loader || new main_loader.Loader({
					target: this.popupMenuItem.getContainer(),
					size: 32
				});
				this.loader.show();
			}
		}
		hideLoad() {
			if (this.loader) {
				this.loader.hide();
			}
		}
		static detect(itemData) {
			return true;
		}
	}

	class ItemCopyToMe extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			if (!this.data['onclick']) {
				this.data['onclick'] = this.copyToMe.bind(this);
			}
		}
		copyToMe() {
			Backend.copyToMeAction(this.trackedObjectId).then(response => {
				if (response.status === 'success') {
					const commonGrid = Options.getCommonGrid();
					commonGrid.reload();
				} else if (response.status === 'error') {
					this.showError(response.errors);
				}
			});
		}
		static detect(itemData) {
			return itemData['id'] === 'copyToMe';
		}
	}

	class ItemHistory extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			this.object = {
				id: itemData.dataset.objectId,
				fileHistoryUrl: itemData.dataset.fileHistoryUrl,
				name: itemData.dataset.objectName,
				blockedByFeature: itemData.dataset.blockedByFeature
			};
			this.data.onclick = this.handleClick.bind(this);
		}
		handleClick() {
			this.emit('close');
			if (this.object.blockedByFeature) {
				top.BX.UI.InfoHelper.show('limit_office_version_storage');
				return;
			}
			const fileHistoryUrl = this.object.fileHistoryUrl;
			BX.SidePanel.Instance.open(fileHistoryUrl, {
				cacheable: false,
				allowChangeHistory: false
			});
		}
		static detect(itemData) {
			return itemData.id === 'history';
		}
	}

	class ItemOpen extends Item {
		constructor(objectId, itemData) {
			super(objectId, itemData);
			this.data['dataset'] = this.data['dataset'] || {};
			this.data['dataset']['preventCloseContextMenu'] = true;
			this.data['onclick'] = function () {
				if (this.data['href']) {
					return this.open();
				}
				this.showLoad();
				Backend.getMenuOpenAction(this.objectId).then(({
					data
				}) => {
					this.hideLoad();
					this.data['href'] = data;
					this.open();
				}).catch(({
					errors
				}) => {
					this.hideLoad();
					this.showError(errors);
				});
			}.bind(this);
		}
		open() {
			if (main_core.Type.isStringFilled(this.data['href'])) {
				if (!this.data['target']) {
					BX.SidePanel.Instance.open(this.data['href']);
				}
				this.emit('close');
			} else {
				this.showError([{
					text: 'Empty href'
				}]);
			}
		}
		static detect(itemData) {
			return itemData['id'] === 'open';
		}
	}

	class ItemShareSection extends Item {
		constructor(objectId, itemData) {
			super(objectId, itemData);
			this.data['dataset'] = this.data['dataset'] || {};
			this.data['dataset']['preventCloseContextMenu'] = true;
			this.data.dataset.testid = 'disk-documents-menu-share-section';
		}
		static detect(itemData) {
			return itemData['id'] === 'share-section';
		}
	}

	class ItemInternalLink extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			this.data['className'] += ' disk-documents-grid-actions-copy-internal-link';
			this.data['html'] = [this.data.text, '<span class="disk-documents-grid-actions-copy-internal-link-icon">' + '<span class="disk-documents-grid-actions-copy-internal-link-icon-inner">' + '</span>' + '</span>'].join('');
			delete this.data['text'];
			this.data['dataset'] = this.data['dataset'] || {};
			this.data['dataset']['preventCloseContextMenu'] = true;
			this.data['onclick'] = function (event, menuItem) {
				const target = menuItem.getLayout().item;
				target.classList.add('menu-popup-item-accept', 'disk-folder-list-context-menu-item-accept-animate');
				target.style.minWidth = target.offsetWidth + 'px';
				const textNode = target.querySelector('.menu-popup-item-text');
				if (textNode) {
					textNode.textContent = this.data['dataset']['textCopied'];
				}
				BX.clipboard.copy(this.data['dataset']['internalLink']);
			}.bind(this);
		}
		static detect(itemData) {
			return itemData['id'] === 'internalLink';
		}
	}

	class ItemExternalLink extends Item {
		constructor(objectId, itemData) {
			super(objectId, itemData);
			const shouldBlockFeature = itemData['dataset']['shouldBlockFeature'];
			const blocker = itemData['dataset']['blocker'];
			this.data['onclick'] = function () {
				this.emit('close');
				if (shouldBlockFeature && blocker) {
					eval(blocker);
					return;
				}
				disk_externalLink.ExternalLinkForTrackedObject.showPopup(this.trackedObjectId);
			}.bind(this);
		}
		static detect(itemData) {
			return itemData['id'] === 'externalLink';
		}
	}

	class ItemRename extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			if (!this.data['onclick']) {
				this.data['onclick'] = this.rename.bind(this);
			}
		}
		rename() {
			const grid = BX.Main.gridManager.getInstanceById(Options.getGridId());
			const row = grid.getRows().getById(this.trackedObjectId);
			row.edit();
			const editorContainer = BX.Grid.Utils.getByClass(row.getNode(), 'main-grid-editor-container', true);
			const input = editorContainer.querySelector('input');
			if (input) {
				const onBlur = function (event) {
					onBeforeSend(event);
				}.bind(this);
				const onBeforeSend = event => {
					event.stopPropagation();
					event.preventDefault();
					const fullName = input.value;
					Backend.renameAction(this.trackedObjectId, fullName).then(({
						data: {
							object: {
								name
							}
						}
					}) => {
						if (fullName !== name) {
							row.getNode().querySelector('#disk_obj_' + this.trackedObjectId).innerHTML = main_core.Text.encode(name);
							row.editData['NAME'] = name;
						}
					});
					input.removeEventListener('blur', onBlur);
					row.getNode().querySelector('#disk_obj_' + this.trackedObjectId).innerHTML = main_core.Text.encode(fullName);
					row.editData['NAME'] = fullName;
					row.editCancel();
				};
				input.addEventListener('keydown', function (event) {
					if (event.key === 'Enter') {
						onBeforeSend(event);
					} else if (event.key === 'Escape') {
						input.removeEventListener('blur', onBlur);
						row.editCancel();
					}
				}.bind(this));
				input.addEventListener('blur', onBlur);
				keepFocusThroughMenuClose(() => {
					BX.focus(input);
					const extensionPosition = input.value.lastIndexOf('.');
					const selectionEnd = extensionPosition > 0 ? extensionPosition : input.value.length;
					input.setSelectionRange(0, selectionEnd);
				});
			}
		}
		static detect(itemData) {
			return itemData['id'] === 'rename';
		}
	}

	class ItemSharing extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			const dataset = itemData.dataset || {};
			const objectId = dataset.objectId;
			const objectName = dataset.objectName;
			const mode = dataset.type;
			const uniqueCode = dataset.uniqueCode;
			const supportsSharingAccessPopup = dataset.supportsSharingAccessPopup === 'true';
			this.data.dataset = {
				...dataset,
				testid: 'disk-documents-menu-sharing'
			};
			this.data['onclick'] = () => {
				this.emit('close');
				if (!supportsSharingAccessPopup) {
					BX.Runtime.loadExtension('disk.sharing-members-popup').then(({
						SharingMembersPopup
					}) => {
						const popup = new SharingMembersPopup();
						popup.open({
							objectId: Number(objectId),
							objectName,
							mode
						});
					});
					return;
				}
				BX.Runtime.loadExtension('disk.sharing-access-popup').then(({
					SharingPopupDialog
				}) => {
					const popup = new SharingPopupDialog();
					popup.open({
						objectId: Number(objectId),
						uniqueCode
					});
				});
			};
		}
		static detect(itemData) {
			return itemData['id'] === 'sharing';
		}
	}

	class ItemDelete extends Item {
		constructor(trackedObjectId, itemData) {
			super(trackedObjectId, itemData);
			this.object = {
				id: itemData['dataset']['objectId'],
				name: itemData['dataset']['objectName'],
				isLink: itemData.dataset.isLink === true
			};
			this.data['onclick'] = this.handleClick.bind(this);
		}
		handleClick() {
			this.emit('close');
			const phrases = this.getConfirmPhrases();
			disk_airMessageBox.showAirMessageBox({
				title: phrases.title,
				message: disk_airMessageBox.formatFileName(phrases.message, this.object.name),
				className: 'disk-air-message-box-equal-buttons',
				buttonsFactory: messageBox => {
					const cancelButton = messageBox.getCancelButton({
						style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT
					});
					return [new ui_buttons.Button({
						text: phrases.okButton,
						useAirDesign: true,
						style: ui_buttons.AirButtonStyle.FILLED,
						onclick: button => {
							button.setWaiting(true);
							this.deleteObject(messageBox, button);
						}
					}), cancelButton];
				}
			});
		}

		// a link is removed without the trash, so its confirmation must not mention the trash
		getConfirmPhrases() {
			if (this.object.isLink) {
				return {
					title: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_TITLE'),
					message: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_MESSAGE'),
					okButton: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_OK_BUTTON')
				};
			}
			return {
				title: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_TITLE'),
				message: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_MESSAGE'),
				okButton: main_core.Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_OK_BUTTON')
			};
		}

		// BX.Promise does not pass fulfillment down the chain, so the outcome is handled in a single then().
		deleteObject(messageBox, button) {
			return main_core.ajax.runAction('disk.api.commonActions.markDeleted', {
				analyticsLabel: 'folder.list.dd',
				data: {
					objectId: this.object.id
				}
			}).then(() => {
				messageBox.close();
				Options.getCommonGrid().removeItemById(this.trackedObjectId);
			}, () => {
				button.setWaiting(false);
			});
		}
		static detect(itemData) {
			return itemData['id'] === 'delete';
		}
	}

	const BITRIXGPT_ITEM_ID = 'bitrixgpt';
	// The item stands right above Delete, or last when the menu has no Delete.
	const DELETE_ITEM_ID = 'delete';

	class ItemBitrixGpt extends Item
	{
		#watchedMenus = new WeakSet();

		static detect(itemData)
		{
			return itemData.id === BITRIXGPT_ITEM_ID;
		}

		async addPopupMenuItem(popupMenu)
		{
			this.#offerOnEveryShow(popupMenu);
			await this.#offer(popupMenu);
		}

		// A look that failed to load, or loaded after the menu had closed, is tried again on the next show.
		#offerOnEveryShow(popupMenu)
		{
			if (this.#watchedMenus.has(popupMenu))
			{
				return;
			}

			this.#watchedMenus.add(popupMenu);
			popupMenu.subscribe('onShow', () => {
				this.#offer(popupMenu);
			});
		}

		async #offer(popupMenu)
		{
			if (popupMenu.getMenuItem(BITRIXGPT_ITEM_ID))
			{
				return;
			}

			try
			{
				// Only the look and the click handler: the chat itself is prepared by the click.
				const { fileChatCoordinator, applyFileChatMenuItemLook } = await main_core.Runtime.loadExtension('disk.aiassistant');
				// The item goes only to a menu still on screen: it may close or be dropped meanwhile.
				if (!popupMenu.getPopupWindow().isShown())
				{
					return;
				}

				applyFileChatMenuItemLook(this.data);
				this.data.onclick = () => {
					// The coordinator prepares the chat and shows its error itself, and only this click asks for it.
					fileChatCoordinator.open({
						entryPoint: 'disk.file-chat',
						fileId: this.data.fileId,
						surface: 'disk.documents',
					}).catch(() => {});
				};
				super.addPopupMenuItem(popupMenu, DELETE_ITEM_ID);
			}
			catch
			{
				// The menu is being opened, nobody has asked for BitrixGPT yet: it goes without the item.
			}
		}
	}

	const itemMappings = [ItemOpen, ItemShareSection, ItemSharing, ItemInternalLink, ItemExternalLink, ItemHistory, ItemRename, ItemDelete, ItemCopyToMe, ItemBitrixGpt];
	function getMenuItem(trackedObjectId, itemData) {
		let itemClassName = Item;
		itemMappings.forEach(itemClass => {
			if (itemClass.detect(itemData)) {
				itemClassName = itemClass;
			}
		});
		return new itemClassName(trackedObjectId, itemData);
	}

	class List {
		#analytics;
		constructor(analytics = null) {
			this.#analytics = analytics;
			this.addReloadGrid();
			this.addMenuActionLoader();
			this.bindEvents();
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe('Disk.OnlyOffice:onSaved', this.handleDocumentSaved.bind(this));
		}
		handleDocumentSaved(event) {
			const [object, documentSession] = event.getCompatData();
			const grid = BX.Main.gridManager.getInstanceById(Options.getGridId());
			const objectNode = grid.getBody().querySelector(`span[data-object-id="${object.id}"]`);
			if (!objectNode) {
				return;
			}
			const row = objectNode.closest('.main-grid-row');
			if (!row || !row.dataset.id) {
				return;
			}
			const rowId = row.dataset.id;
			grid.updateRow(rowId, null, null, () => {
				const rowNode = grid.getRows().getById(rowId).getNode();
				if (!rowNode) {
					return;
				}
				main_core.Dom.addClass(rowNode, 'main-grid-row-checked');
				setInterval(() => {
					main_core.Dom.removeClass(rowNode, 'main-grid-row-checked');
				}, 8000);
			});
		}
		addReloadGrid() {
			BX.addCustomEvent('onPopupFileUploadClose', () => {
				BX.Main.gridManager.getInstanceById(Options.getGridId()).reload();
			});
		}
		addMenuActionLoader() {
			main_core_events.EventEmitter.subscribe('onPopupFirstShow', function ({
				compatData: [popup]
			}) {
				if (popup.uniquePopupId.indexOf('menu-popup-main-grid-actions-menu-') !== 0) {
					return;
				}
				const objectId = popup.uniquePopupId.replace(/^menu-popup-main-grid-actions-menu-/, '');
				popup.getContentContainer().classList.add('disk-documents-animate');
				popup.getContentContainer().style.height = 88 + 'px';
				Backend.getMenuActions(objectId, this.#analytics).then(function ({
					data
				}) {
					const row = BX.Main.gridManager.getInstanceById(Options.getGridId()).getRows().getById(objectId);
					const menu = row.getActionsMenu();
					row.actions = [];
					const prepareActionMenu = (item, index, ar) => {
						if (item['items']) {
							item['items'].forEach(prepareActionMenu);
						}
						const menuItem = getMenuItem(objectId, item);
						menuItem.subscribe('close', () => {
							row.closeActionsMenu();
						});
						if (ar === data) {
							menuItem.addPopupMenuItem(menu);
							row.actions.push(menuItem.getData());
						} else {
							ar[index] = menuItem.getData();
						}
					};
					setTimeout(function () {
						popup.getContentContainer().style.height = data.length * 36 + 16 + 'px';
					});
					popup.getContentContainer().addEventListener('transitionend', () => {
						popup.getContentContainer().classList.remove('disk-documents-animate');
						popup.getContentContainer().style.height = '';
					});
					data.forEach(prepareActionMenu);
					if (menu) {
						menu.removeMenuItem('loader');
					}
				}.bind(this)).catch(function ({
					errors
				}) {
					//Hide Loader and show errors
					console.log(errors);
				}.bind(this));
			}.bind(this));
		}
	}

	function generateTileEmptyBlock() {
		if (BX.Disk.Documents.isBoardsPage === true) {
			return generateBoardsEmptyBlock();
		}
		return generateDocumentsEmptyBlock();
	}
	function generateDocumentsEmptyBlock() {
		return main_core.Tag.render`
		<div class="disk-folder-list-no-data-inner" data-testid="disk-documents-tile-empty-documents">
			<h2 class="disk-folder-list-no-data-inner-message">
				${main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_DOCUMENTS_TITLE')}
			</h2>
		</div>`;
	}
	function generateBoardsEmptyBlock() {
		return main_core.Tag.render`
		<div class="disk-folder-list-no-data-inner disk-documents-tile-empty-block" data-testid="disk-documents-tile-empty-boards">
			<h2 class="disk-folder-list-no-data-inner-message">
				${main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_BOARDS_TITLE')}
			</h2>
			<div class="disk-folder-list-no-data-inner-variable">
				<button type="button" class="disk-folder-list-no-data-inner-create-file" data-testid="disk-documents-tile-empty-create-board-btn" onclick="BX.Disk.Documents.Toolbar.createBoard('boards_page');">
					${main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_BOARDS_CREATE')}</button>
			</div>
		</div>`;
	}

	class Tile {
		#analytics;
		constructor(analytics = null) {
			this.#analytics = analytics;
			this.addReloadGrid();
			this.addMenuActionLoader();
			this.addFilterSequence();
		}
		addFilterSequence() {
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', function ({
				compatData: [filterId, data, filter, promise, params]
			}) {
				if (filterId === Options.getFilterId()) {
					promise.then(function () {
						BX.Main.tileGridManager.getInstanceById(Options.getGridId()).reload();
					}.bind(this));
				}
			});
		}
		addReloadGrid() {
			BX.addCustomEvent('onPopupFileUploadClose', () => {
				BX.Main.tileGridManager.getInstanceById(Options.getGridId()).reload();
			});
		}
		addMenuActionLoader() {
			main_core_events.EventEmitter.subscribe('Disk:Documents:TileGrid:MenuAction:FirstShow', function ({
				compatData: [row, objectId, menuPopup]
			}) {
				Backend.getMenuActions(objectId, this.#analytics).then(function ({
					data
				}) {
					const menu = menuPopup;
					row.actions = [];
					const prepareActionMenu = (item, index, ar) => {
						if (item['items']) {
							item['items'].forEach(prepareActionMenu);
						}
						if (item['id'] === 'rename') {
							item['onclick'] = () => keepFocusThroughMenuClose(row.onRename.bind(row));
						}
						const menuItem = getMenuItem(objectId, item);
						menuItem.subscribe('close', () => {
							menu.close();
						});
						if (ar === data) {
							menuItem.addPopupMenuItem(menu);
							row.actions.push(menuItem.getData());
						} else {
							ar[index] = menuItem.getData();
						}
					};
					data.forEach(prepareActionMenu);
					if (menu) {
						menu.removeMenuItem('loader');
					}
				}.bind(this)).catch(function ({
					errors
				}) {
					//Hide Loader and show errors
					console.log(errors);
				}.bind(this));
			}.bind(this));
		}
		static generateEmptyBlock() {
			return generateTileEmptyBlock();
		}
		static generateDocumentsEmptyBlock() {
			return generateDocumentsEmptyBlock();
		}
		static generateBoardsEmptyBlock() {
			return generateBoardsEmptyBlock();
		}
	}

	class BoardsGuide {
		target = null;
		targetSpotlight = null;
		guide = null;
		constructor(options) {
			this.target = document.querySelector(options.targetSelector);
			this.targetSpotlight = document.querySelector(options.spotlightSelector);
			this.isBoardsPage = options.isBoardsPage;
			if (this.#checkParams()) {
				this.guide = this.#createGuide(options.id);
			} else {
				console.error('Unable to create guide');
			}
		}
		start() {
			if (this.guide === null) {
				console.error('Unable to start guide');
				return;
			}
			BX.UI.BannerDispatcher.low.toQueue(done => {
				let isDone = false;
				const complete = () => {
					if (isDone) {
						return;
					}
					isDone = true;
					done();
				};
				this.guide.subscribe('UI.Tour.Guide:onFinish', complete);
				this.guide.scrollToTarget(this.target);
				this.guide.start();
			}, {
				id: this.guide.getId()
			});
		}
		#checkParams() {
			return this.target !== null && this.targetSpotlight !== null;
		}
		#createGuide(id) {
			const spotlight = this.#createSpotlight();
			const guide = new BX.UI.Tour.Guide({
				id,
				simpleMode: true,
				overlay: false,
				onEvents: true,
				autoSave: true,
				steps: [{
					target: this.target,
					title: this.#getTitle(),
					text: this.#getText(),
					position: 'bottom',
					condition: {
						color: 'primary',
						bottom: false,
						top: true
					}
				}],
				events: {
					onStart: () => {
						spotlight.show();
					},
					onFinish: () => {
						spotlight.close();
					}
				}
			});
			const guidePopup = guide.getPopup();
			guidePopup.setWidth(380);
			guidePopup.setAngle({
				offset: this.target.offsetWidth / 2 - guidePopup.contentContainer.offsetWidth / 2
			});
			return guide;
		}
		#createSpotlight() {
			const spotLight = new BX.SpotLight({
				targetElement: this.targetSpotlight,
				targetVertex: 'middle-center',
				lightMode: true
			});
			spotLight.getTargetContainer().style.pointerEvents = 'none';
			return spotLight;
		}
		#getTitle() {
			// noinspection JSAnnotator
			return this.isBoardsPage ? main_core.Loc.getMessage('DISK_BOARD_TOUR_TITLE') : main_core.Loc.getMessage('DISK_DOCUMENTS_TOUR_TITLE');
		}
		#getText() {
			// noinspection JSAnnotator
			return this.isBoardsPage ? main_core.Loc.getMessage('DISK_BOARD_TOUR_DESCRIPTION') : main_core.Loc.getMessage('DISK_DOCUMENTS_TOUR_DESCRIPTION');
		}
	}

	class Switcher {
		target = null;
		constructor(options) {
			this.target = document.getElementById(options.targetId);
			this.activeButtonId = options.activeButtonId || '';
		}
		init() {
			if (main_core.Type.isDomNode(this.target)) {
				new ui_navigationpanel.NavigationPanel({
					target: this.target,
					ariaLabel: main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_VIEW_SWITCHER_LABEL'),
					items: [{
						title: main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_VIEW_LIST'),
						active: this.activeButtonId === 'list',
						// NavigationItem puts the pairs of `link` on the item as attributes; no href
						// goes in, so the item stays a button
						link: {
							'data-testid': 'disk-documents-view-switcher-list'
						},
						events: {
							click: Options.setViewList
						}
					}, {
						title: main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_VIEW_SMALL_TILE'),
						active: this.activeButtonId === 'smallTile',
						link: {
							'data-testid': 'disk-documents-view-switcher-small-tile'
						},
						events: {
							click: Options.setViewSmallTile
						}
					}, {
						title: main_core.Loc.getMessage('DISK_DOCUMENTS_GRID_VIEW_TILE'),
						active: this.activeButtonId === 'tile',
						link: {
							'data-testid': 'disk-documents-view-switcher-tile'
						},
						events: {
							click: Options.setViewBigTile
						}
					}]
				}).init();
			}
		}
	}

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
				sessid: main_core.bitrix_sessid(), internal: 'true', grid_id: grid.getId(), grid_action: 'showpage',
			});
			const request = main_core.Reflection.getClass('BX.ajax');
			request({
				url: BX.Grid.Utils.ajaxUrl(requestUrl, grid.getAjaxId()),
				data: main_core.Http.Data.convertObjectToFormData(body),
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
		const parsed = main_core.processHTML(response);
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
		const namespace = main_core.Reflection.getClass('BX.Disk.Documents');
		for (const row of rows)
		{
			const objectId = Number(row.dataset.id);
			if (!main_core.Type.isInteger(objectId) || objectId <= 0)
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
				main_core.loadCSS(snapshot.styles);
				BX.ajax.processScripts(snapshot.scripts.filter((script) => script.isInternal));
				finish(true);
			};

			if (external.length > 0)
			{
				main_core.Reflection.getClass('BX.load')(external, render);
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
			this.#unsubscribe = disk_sharingEvents.subscribePrivateSharingChanged(() => {
				this.#rangeFollowup = false;
				if (this.#running && (this.#grid !== getGrid() || this.#url !== window.location.href))
				{
					this.#invalidate();
				}
				this.#pending = true;
				this.#schedule();
			});
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.#beforeRequest);
			main_core_events.EventEmitter.subscribe('BX.TileGrid.Grid:beforeReload', this.#beforeRequest);
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.#beforeFilter);
			main_core.Event.bind(window, 'pagehide', this.#pageHide);
			main_core.Event.bind(window, 'pageshow', this.#pageShow);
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

			if (main_core.Type.isFunction(this.#grid.reloadTable))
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
				if (main_core.Type.isFunction(grid?.reloadTable))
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
			if (main_core.Type.isFunction(grid.reloadTable) && this.#tableGrid !== grid)
			{
				this.#tableGrid = grid;
				this.#tableFirstPage = Number(new URL(window.location.href).searchParams.get('nav')
					?.replace('page-', '')) || 1;
			}
			const isSameContext = () => !this.#disposed && this.#revision === revision
				&& getGrid() === grid && window.location.href === url;
			const isCurrent = () => {
				const isTable = main_core.Type.isFunction(grid.reloadTable);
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
				this.#cancel = main_core.Type.isFunction(grid.reloadTable)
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
			main_core_events.EventEmitter.unsubscribe('Grid::beforeRequest', this.#beforeRequest);
			main_core_events.EventEmitter.unsubscribe('BX.TileGrid.Grid:beforeReload', this.#beforeRequest);
			main_core_events.EventEmitter.unsubscribe('BX.Main.Filter:apply', this.#beforeFilter);
			main_core.Event.unbind(window, 'pagehide', this.#pageHide);
			main_core.Event.unbind(window, 'pageshow', this.#pageShow);
		}
	}

	function bindSharingRefresh()
	{
		const namespace = main_core.Reflection.namespace('BX.Disk.Documents');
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

	function showShared(objectId, node) {
		new Sharing(objectId, node);
	}
	function showExternalLink(objectId, node) {
		new ExternalLink(objectId, node);
	}
	const TileGridEmptyBlockGenerator = Tile.generateEmptyBlock;

	//Template things
	BX.ready(() => {
		bindSharingRefresh();
		const analytics = window.BX_ANALYTICS || null;
		if (BX.Main.gridManager && BX.Main.gridManager.getInstanceById(Options.getGridId())) {
			new List(analytics);
		} else if (BX.Main.tileGridManager && BX.Main.tileGridManager.getInstanceById(Options.getGridId())) {
			new Tile(analytics);
		} else {
			main_core_events.EventEmitter.subscribeOnce(main_core_events.EventEmitter.GLOBAL_TARGET, 'Grid::ready', ({
				compatData: [instance]
			}) => {
				if (instance && instance.getId() === Options.getGridId()) {
					new List(analytics);
				}
			});
			main_core_events.EventEmitter.subscribeOnce(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.TileGrid.Grid:initialized', ({
				compatData: [instance]
			}) => {
				if (instance && instance.getId() === Options.getGridId()) {
					new Tile(analytics);
				}
			});
		}
		const controlPanel = document.querySelector('#disk-documents-control-panel');
		if (controlPanel) {
			const ears = new ui_ears.Ears({
				container: controlPanel,
				noScrollbar: false,
				className: 'disk-documents-ears'
			});
			ears.init();

			// Ears refresh themselves on container scroll only, so a resize would leave them stale.
			new ResizeObserver(() => ears.toggleEars()).observe(controlPanel);
		}
		const func = (id, uploader) => {
			uploader.limits["uploadFileExt"] = Options.getEditableExt().join(',');
			uploader.limits["uploadFile"] = '.' + Options.getEditableExt().join(',.');
			if (uploader.fileInput) {
				uploader.fileInput.accept = uploader.limits["uploadFile"];
			}
		};
		if (BX.UploaderManager && BX.UploaderManager.getById('DiskDocuments')) {
			func('DiskDocuments', BX.UploaderManager.getById('DiskDocuments'));
		} else {
			const listener = ({
				compatData: [id, uploader]
			}) => {
				setTimeout(() => {
					func(id, uploader);
				}, 200);
				main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'onUploaderIsInited', listener);
			};
			main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'onUploaderIsInited', listener);
		}
		if (window.location.search) {
			const searchParams = new URLSearchParams(window.location.search);
			const newSearchParams = new URLSearchParams();
			searchParams.delete('c_section');
			for (const param of searchParams) {
				if (param[0].startsWith('st[')) continue;
				newSearchParams.append(param[0], param[1]);
			}
			let newState = null;
			if (newSearchParams.size > 0) {
				newState = `?${newSearchParams.toString()}`;
			} else {
				newState = window.location.pathname;
			}
			window.history.replaceState(null, '', newState);
		}
	});

	exports.Backend = Backend;
	exports.BoardsGuide = BoardsGuide;
	exports.GridSwitcher = Switcher;
	exports.Options = Options;
	exports.TileGridEmptyBlockGenerator = TileGridEmptyBlockGenerator;
	exports.Toolbar = Toolbar;
	exports.showExternalLink = showExternalLink;
	exports.showShared = showShared;

})(this.BX.Disk.Documents = this.BX.Disk.Documents || {}, BX, BX, BX.Disk, BX, BX.Disk, BX.Event, BX.Main, BX, BX.UI, BX.Disk.AirMessageBox, BX.UI, BX.UI, BX.Disk.SharingEvents);
//# sourceMappingURL=script.js.map
