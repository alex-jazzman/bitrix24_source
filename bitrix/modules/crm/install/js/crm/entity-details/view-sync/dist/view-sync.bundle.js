/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_core_events, ui_notification) {
	'use strict';

	class UpdateNotification {
		#balloon = null;
		#messageId = null;
		#reloadPage;
		constructor(options = {}) {
			this.#reloadPage = options.reloadPage ?? (() => window.location.reload());
		}
		showChanged({
			onUpdate,
			onCancel
		}) {
			this.#show('CRM_VIEW_SYNC_CHANGED', [{
				messageId: 'CRM_VIEW_SYNC_UPDATE',
				handler: onUpdate
			}, {
				messageId: 'CRM_VIEW_SYNC_CANCEL',
				handler: onCancel
			}], false);
		}
		showLoadError({
			onRetry
		}) {
			this.#show('CRM_VIEW_SYNC_LOAD_ERROR', [{
				messageId: 'CRM_VIEW_SYNC_RETRY',
				handler: onRetry
			}]);
		}
		showApplyError() {
			this.#show('CRM_VIEW_SYNC_APPLY_ERROR', [{
				messageId: 'CRM_VIEW_SYNC_RELOAD_PAGE',
				handler: this.#reloadPage
			}]);
		}
		showAccessDenied() {
			this.#show('CRM_VIEW_SYNC_ACCESS_DENIED', []);
		}
		hide() {
			this.#balloon?.close();
			this.#forget();
		}
		#show(messageId, actions, closeButton = true) {
			if (this.#balloon && this.#messageId === messageId) {
				return;
			}
			this.hide();
			this.#messageId = messageId;
			this.#balloon = ui_notification.Center.notify({
				content: main_core.Text.encode(main_core.Loc.getMessage(messageId) ?? ''),
				autoHide: false,
				closeButton,
				actions: actions.map(action => ({
					title: main_core.Loc.getMessage(action.messageId) ?? '',
					events: {
						click: (event, balloon) => {
							balloon.close();
							this.#forget();
							action.handler();
						}
					}
				})),
				events: {
					onClose: event => {
						if (event.getBalloon() === this.#balloon) {
							this.#forget();
						}
					}
				}
			}) ?? null;
		}
		#forget() {
			this.#balloon = null;
			this.#messageId = null;
		}
	}

	const FRAGMENT_READY_EVENT = 'BX.Crm.EntityDetails.ViewSync:onFragmentReady';
	const FRAGMENT_READY_TIMEOUT = 5000;
	class FragmentError extends Error {
		constructor(message) {
			super(message);
			this.name = 'FragmentError';
		}
	}
	async function loadFragmentAssets(fragments) {
		const urls = [];
		const strings = [];
		fragments.forEach(fragment => {
			const assets = fragment.assets ?? {};
			(assets.css ?? []).forEach(url => urls.push({
				url,
				ext: 'css'
			}));
			(assets.js ?? []).forEach(url => urls.push(url));
			strings.push(...(assets.string ?? []));
		});
		if (urls.length > 0) {
			await new Promise((resolve, reject) => {
				main_core.load(urls, resolve, document, () => reject(new FragmentError('Fragment assets are not loaded')));
			});
		}
		const runAssets = main_core.Runtime.html;
		await Promise.all(strings.map(value => runAssets(null, value)));
	}
	function getReadyId(event) {
		const data = event.getData();
		const payload = main_core.Type.isArray(data) ? data[0] : data;
		return main_core.Type.isStringFilled(payload?.id) ? payload.id : null;
	}
	async function mountFragment(fragment, target, timeout = FRAGMENT_READY_TIMEOUT) {
		let resolveReady = () => {};
		let rejectReady = () => {};
		const ready = new Promise((resolve, reject) => {
			resolveReady = resolve;
			rejectReady = reject;
		});
		ready.catch(() => {});
		const onReady = event => {
			if (getReadyId(event) === fragment.id) {
				resolveReady();
			}
		};
		main_core_events.EventEmitter.subscribe(FRAGMENT_READY_EVENT, onReady);
		const timer = setTimeout(() => rejectReady(new FragmentError(`Fragment ${fragment.id} is not ready`)), timeout);
		try {
			const container = main_core.Tag.render`<div></div>`;
			main_core.Dom.replace(target, container);
			await main_core.Runtime.html(container, fragment.html);
			await ready;
			const range = document.createRange();
			range.selectNodeContents(container);
			container.replaceWith(range.extractContents());
		} finally {
			main_core_events.EventEmitter.unsubscribe(FRAGMENT_READY_EVENT, onReady);
			clearTimeout(timer);
		}
	}

	const STAGES_APPLY_EVENT = 'BX.Crm.EntityDetails.ViewSync:onStagesApply';
	class ApplyLayoutError extends Error {
		isDomChanged;
		reason;
		constructor(isDomChanged, reason = null) {
			super(reason instanceof Error ? reason.message : 'The layout is not applied');
			this.name = 'ApplyLayoutError';
			this.isDomChanged = isDomChanged;
			this.reason = reason;
		}
	}
	function applyStages(stages, card) {
		if (stages.kind === 'stageflow') {
			main_core_events.EventEmitter.emit(STAGES_APPLY_EVENT, {
				entityTypeId: card.entityTypeId,
				entityId: card.entityId,
				stages
			});
			return;
		}
		const {
			categoryChanger
		} = stages;
		card.rerenderCategoryChanger(card.categoryChangerTarget, {
			entityTypeId: card.entityTypeId,
			entityId: card.entityId,
			editorGuid: card.editorGuid,
			...categoryChanger
		});
	}
	async function mountProgressBar(stages, card) {
		const root = card.getProgressBarRoot();
		if (!root) {
			return;
		}
		card.getProgressControl()?.release();
		await mountFragment(stages.fragment, root);
	}
	async function mountMenuBar(fragment, card) {
		const root = card.getMenuBarRoot();
		if (!root) {
			return;
		}
		card.getMenuBar()?.destroy();
		const target = main_core.Tag.render`<div></div>`;
		main_core.Dom.clean(root);
		main_core.Dom.append(target, root);
		await mountFragment(fragment, target);
	}
	function applyTabs(tabs, card) {
		const tabManager = card.getTabManager();
		tabManager?.applyOrder?.(tabs.order);
		tabManager?.applyContext?.(tabs.context);
	}
	async function applyLayout(layout, card, options = {}) {
		const loadAssets = options.loadAssets ?? loadFragmentAssets;
		const progressbar = layout.stages?.kind === 'progressbar' ? layout.stages : null;
		const fragments = [progressbar?.fragment, layout.menubar].filter(Boolean);
		const editor = card.getEditor();
		const editorContainer = editor?.getContainer() ?? null;
		main_core.Dom.attr(editorContainer, 'inert', true);
		try {
			try {
				await loadAssets(fragments);
			} catch (error) {
				throw new ApplyLayoutError(false, error);
			}
			try {
				if (progressbar) {
					await mountProgressBar(progressbar, card);
				}
				if (layout.menubar) {
					await mountMenuBar(layout.menubar, card);
				}
				if (layout.tabs) {
					applyTabs(layout.tabs, card);
				}
				if (layout.stages) {
					applyStages(layout.stages, card);
				}
				if (layout.editor) {
					editor?.applyLayout(layout.editor);
				}
			} catch (error) {
				throw new ApplyLayoutError(true, error);
			}
		} finally {
			main_core.Dom.attr(editorContainer, 'inert', null);
		}
	}

	class LayoutLoadError extends Error {
		code;
		constructor(code, message = '') {
			super(message || code);
			this.name = 'LayoutLoadError';
			this.code = code;
		}
	}

	const LayoutErrorCode = Object.freeze({
		AccessDenied: 'ACCESS_DENIED',
		NotFound: 'NOT_FOUND',
		UnsupportedType: 'UNSUPPORTED_TYPE',
		Unknown: 'UNKNOWN'
	});
	class LayoutService {
		static ACTION = 'crm.entitydetails.cardview.load';
		static async load(request) {
			const data = {
				entityTypeId: request.entityTypeId,
				entityId: request.entityId,
				parts: request.parts
			};
			if (main_core.Type.isArrayFilled(request.tabIds)) {
				data.tabIds = request.tabIds;
			}
			if (main_core.Type.isStringFilled(request.menuBarId)) {
				data.menuBarId = request.menuBarId;
			}
			try {
				const response = await main_core.ajax.runAction(LayoutService.ACTION, {
					data
				});
				return response.data;
			} catch (response) {
				const error = response?.errors?.[0];
				const code = main_core.Type.isStringFilled(error?.code) ? error.code : LayoutErrorCode.Unknown;
				throw new LayoutLoadError(code, main_core.Type.isStringFilled(error?.message) ? error.message : '');
			}
		}
	}

	const Scope = Object.freeze({
		Personal: 'P',
		Custom: 'CUSTOM'
	});
	const CATEGORY_PARTS = ['editor', 'stages', 'tabs', 'menubar'];
	const ASSIGNMENT_PARTS = ['editor', 'tabs', 'menubar'];
	const LAYOUT_PARTS = ['editor', 'tabs'];
	const MENU_BAR_PARTS = ['menubar'];
	const TAB_ORDER_PARTS = ['tabs'];
	const RELOAD_DELAY = 200;
	const BROADCAST_DELAY = 1000;
	const BROADCAST_SPREAD = 2000;
	const UPLOAD_COMPLETE_EVENT = 'BX.UI.EntityEditor:onUserFieldFileUploadComplete';
	const SYNC_EDITOR_METHODS = ['setItemUpdateInterceptor', 'reload', 'isRequestRunning', 'hasUnsavedChanges', 'isOwnEventId'];
	function isSyncEditor(editor) {
		return SYNC_EDITOR_METHODS.every(method => main_core.Type.isFunction(editor?.[method]));
	}
	let ViewSync$1 = class ViewSync {
		#params;
		#editor = null;
		#notification;
		#viewEvents;
		#applyLayout;
		#applyTabOrder;
		#loadLayout;
		#getTabIds;
		#hasOpenMenuForm;
		#getBroadcastDelay;
		#view;
		#state = 'idle';
		#pendingParts = new Set();
		#isTabOrderPending = false;
		#awaitedCategoryId = null;
		#isDismissed = false;
		#isForced = false;
		#needsActualize = false;
		#isSaveSettledDuringLoad = false;
		#reloadTimer = undefined;
		#processTimer = undefined;
		#broadcastKinds = new Set();
		#broadcastTimer = undefined;
		#editorEventHandlers = [];
		#unsubscribeMenuFormClose;
		constructor(options) {
			this.#params = options.params;
			this.#view = {
				...options.params.view
			};
			this.#notification = options.notification;
			this.#viewEvents = options.viewEvents;
			this.#applyLayout = options.applyLayout;
			this.#applyTabOrder = options.applyTabOrder ?? (() => {});
			this.#loadLayout = options.loadLayout ?? (request => LayoutService.load(request));
			this.#getTabIds = options.getTabIds ?? (() => []);
			this.#hasOpenMenuForm = options.hasOpenMenuForm ?? (() => false);
			this.#getBroadcastDelay = options.getBroadcastDelay ?? (() => BROADCAST_DELAY + Math.random() * BROADCAST_SPREAD);
			this.#unsubscribeMenuFormClose = options.subscribeMenuFormClose?.(() => this.#scheduleProcess()) ?? (() => {});
			main_core.Event.bind(document, 'visibilitychange', this.#onVisibilityChange);
			if (options.editor) {
				this.attachEditor(options.editor);
			}
		}
		attachEditor(editor) {
			if (this.#editor || !isSyncEditor(editor)) {
				return;
			}
			this.#editor = editor;
			editor.setItemUpdateInterceptor(() => this.onItemUpdated());
			const namespace = editor.eventsNamespace;
			this.#bindEditorEvent(`${namespace}:onSaveSettled`, (sender, args) => {
				if (sender === editor) {
					this.#onSaveSettled(args?.status, args?.entityData);
				}
			});
			this.#bindEditorEvent(`${namespace}:onEntityReload`, eventParams => {
				if (eventParams?.sender === editor) {
					this.onEditorEntityData(eventParams.entityData);
				}
			});
			['onCancel', 'onSwitchToViewMode', 'onNothingChanged'].forEach(eventName => {
				this.#bindEditorEvent(`${namespace}:${eventName}`, sender => {
					if (sender === editor) {
						this.#scheduleProcess();
					}
				});
			});
			main_core_events.EventEmitter.subscribe(UPLOAD_COMPLETE_EVENT, this.#onUploadComplete);
			this.#process();
		}
		destroy() {
			main_core.Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
			main_core_events.EventEmitter.unsubscribe(UPLOAD_COMPLETE_EVENT, this.#onUploadComplete);
			this.#editorEventHandlers.forEach(([eventName, handler]) => {
				main_core.removeCustomEvent(window, eventName, handler);
			});
			this.#editorEventHandlers = [];
			this.#unsubscribeMenuFormClose();
			this.#editor?.setItemUpdateInterceptor(null);
			this.#viewEvents.destroy();
			clearTimeout(this.#reloadTimer);
			clearTimeout(this.#processTimer);
			clearTimeout(this.#broadcastTimer);
			this.#state = 'failed';
		}
		onViewEvent(params) {
			const isOwnEvent = main_core.Type.isStringFilled(params.eventId) && Boolean(this.#editor?.isOwnEventId(params.eventId));
			if (isOwnEvent || !this.#isOwnView(params)) {
				return;
			}
			if (main_core.Type.isNil(params.targetUserId)) {
				this.#broadcastKinds.add(params.kind);
				clearTimeout(this.#broadcastTimer);
				this.#broadcastTimer = setTimeout(() => this.#acceptBroadcastEvents(), this.#getBroadcastDelay());
				return;
			}
			this.#acceptViewEvent(params.kind);
		}
		#acceptBroadcastEvents() {
			const kinds = [...this.#broadcastKinds];
			this.#broadcastKinds.clear();
			this.#broadcastTimer = undefined;
			const viewKinds = kinds.filter(kind => kind !== 'tabOrder');
			(viewKinds.length > 0 ? viewKinds : kinds).forEach(kind => this.#acceptViewEvent(kind));
		}
		#acceptViewEvent(kind) {
			if (kind === 'tabOrder') {
				if (this.#pendingParts.size === 0) {
					this.#isTabOrderPending = true;
					this.#process();
				}
				return;
			}
			this.#isDismissed = false;
			this.#request(kind === 'layout' ? LAYOUT_PARTS : ASSIGNMENT_PARTS);
		}
		onItemUpdated() {
			this.#needsActualize = true;
			this.#flushActualize();
		}
		onEditorEntityData(entityData) {
			const categoryId = main_core.Text.toInteger(entityData?.CATEGORY_ID);
			if (main_core.Type.isNil(entityData?.CATEGORY_ID) || categoryId === this.#view.categoryId || categoryId === this.#awaitedCategoryId) {
				return;
			}
			this.#awaitedCategoryId = categoryId;
			this.#request(CATEGORY_PARTS);
		}
		#isOwnView({
			view,
			kind,
			targetUserId
		}) {
			const current = this.#view;
			const userId = this.#params.userId;
			if (!view) {
				return false;
			}
			if (kind === 'assignment') {
				return targetUserId === userId || main_core.Type.isNil(targetUserId) && view.scope !== current.scope;
			}
			return view.scope === current.scope && (view.scope !== Scope.Custom || view.userScopeId === current.userScopeId)
			&& (view.scope !== Scope.Personal || targetUserId === userId || main_core.Type.isNil(targetUserId));
		}
		#request(parts) {
			parts.forEach(part => this.#pendingParts.add(part));
			this.#process();
		}
		#hasEdits(parts) {
			return parts.includes('editor') && (Boolean(this.#editor?.hasUnsavedChanges()) || this.#isUploading()) || parts.includes('menubar') && this.#hasOpenMenuForm();
		}
		#isUploading() {
			return (this.#editor?.uploadersInProgress?.size ?? 0) > 0;
		}
		#isBusy() {
			return this.#state !== 'idle';
		}
		#process() {
			if (this.#isBusy() || !this.#editor || document.hidden) {
				return;
			}
			if (this.#pendingParts.size === 0) {
				if (this.#isTabOrderPending) {
					void this.#loadTabOrder();
				}
				return;
			}
			this.#isTabOrderPending = false;
			if (this.#isSaving()) {
				return;
			}
			if (!this.#isForced && this.#hasEdits([...this.#pendingParts])) {
				if (!this.#isDismissed) {
					this.#notification.showChanged({
						onUpdate: () => {
							this.#isForced = true;
							this.#process();
						},
						onCancel: () => {
							this.#isDismissed = true;
						}
					});
				}
				return;
			}
			void this.#load();
		}
		async #load() {
			const parts = [...this.#pendingParts];
			const isForced = this.#isForced;
			this.#pendingParts.clear();
			this.#isForced = false;
			this.#isSaveSettledDuringLoad = false;
			this.#state = 'loading';
			this.#notification.hide();
			if (parts.includes('editor')) {
				this.#needsActualize = false;
			}
			let layout = null;
			try {
				layout = await this.#loadLayout({
					entityTypeId: this.#params.entityTypeId,
					entityId: this.#params.entityId,
					parts,
					tabIds: parts.includes('tabs') ? this.#getTabIds() : [],
					menuBarId: parts.includes('menubar') ? this.#params.menuBarId : null
				});
			} catch (error) {
				this.#onLoadFailed(error, parts, isForced);
				return;
			}
			if (this.#isSaveSettledDuringLoad || this.#isSaving() || !isForced && this.#hasEdits(parts)) {
				this.#state = 'idle';
				this.#request(parts);
				this.#flushActualize();
				return;
			}
			await this.#apply(layout, parts, isForced);
		}
		async #loadTabOrder() {
			this.#isTabOrderPending = false;
			this.#state = 'loading';
			this.#notification.hide();
			let layout = null;
			try {
				layout = await this.#loadLayout({
					entityTypeId: this.#params.entityTypeId,
					entityId: this.#params.entityId,
					parts: TAB_ORDER_PARTS,
					tabIds: this.#getTabIds(),
					menuBarId: null
				});
			} catch (error) {
				this.#onTabOrderLoadFailed(error);
				return;
			}
			this.#state = 'applying';
			try {
				if (layout.tabs) {
					this.#applyTabOrder(layout.tabs.order);
				}
			} catch {
				this.#state = 'failed';
				this.#notification.showApplyError();
				return;
			}
			this.#state = 'idle';
			this.#flushActualize();
			this.#process();
		}
		#onTabOrderLoadFailed(error) {
			if (error instanceof LayoutLoadError && error.code === LayoutErrorCode.AccessDenied) {
				this.#onLoadFailed(error, [], false);
				return;
			}
			this.#state = 'idle';
			this.#notification.showLoadError({
				onRetry: () => {
					this.#isTabOrderPending = true;
					this.#process();
				}
			});
			this.#flushActualize();
			this.#process();
		}
		async #apply(layout, parts, isForced) {
			this.#state = 'applying';
			try {
				await this.#applyLayout(layout);
			} catch (error) {
				if (error instanceof ApplyLayoutError && !error.isDomChanged) {
					this.#state = 'idle';
					this.#offerRetry(parts, isForced);
				} else {
					this.#state = 'failed';
					this.#notification.showApplyError();
				}
				return;
			}
			const previousView = this.#view;
			this.#view = {
				...layout.view
			};
			this.#awaitedCategoryId = null;
			this.#viewEvents.switchViewTag(layout.pullTag);
			if (!parts.includes('menubar') && this.#isOtherMenu(previousView, this.#view)) {
				MENU_BAR_PARTS.forEach(part => this.#pendingParts.add(part));
			}
			this.#state = 'idle';
			this.#flushActualize();
			this.#process();
		}
		#isOtherMenu(previous, current) {
			return previous.categoryId !== current.categoryId || previous.scope !== current.scope || previous.userScopeId !== current.userScopeId;
		}
		#onLoadFailed(error, parts, isForced) {
			if (error instanceof LayoutLoadError && error.code === LayoutErrorCode.AccessDenied) {
				this.#state = 'denied';
				this.#pendingParts.clear();
				this.#notification.showAccessDenied();
				return;
			}
			this.#state = 'idle';
			this.#offerRetry(parts, isForced);
			this.#flushActualize();
		}
		#offerRetry(parts, isForced) {
			parts.forEach(part => this.#pendingParts.add(part));
			this.#notification.showLoadError({
				onRetry: () => {
					this.#isForced = isForced;
					this.#process();
				}
			});
		}
		#onSaveSettled(status, entityData) {
			if (this.#state === 'loading') {
				this.#isSaveSettledDuringLoad = true;
			}
			if (status === 'success') {
				if (entityData) {
					this.onEditorEntityData(entityData);
				}
				this.#flushActualize();
				this.#process();
				return;
			}
			if (this.#needsActualize) {
				this.#needsActualize = false;
				this.#isDismissed = false;
				this.#request(CATEGORY_PARTS);
				return;
			}
			this.#process();
		}
		#onUploadComplete = () => {
			this.#scheduleProcess();
		};
		#onVisibilityChange = () => {
			if (!document.hidden) {
				this.#process();
				this.#flushActualize();
			}
		};
		#flushActualize() {
			if (!this.#needsActualize || !this.#canReload()) {
				return;
			}
			clearTimeout(this.#reloadTimer);
			this.#reloadTimer = setTimeout(() => {
				this.#reloadTimer = undefined;
				if (this.#needsActualize && this.#canReload()) {
					this.#needsActualize = false;
					this.#editor?.reload();
				}
			}, RELOAD_DELAY);
		}
		#canReload() {
			return Boolean(this.#editor) && !document.hidden && !this.#isSaving() && this.#state !== 'loading' && this.#state !== 'applying';
		}
		#isSaving() {
			return Boolean(this.#editor?.isRequestRunning());
		}
		#scheduleProcess() {
			clearTimeout(this.#processTimer);
			this.#processTimer = setTimeout(() => this.#process(), 0);
		}
		#bindEditorEvent(eventName, handler) {
			main_core.addCustomEvent(window, eventName, handler);
			this.#editorEventHandlers.push([eventName, handler]);
		}
	};

	const EVENT_NAME = 'CARDVIEWCHANGED';
	class ViewEventHandler {
		#viewTag;
		#onViewEvent;
		#unsubscribe = null;
		constructor(options) {
			this.#viewTag = options.viewTag;
			this.#onViewEvent = options.onViewEvent;
		}
		subscribe() {
			if (this.#unsubscribe) {
				return;
			}
			const pull = this.#getPull();
			this.#unsubscribe = pull.subscribe({
				moduleId: 'crm',
				callback: message => this.#onMessage(message)
			});
			pull.extendWatch(this.#viewTag);
		}
		switchViewTag(viewTag) {
			if (!main_core.Type.isStringFilled(viewTag) || viewTag === this.#viewTag) {
				return;
			}
			this.destroy();
			this.#viewTag = viewTag;
			this.subscribe();
		}
		destroy() {
			if (!this.#unsubscribe) {
				return;
			}
			this.#unsubscribe();
			this.#unsubscribe = null;
			this.#getPull().clearWatch(this.#viewTag);
		}
		#onMessage(message) {
			const params = message?.params;
			if (message?.command !== this.#viewTag || params?.eventName !== EVENT_NAME) {
				return;
			}
			this.#onViewEvent(params);
		}
		#getPull() {
			return main_core.Reflection.getClass('BX.PULL');
		}
	}

	const EDITOR_INIT_EVENT = 'BX.Crm.EntityEditor:onInit';
	const MENU_BAR_OPEN_FORM_CHANGE_EVENT = 'BX.Crm.Timeline.MenuBar:onOpenFormChange';
	function getGlobal(name) {
		return main_core.Reflection.getClass(name);
	}
	function findEditor(editorGuid) {
		return getGlobal('BX.Crm.EntityEditor')?.get(editorGuid) ?? null;
	}
	function findTabManager(tabManagerId) {
		return getGlobal('BX.Crm.EntityDetailTabManager')?.items?.[tabManagerId] ?? null;
	}
	function findMenuBar(menuBarId) {
		const menuBar = getGlobal('BX.Crm.Timeline.MenuBar')?.getById?.(menuBarId) ?? null;
		return main_core.Type.isFunction(menuBar?.destroy) ? menuBar : null;
	}
	function createCardPorts(params) {
		return {
			entityTypeId: params.entityTypeId,
			entityId: params.entityId,
			editorGuid: params.editorGuid,
			categoryChangerTarget: params.categoryChangerTarget,
			getEditor: () => findEditor(params.editorGuid),
			getTabManager: () => findTabManager(params.tabManagerId),
			getProgressControl: () => {
				return getGlobal('BX.Crm.EntityDetailProgressControl')?.items?.[params.progressBarId ?? ''] ?? null;
			},
			getProgressBarRoot: () => document.querySelector('[data-role="crm-entity-progressbar"]'),
			getMenuBar: () => findMenuBar(params.menuBarId),
			getMenuBarRoot: () => document.getElementById(`${params.menuBarId}_editors_container`)?.parentElement ?? null,
			rerenderCategoryChanger: (target, changerParams) => {
				getGlobal('BX.Crm.ItemDetailsComponent.PageTitle.CategoryChanger')?.rerenderToTarget?.(target, changerParams);
			}
		};
	}
	function getTabIds(tabManagerId, defaultTabIds) {
		const items = findTabManager(tabManagerId)?._items;
		if (!main_core.Type.isArray(items)) {
			return [];
		}
		const tabIds = items.map(item => item.getId());
		return [...defaultTabIds.filter(id => tabIds.includes(id)), ...tabIds.filter(id => !defaultTabIds.includes(id))];
	}
	function hasOpenMenuForm(menuBarId) {
		return Boolean(getGlobal('BX.Crm.Timeline.MenuBar')?.getById?.(menuBarId)?.hasOpenForm?.());
	}
	function subscribeMenuFormClose(menuBarId, onClose) {
		const handler = event => {
			const {
				id,
				hasOpenForm
			} = event.getData() ?? {};
			if (id === menuBarId && hasOpenForm === false) {
				onClose();
			}
		};
		main_core_events.EventEmitter.subscribe(MENU_BAR_OPEN_FORM_CHANGE_EVENT, handler);
		return () => {
			main_core_events.EventEmitter.unsubscribe(MENU_BAR_OPEN_FORM_CHANGE_EVENT, handler);
		};
	}
	class ViewSync extends ViewSync$1 {
		#onEditorInit = null;
		static create(params) {
			let sync = null;
			const viewEvents = new ViewEventHandler({
				viewTag: params.viewPullTag,
				onViewEvent: eventParams => sync?.onViewEvent(eventParams)
			});
			const card = createCardPorts(params);
			const editor = findEditor(params.editorGuid);
			sync = new ViewSync({
				params,
				editor,
				notification: new UpdateNotification(),
				viewEvents,
				applyLayout: layout => applyLayout(layout, card),
				applyTabOrder: order => card.getTabManager()?.applyOrder?.(order),
				getTabIds: () => getTabIds(params.tabManagerId, params.tabIds ?? []),
				hasOpenMenuForm: () => hasOpenMenuForm(params.menuBarId),
				subscribeMenuFormClose: onClose => subscribeMenuFormClose(params.menuBarId, onClose)
			});
			if (!editor) {
				sync.#waitForEditor(params.editorGuid);
			}
			viewEvents.subscribe();
			return sync;
		}
		destroy() {
			this.#stopWaitingForEditor();
			super.destroy();
		}
		#waitForEditor(editorGuid) {
			this.#onEditorInit = sender => {
				if (sender?.getId?.() === editorGuid) {
					this.#stopWaitingForEditor();
					this.attachEditor(sender);
				}
			};
			main_core.addCustomEvent(window, EDITOR_INIT_EVENT, this.#onEditorInit);
		}
		#stopWaitingForEditor() {
			if (this.#onEditorInit) {
				main_core.removeCustomEvent(window, EDITOR_INIT_EVENT, this.#onEditorInit);
				this.#onEditorInit = null;
			}
		}
	}

	exports.ViewSync = ViewSync;

})(this.BX.Crm.EntityDetails = this.BX.Crm.EntityDetails || {}, BX, BX.Event, BX.UI.Notification);
//# sourceMappingURL=view-sync.bundle.js.map
