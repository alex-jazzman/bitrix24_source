/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, pull_queuemanager, pull_client, ui_dialogs_messagebox, crm_autorun, main_sidepanel, ui_designTokens, ui_iconSet_outline, ui_notification, ui_vue3_mixins_locMixin, ui_vue3, ui_system_alert_vue, ui_system_alert, ui_vue3_components_button, ui_vue3_components_switcher, ui_system_typography_vue, ui_system_chip_vue, ui_vue3_components_popup, ui_system_radiobutton_vue, ui_system_radiobutton, ui_system_checkbox_vue, ui_system_checkbox, ui_system_input_vue, ui_system_skeleton_vue, ui_system_dialog, ui_buttons, ui_iconSet_api_vue, ui_progressbar, ui_a11y, ui_vue3_components_hint, crm_merger_batchmergemanager) {
	'use strict';

	const EventName = Object.freeze({
		RunFinished: 'crm:duplicate-search:run-finished'
	});

	const MODULE_ID = 'crm';
	const COMMAND = 'duplicateSearch.runFinished';
	function subscribe() {
		const pullClient = BX.PULL;
		if (!pullClient) {
			return;
		}
		pullClient.subscribe({
			moduleId: MODULE_ID,
			command: COMMAND,
			callback: params => {
				if (main_core.Type.isStringFilled(params.eventId) && pull_queuemanager.QueueManager.eventIds.has(params.eventId)) {
					return;
				}
				main_core_events.EventEmitter.emit(EventName.RunFinished, params);
			}
		});
	}
	subscribe();

	class ExclusionBatchManager extends crm_autorun.BatchManager {
		#selection = null;
		#preparedByRequestId = new Map();
		#entityTypeId = 0;
		#preparing = null;
		#prepared = null;
		#preparationCancelled = false;
		#cancelPreparation = null;
		#onProgress = null;
		constructor(id, settings) {
			const message = key => (main_core.Loc.getMessage(key) ?? '').replace('#COUNT#', '#number#');
			super(id, {
				...settings,
				reliableLifecycle: true,
				enableGridReload: false,
				enableGridFilter: false,
				enableProgressLayout: false,
				enableSummaryLayout: false,
				messages: {
					title: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_TITLE'),
					summaryCaption: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_TITLE'),
					summarySucceeded: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED'),
					summaryFailed: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED'),
					summaryUnprocessed: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED'),
					summarySelectionChanged: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_ESTIMATE')
				}
			});
			this.#entityTypeId = Number(settings.entityTypeId) || 0;
			this.#onProgress = settings.onProgress ?? null;
		}
		getEventNamespacePostfix() {
			return 'DuplicateExclusionBatchManager';
		}
		getIdPrefix() {
			return 'crm_duplicate_exclusion_batch';
		}
		getPrepareActionName() {
			return 'crm.v2.Duplicate.ExclusionBatch.prepare';
		}
		getProcessActionName() {
			return 'crm.v2.Duplicate.ExclusionBatch.process';
		}
		getCancelActionName() {
			return 'crm.v2.Duplicate.ExclusionBatch.cancel';
		}
		setSelection(selection) {
			this.#selection = {
				mode: selection.mode,
				entityIds: selection.mode === 'page' ? [...new Set(selection.entityIds)].sort((a, b) => a - b) : [],
				filter: {
					...selection.filter
				},
				requestId: selection.requestId
			};
		}
		getPrepareActionParams() {
			if (!this.#selection) {
				return {};
			}
			const params = {
				gridId: this.getGridId(),
				entityTypeId: this.#entityTypeId,
				mode: this.#selection.mode,
				filter: this.#selection.filter,
				requestId: this.#selection.requestId
			};
			if (this.#selection.mode === 'page') {
				params.entityIds = this.#selection.entityIds;
			}
			return params;
		}
		prepareOnly(params = this.getPrepareActionParams()) {
			const requestId = this.#selection?.requestId;
			if (!requestId) {
				return Promise.reject(new Error('Missing exclusion batch request id'));
			}
			const existing = this.#preparedByRequestId.get(requestId);
			if (existing) {
				return existing;
			}
			const preparation = this.#prepareUntilReady(params).catch(error => {
				this.#preparedByRequestId.delete(requestId);
				throw error;
			});
			this.#preparing = preparation;
			this.#preparedByRequestId.set(requestId, preparation);
			return preparation;
		}
		async #prepareUntilReady(params) {
			this.#prepared = await super.prepareOnly(params);
			this.#onProgress?.(this.#prepared);
			if (this.#prepared.status === 'PREPARING' && !this.#preparationCancelled) {
				return this.#prepareUntilReady(params);
			}
			return this.#preparationCancelled ? {
				...this.#prepared,
				status: 'STOPPED'
			} : this.#prepared;
		}
		cancelAndWait() {
			if (this.isRunning()) {
				return super.cancelAndWait();
			}
			if (this.#cancelPreparation) {
				return this.#cancelPreparation;
			}
			this.#preparationCancelled = true;
			this.#cancelPreparation = this.#cancelPrepared().catch(error => {
				this.#cancelPreparation = null;
				throw error;
			});
			return this.#cancelPreparation;
		}
		async #cancelPrepared() {
			await this.#preparing?.catch(() => null);
			if (!this.#prepared?.hash) {
				return null;
			}
			const response = await main_core.ajax.runAction(this.getCancelActionName(), {
				data: {
					params: {
						hash: this.#prepared.hash
					}
				}
			});
			const snapshot = response.data ?? {};
			this.setTerminalSnapshot(snapshot);
			return snapshot;
		}
	}

	const Action = Object.freeze({
		StartRun: 'crm.v2.Duplicate.Search.startRun',
		GetRunState: 'crm.v2.Duplicate.Search.getRunState',
		StopRun: 'crm.v2.Duplicate.Search.stopRun',
		GetResult: 'crm.v2.Duplicate.Search.getResult',
		DismissItem: 'crm.v2.Duplicate.Search.dismissItem',
		GetRuleFields: 'crm.v2.Duplicate.Search.getRuleFields',
		GetDefaultRule: 'crm.v2.Duplicate.Search.getDefaultRule',
		GetTemplates: 'crm.v2.Duplicate.Search.getTemplates',
		SaveTemplate: 'crm.v2.Duplicate.Search.saveTemplate',
		DeleteTemplate: 'crm.v2.Duplicate.Search.deleteTemplate',
		GetGroupItems: 'crm.v2.Duplicate.Search.getGroupItems',
		GetGroupFields: 'crm.v2.Duplicate.Search.getGroupFields',
		RefreshGroup: 'crm.v2.Duplicate.Search.refreshGroup',
		GetExclusions: 'crm.v2.Duplicate.Search.getExclusions',
		GetExclusionGridUrl: 'crm.v2.Duplicate.Search.getExclusionGridUrl',
		GetExclusionCount: 'crm.v2.Duplicate.Search.getExclusionCount',
		RestoreExclusion: 'crm.v2.Duplicate.Search.restoreExclusion'
	});

	function ruleToDto(rule) {
		return rule.map(condition => ({
			...condition
		}));
	}
	class SearchServiceError extends Error {
		code;
		customData;
		constructor(code, message, customData = null) {
			super(message);
			this.code = code;
			this.customData = customData;
		}
	}
	function toServiceError(rejection) {
		const ajaxError = extractFirstError(rejection);
		if (ajaxError === null) {
			return new SearchServiceError('DUPLICATE_SEARCH_TRANSPORT_ERROR', main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_ERROR_TRANSPORT') ?? String(rejection));
		}
		return new SearchServiceError(String(ajaxError.code), ajaxError.message, ajaxError.customData ?? null);
	}
	function extractFirstError(rejection) {
		if (!main_core.Type.isObject(rejection)) {
			return null;
		}
		const errors = rejection.errors;
		if (!Array.isArray(errors) || errors.length === 0) {
			return null;
		}
		return errors[0];
	}

	async function call(action, data) {
		try {
			const response = await main_core.ajax.runAction(action, {
				data
			});
			return response.data;
		} catch (rejection) {
			throw toServiceError(rejection);
		}
	}
	class SearchService {
		queue(entityTypeId, gridId, entityIds, rule, autoMerge) {
			const data = {
				entityTypeId,
				gridId,
				rule: ruleToDto(rule),
				autoMerge
			};
			if (Array.isArray(entityIds) && entityIds.length > 0) {
				data.entityIds = entityIds;
			}
			return call(Action.StartRun, data);
		}
		getState(runId, entityTypeId) {
			return call(Action.GetRunState, {
				runId,
				entityTypeId
			});
		}
		stop(runId) {
			return call(Action.StopRun, {
				runId
			});
		}
		loadResult(runId, afterGroupId, afterGroupOrderId, limit) {
			return call(Action.GetResult, {
				runId,
				afterGroupId,
				afterGroupOrderId,
				limit
			});
		}
		dismiss(entityTypeId, runId, groupId, entityId) {
			return call(Action.DismissItem, {
				entityTypeId,
				runId,
				groupId,
				entityId
			});
		}
		refreshGroup(runId, groupId) {
			return call(Action.RefreshGroup, {
				runId,
				groupId
			});
		}
		loadFields(entityTypeId) {
			return call(Action.GetRuleFields, {
				entityTypeId
			});
		}
		loadDefaultRule(entityTypeId) {
			return call(Action.GetDefaultRule, {
				entityTypeId
			});
		}
		loadTemplates(entityTypeId) {
			return call(Action.GetTemplates, {
				entityTypeId
			});
		}
		saveTemplate(entityTypeId, title, rule) {
			return call(Action.SaveTemplate, {
				entityTypeId,
				title,
				rule: ruleToDto(rule)
			});
		}
		deleteTemplate(templateId) {
			return call(Action.DeleteTemplate, {
				templateId
			});
		}
		loadGroupItems(runId, groupId, afterEntityId, limit) {
			return call(Action.GetGroupItems, {
				runId,
				groupId,
				afterEntityId,
				limit
			});
		}
		loadGroupFields(runId, groupId, entityIds) {
			return call(Action.GetGroupFields, {
				runId,
				groupId,
				entityIds
			});
		}
		loadExclusions(entityTypeId, query) {
			return call(Action.GetExclusions, {
				entityTypeId,
				filter: query.filter,
				sortBy: query.sortBy,
				direction: query.direction,
				pageSize: query.pageSize,
				cursor: query.cursor
			});
		}
		getExclusionCount(entityTypeId, filter = {}) {
			return call(Action.GetExclusionCount, {
				entityTypeId,
				filter
			});
		}
		getExclusionGridUrl(entityTypeId) {
			return call(Action.GetExclusionGridUrl, {
				entityTypeId
			});
		}
		restoreExclusion(entityTypeId, entityId) {
			return call(Action.RestoreExclusion, {
				entityTypeId,
				entityId
			});
		}
	}
	const searchService = new SearchService();

	const ErrorCode = {
		Restricted: 'DUPLICATE_SEARCH_RESTRICTED',
		TypeUnknown: 'DUPLICATE_SEARCH_TYPE_UNKNOWN',
		AccessDenied: 'DUPLICATE_SEARCH_ACCESS_DENIED',
		RuleEmpty: 'DUPLICATE_SEARCH_RULE_EMPTY',
		RuleLimitExceeded: 'DUPLICATE_SEARCH_RULE_LIMIT_EXCEEDED',
		RuleFieldUnknown: 'DUPLICATE_SEARCH_RULE_FIELD_UNKNOWN',
		StrictnessNotAllowed: 'DUPLICATE_SEARCH_STRICTNESS_NOT_ALLOWED',
		RunAlreadyActive: 'DUPLICATE_SEARCH_RUN_ALREADY_ACTIVE',
		QueueBusy: 'DUPLICATE_SEARCH_QUEUE_BUSY',
		RunNotFound: 'DUPLICATE_SEARCH_RUN_NOT_FOUND',
		RunAlreadyFinished: 'DUPLICATE_SEARCH_RUN_ALREADY_FINISHED',
		TemplateNotFound: 'DUPLICATE_SEARCH_TEMPLATE_NOT_FOUND',
		ItemsLimitExceeded: 'DUPLICATE_SEARCH_ITEMS_LIMIT_EXCEEDED',
		RefreshLimitExceeded: 'DUPLICATE_SEARCH_RESULT_REFRESH_LIMIT_EXCEEDED'
	};

	const ErrorBranch = Object.freeze({
		Restricted: 'restricted',
		Message: 'message',
		RuleEmpty: 'ruleEmpty',
		RuleFieldUnknown: 'ruleFieldUnknown',
		StrictnessNotAllowed: 'strictnessNotAllowed',
		RunAlreadyActive: 'runAlreadyActive',
		QueueBusy: 'queueBusy',
		RunNotFound: 'runNotFound',
		RunAlreadyFinished: 'runAlreadyFinished',
		TemplateNotFound: 'templateNotFound',
		ItemsLimitExceeded: 'itemsLimitExceeded',
		RefreshLimitExceeded: 'refreshLimitExceeded',
		Unknown: 'unknown'
	});
	function resolveErrorView(error) {
		const {
			code,
			message,
			customData
		} = error;
		switch (code) {
			case ErrorCode.Restricted:
				return {
					branch: ErrorBranch.Restricted,
					message
				};
			case ErrorCode.TypeUnknown:
			case ErrorCode.AccessDenied:
			case ErrorCode.RuleLimitExceeded:
				return {
					branch: ErrorBranch.Message,
					message
				};
			case ErrorCode.RuleEmpty:
				return {
					branch: ErrorBranch.RuleEmpty,
					message
				};
			case ErrorCode.RuleFieldUnknown:
				{
					const data = customData;
					return {
						branch: ErrorBranch.RuleFieldUnknown,
						message,
						missingFieldIds: data?.missingFieldIds ?? []
					};
				}
			case ErrorCode.StrictnessNotAllowed:
				{
					const data = customData;
					return {
						branch: ErrorBranch.StrictnessNotAllowed,
						message,
						fieldId: data?.fieldId ?? '',
						allowedStrictness: data?.allowedStrictness ?? []
					};
				}
			case ErrorCode.RunAlreadyActive:
				{
					const data = customData;
					return {
						branch: ErrorBranch.RunAlreadyActive,
						message,
						activeRun: data?.activeRun ?? null
					};
				}
			case ErrorCode.QueueBusy:
				return {
					branch: ErrorBranch.QueueBusy,
					message
				};
			case ErrorCode.RunNotFound:
				return {
					branch: ErrorBranch.RunNotFound,
					message
				};
			case ErrorCode.RunAlreadyFinished:
				return {
					branch: ErrorBranch.RunAlreadyFinished,
					message
				};
			case ErrorCode.TemplateNotFound:
				return {
					branch: ErrorBranch.TemplateNotFound,
					message
				};
			case ErrorCode.RefreshLimitExceeded:
				return {
					branch: ErrorBranch.RefreshLimitExceeded,
					message
				};
			case ErrorCode.ItemsLimitExceeded:
				{
					const data = customData;
					return {
						branch: ErrorBranch.ItemsLimitExceeded,
						message,
						limit: data?.limit ?? null
					};
				}
			default:
				return {
					branch: ErrorBranch.Unknown,
					message
				};
		}
	}

	const generations = new Map();
	async function loadExclusionCount(typeId) {
		if (!Number.isInteger(typeId) || typeId <= 0) {
			return {
				type: 'error'
			};
		}
		const generation = (generations.get(typeId) ?? 0) + 1;
		generations.set(typeId, generation);
		try {
			const result = await searchService.getExclusionCount(typeId);
			if (generations.get(typeId) !== generation) {
				return {
					type: 'stale'
				};
			}
			return {
				type: 'success',
				count: result.count
			};
		} catch (error) {
			if (generations.get(typeId) !== generation) {
				return {
					type: 'stale'
				};
			}
			if (error instanceof SearchServiceError && resolveErrorView(error).branch === ErrorBranch.Restricted) {
				return {
					type: 'restricted'
				};
			}
			return {
				type: 'error'
			};
		}
	}

	async function loadExclusions(model, typeId, query, canApply = () => true) {
		const state = model;
		if (!Number.isInteger(typeId) || typeId <= 0 || ![20, 50, 100].includes(query.pageSize)) {
			state.error = 'INVALID_ARGUMENT';
			return false;
		}
		const generation = state.readGeneration;
		state.loading = true;
		try {
			const page = await searchService.loadExclusions(typeId, query);
			return canApply() && state.applyPage(page, generation);
		} catch (error) {
			if (!state.isDisposed && generation === state.readGeneration && canApply()) {
				state.loading = false;
				state.error = error instanceof SearchServiceError ? error.code : 'DUPLICATE_SEARCH_TRANSPORT_ERROR';
			}
			return false;
		}
	}

	const batchStates = new WeakMap();
	let requestCounter = 0;
	function serializeFilter(model) {
		const {
			entityId,
			name
		} = model.query.filter;
		return JSON.stringify({
			entityId,
			name
		});
	}
	function getOrCreateState(model, typeId, gridId, mode, filter, entityIds, dependencies) {
		const existing = batchStates.get(model);
		const ids = JSON.stringify(entityIds);
		if (existing && existing.filter === filter && existing.entityIds === ids && existing.mode === mode && existing.typeId === typeId && existing.gridId === gridId) {
			existing.onTerminal = dependencies.onTerminal ?? existing.onTerminal;
			existing.onUpdate = dependencies.onUpdate ?? existing.onUpdate;
			return existing;
		}
		if (existing) {
			existing.disposed = true;
			void existing.manager.cancelAndWait().then(() => existing.manager.destroy?.()).catch(() => {});
			clearPrepared(model);
		}
		requestCounter++;
		const requestId = `crm-exclusion-${typeId}-${requestCounter}-${Date.now()}`;
		let state = null;
		const manager = (dependencies.createManager ?? ((id, settings) => new ExclusionBatchManager(id, settings)))(`exclusion-${gridId}-${requestCounter}`, {
			gridId,
			entityTypeId: typeId,
			container: dependencies.containerId ?? gridId,
			reliableLifecycle: true,
			onProgress: snapshot => {
				if (state && batchStates.get(model) === state && !state.disposed) {
					model.applyBatch(snapshot);
					state.onUpdate?.();
				}
			}
		});
		state = {
			manager,
			prepared: null,
			requestId,
			filter,
			entityIds: ids,
			mode,
			started: false,
			stopping: false,
			disposed: false,
			typeId,
			gridId,
			outcome: {},
			preparePromise: null,
			terminalPromise: null,
			completionHandler: null,
			onTerminal: dependencies.onTerminal ?? null,
			onUpdate: dependencies.onUpdate ?? null
		};
		batchStates.set(model, state);
		return state;
	}
	function clearPrepared(model) {
		const list = model;
		const state = batchStates.get(list);
		if (state?.completionHandler) {
			main_core.removeCustomEvent(window, `${state.manager.getEventNamespace()}:onProcessComplete`, state.completionHandler);
		}
		batchStates.delete(list);
		list.preparedSelection = null;
		list.batchSnapshot = null;
	}
	async function prepareBatch(model, typeId, gridId, dependencies = {}) {
		const list = model;
		const mode = list.selectionMode;
		if (!Number.isInteger(typeId) || typeId <= 0 || !gridId || !mode) {
			return {
				type: 'invalid'
			};
		}
		const entityIds = mode === 'page' ? [...list.selectedPageIds].sort((a, b) => a - b) : [];
		if (mode === 'page' && entityIds.length === 0) {
			return {
				type: 'invalid'
			};
		}
		const filter = serializeFilter(list);
		const state = getOrCreateState(list, typeId, gridId, mode, filter, entityIds, dependencies);
		if (state.prepared) {
			return state.outcome;
		}
		if (state.preparePromise) {
			await state.preparePromise;
			return state.outcome;
		}
		state.manager.setSelection({
			mode,
			entityIds,
			filter: list.query.filter,
			requestId: state.requestId
		});
		state.preparePromise = state.manager.prepareOnly();
		const prepared = await state.preparePromise.catch(error => {
			state.preparePromise = null;
			if (state.stopping && !state.disposed && batchStates.get(list) === state) {
				return {
					status: 'STOPPED'
				};
			}
			throw error;
		});
		state.preparePromise = null;
		if (batchStates.get(list) !== state || state.stopping || state.disposed || prepared.status === 'STOPPED') {
			return {
				type: 'stopped'
			};
		}
		state.prepared = prepared;
		list.preparedSelection = Object.freeze({
			mode,
			entityIds: Object.freeze(entityIds),
			filter
		});
		list.applyBatch({
			hash: prepared.hash,
			status: 'PREPARED',
			preparationComplete: true,
			preparedCount: prepared.preparedCount,
			succeededCount: 0,
			failedCount: 0,
			unprocessedCount: prepared.preparedCount
		});
		state.onUpdate?.();
		if (mode === 'all') {
			state.outcome = {
				type: prepared.preparedCount === 0 ? 'empty' : 'confirmation',
				count: prepared.preparedCount
			};
			if (prepared.preparedCount === 0) {
				state.manager.destroy?.();
				clearPrepared(list);
				list.clearSelection();
			}
			return state.outcome;
		}
		bindCompletion(list, state);
		state.started = state.manager.runPrepared(prepared);
		state.outcome = {
			type: state.started ? 'started' : 'error'
		};
		return state.outcome;
	}
	function confirmAndStart(model, confirmed = true) {
		const state = batchStates.get(model);
		if (!state || state.mode !== 'all' || state.stopping || state.disposed) {
			return {
				type: 'invalid'
			};
		}
		if (state.filter !== serializeFilter(model)) {
			void stopBatch(model);
			return {
				type: 'stale'
			};
		}
		const prepared = state.prepared;
		if (!confirmed || !prepared || prepared.preparedCount === 0) {
			void stopBatch(model);
			return {
				type: confirmed ? 'empty' : 'declined'
			};
		}
		bindCompletion(model, state);
		state.started = state.manager.runPrepared(prepared);
		state.outcome = {
			type: state.started ? 'started' : 'error'
		};
		return state.outcome;
	}
	async function stopBatch(model) {
		const state = batchStates.get(model);
		if (!state) {
			return null;
		}
		state.stopping = true;
		try {
			const terminal = await state.manager.cancelAndWait();
			await applyTerminal(model, state, terminal ?? {});
			return terminal;
		} catch (error) {
			state.stopping = false;
			throw error;
		}
	}
	async function disposeBatch(model) {
		const state = batchStates.get(model);
		if (!state) {
			return;
		}
		state.disposed = true;
		state.onUpdate = null;
		state.onTerminal = null;
		clearPrepared(model);
		try {
			await state.manager.cancelAndWait();
			state.manager.destroy?.();
		} catch {
			state.manager.destroy?.();
			clearPrepared(model);
		}
	}
	function bindCompletion(model, state) {
		const batchState = state;
		if (batchState.completionHandler) {
			return;
		}
		batchState.completionHandler = manager => {
			if (manager !== batchState.manager || batchState.disposed || batchStates.get(model) !== batchState) {
				return;
			}
			void applyTerminal(model, batchState, manager.getTerminalSnapshot());
		};
		main_core.addCustomEvent(window, `${batchState.manager.getEventNamespace()}:onProcessComplete`, batchState.completionHandler);
	}
	async function applyTerminal(model, state, terminal) {
		const batchState = state;
		if (!batchState.terminalPromise) {
			batchState.terminalPromise = applyTerminalOnce(model, batchState, terminal);
		}
		return batchState.terminalPromise;
	}
	async function applyTerminalOnce(model, state, terminal) {
		if (state.disposed || model.isDisposed) {
			return;
		}
		model.clearSelection();
		if (state.started) {
			model.reset(model.query);
		}
		clearPrepared(model);
		state.manager.destroy?.();
		model.applyBatch(terminal);
		state.onTerminal?.();
		if (state.started) {
			void refreshTerminalList(model, state);
		}
	}
	async function refreshTerminalList(model, state) {
		const list = model;
		const generation = list.readGeneration;
		const canApply = () => !list.isDisposed && generation === list.readGeneration && !batchStates.has(list);
		const read = loadExclusions(list, state.typeId, list.query, canApply);
		state.onUpdate?.();
		try {
			await Promise.all([read.then(() => {
				if (canApply()) {
					state.onUpdate?.();
				}
			}), loadExclusionCount(state.typeId).then(result => {
				if (result.type === 'success' && canApply()) {
					list.count = result.count;
				}
			})]);
		} catch {
			if (canApply()) {
				list.error = 'DUPLICATE_SEARCH_TRANSPORT_ERROR';
			}
		} finally {
			if (canApply()) {
				state.onUpdate?.();
			}
		}
	}

	class ExclusionList {
		static MAX_PAGE_SELECTION = 100;
		items = [];
		query = {
			filter: {},
			sortBy: 'id',
			direction: 'asc',
			pageSize: 20,
			cursor: null
		};
		hasMore = false;
		readGeneration = 0;
		viewGeneration = 0;
		loading = false;
		count = null;
		error = null;
		pendingEntityIds = new Set();
		selectedPageIds = new Set();
		selectionMode = null;
		preparedSelection = null;
		batchSnapshot = null;
		#disposed = false;
		#removedEntityIds = new Set();
		get isDisposed() {
			return this.#disposed;
		}
		reset(query = this.query) {
			this.readGeneration++;
			this.viewGeneration++;
			this.items = [];
			this.query = {
				...query,
				cursor: null
			};
			this.hasMore = false;
			this.loading = false;
			this.error = null;
			this.selectedPageIds.clear();
			this.#removedEntityIds.clear();
			this.selectionMode = null;
			this.#disposed = false;
			return this.readGeneration;
		}
		applyPage(page, generation = this.readGeneration) {
			if (this.#disposed || generation !== this.readGeneration) {
				return false;
			}
			this.items = [...this.items, ...page.items.filter(item => !this.#removedEntityIds.has(item.entityId))];
			this.hasMore = page.hasMore;
			this.query = {
				...this.query,
				cursor: page.nextCursor
			};
			this.loading = false;
			this.error = null;
			this.viewGeneration++;
			return true;
		}
		removeItem(entityId) {
			this.#removedEntityIds.add(entityId);
			this.items = this.items.filter(item => item.entityId !== entityId);
			this.selectedPageIds.delete(entityId);
			this.viewGeneration++;
		}
		togglePage(entityIds, checked, canSelect = () => true) {
			const currentPage = new Map(this.items.map(item => [item.entityId, item]));
			for (const entityId of entityIds) {
				const item = currentPage.get(entityId);
				if (!item || !canSelect(item)) {
					continue;
				}
				if (checked) {
					if (!this.selectedPageIds.has(entityId) && this.selectedPageIds.size >= ExclusionList.MAX_PAGE_SELECTION) {
						continue;
					}
					this.selectedPageIds.add(entityId);
				} else {
					this.selectedPageIds.delete(entityId);
				}
			}
			this.selectionMode = this.selectedPageIds.size > 0 ? 'page' : null;
		}
		clearSelection() {
			this.selectedPageIds.clear();
			this.selectionMode = null;
			this.preparedSelection = null;
			this.batchSnapshot = null;
		}
		prepareSelection(mode, filter = '') {
			const value = Object.freeze({
				mode,
				entityIds: Object.freeze(mode === 'page' ? [...this.selectedPageIds] : []),
				filter
			});
			this.preparedSelection = value;
			this.selectionMode = mode;
			return value;
		}
		applyBatch(snapshot) {
			this.batchSnapshot = snapshot;
		}
		beginSingle(entityId) {
			if (this.pendingEntityIds.has(entityId)) {
				return false;
			}
			this.pendingEntityIds.add(entityId);
			return true;
		}
		endSingle(entityId) {
			this.pendingEntityIds.delete(entityId);
		}
		dispose() {
			this.#disposed = true;
			this.readGeneration++;
			this.viewGeneration++;
			this.items = [];
			this.loading = false;
			this.error = null;
			this.count = null;
			this.pendingEntityIds.clear();
			this.#removedEntityIds.clear();
			this.clearSelection();
		}
	}

	let activeModel = null;
	function hasActiveExclusionBatch() {
		return activeModel !== null;
	}
	function isActiveExclusionBatch(model) {
		return activeModel === model;
	}
	function activateExclusionBatch(model) {
		if (activeModel !== null) {
			return false;
		}
		activeModel = model;
		return true;
	}
	function finishExclusionBatch(model) {
		if (activeModel !== model) {
			return false;
		}
		activeModel = null;
		return true;
	}

	function readExclusionGridFilter(grid) {
		const value = grid?.querySelector('[data-crm-exclusion-filter]')?.dataset.crmExclusionFilter;
		if (value === undefined) {
			return null;
		}
		try {
			const filter = JSON.parse(value);
			if (filter === null || typeof filter !== 'object' || Array.isArray(filter) || Object.keys(filter).some(key => key !== 'entityId' && key !== 'name') || 'entityId' in filter && (!Number.isSafeInteger(filter.entityId) || filter.entityId <= 0) || 'name' in filter && typeof filter.name !== 'string') {
				return null;
			}
			return filter;
		} catch {
			return null;
		}
	}

	function renderExclusionBatchStatus(gridId, snapshot, active, onStop, stopping = false) {
		const grid = document.getElementById(gridId);
		const scope = grid?.parentElement;
		if (!grid || !scope) {
			return;
		}
		const status = getStatusNode(grid, scope, gridId);
		main_core.Dom.clean(status);
		if (!snapshot && active) {
			status.append(document.createTextNode(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOADING') ?? ''));
		} else {
			appendSnapshotContent(status, snapshot, active, stopping);
		}
		if (active) {
			appendStopControl(status, onStop, stopping);
		}
	}
	function getStatusNode(grid, scope, gridId) {
		let status = scope.querySelector(`[data-role="crm-duplicate-search-exclusion-batch-status"][data-grid-id="${gridId}"]`);
		if (status) {
			return status;
		}
		status = document.createElement('div');
		status.className = 'crm-duplicate-search-exclusion-batch-status ui-alert ui-alert-default';
		status.dataset.role = 'crm-duplicate-search-exclusion-batch-status';
		status.dataset.gridId = gridId;
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		grid.insertAdjacentElement('afterend', status);
		return status;
	}
	function appendSnapshotContent(status, snapshot, active, stopping) {
		const succeeded = snapshot?.succeededCount ?? 0;
		const failed = snapshot?.failedCount ?? 0;
		const unprocessed = snapshot?.unprocessedCount ?? snapshot?.preparedCount ?? 0;
		if (active) {
			status.append(document.createTextNode((main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_PROGRESS') ?? '').replace('#SUCCEEDED#', String(succeeded)).replace('#FAILED#', String(failed)).replace('#UNPROCESSED#', String(unprocessed))));
		} else {
			const summary = document.createElement('div');
			summary.textContent = [(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED') ?? '').replace('#COUNT#', String(succeeded)), (main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED') ?? '').replace('#COUNT#', String(failed)), (main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED') ?? '').replace('#COUNT#', String(unprocessed))].join('; ');
			status.append(summary);
		}
		if (stopping) {
			status.append(document.createTextNode(` ${main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING') ?? ''}`));
		}
		appendErrors(status, snapshot?.errors ?? []);
	}
	function appendErrors(status, errors) {
		for (const error of errors) {
			const errorNode = document.createElement('div');
			errorNode.textContent = error.message ?? '';
			status.append(errorNode);
		}
	}
	function appendStopControl(status, onStop, stopping) {
		const stop = document.createElement('button');
		stop.type = 'button';
		stop.className = 'ui-btn ui-btn-xs ui-btn-light-border';
		stop.textContent = stopping ? main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING') ?? '' : main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOP') ?? '';
		stop.disabled = stopping;
		main_core.Event.bind(stop, 'click', onStop);
		status.append(stop);
	}

	let initialized = false;
	function getSearchInput() {
		return document.querySelector('.main-ui-filter-search-filter');
	}
	function getGridContext() {
		const entityTypeId = Number(new URLSearchParams(window.location.search).get('entityTypeId'));
		if (!Number.isInteger(entityTypeId) || entityTypeId <= 0) {
			return null;
		}
		return {
			gridId: `CRM_DUPLICATE_SEARCH_EXCLUSIONS_${entityTypeId}`,
			entityTypeId
		};
	}
	function getBatchSelection() {
		const context = getGridContext();
		if (context === null) {
			return null;
		}
		const {
			gridId,
			entityTypeId
		} = context;
		const bx = window.BX;
		const grid = bx?.Main?.gridManager?.getInstanceById(gridId);
		const all = grid?.getActionsPanel()?.getForAllCheckbox()?.checked === true;
		const entityIds = (grid?.getRows().getSelectedIds() ?? []).map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
		if (!all && entityIds.length === 0) {
			return null;
		}
		const filter = readExclusionGridFilter(document.getElementById(gridId));
		if (filter === null) {
			return null;
		}
		return {
			gridId,
			entityTypeId,
			all,
			entityIds,
			filter
		};
	}
	function renderBatchStatus(gridId, model, active, stopping = false) {
		const stop = () => {
			renderBatchStatus(gridId, model, true, true);
			void stopBatch(model).catch(() => {
				if (!isActiveExclusionBatch(model)) {
					return;
				}
				notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
				renderBatchStatus(gridId, model, true);
			});
		};
		renderExclusionBatchStatus(gridId, model.batchSnapshot ?? null, active, stop, stopping);
	}
	function notify(message) {
		const bx = window.BX;
		bx?.UI?.Notification?.Center?.notify({
			content: message
		});
	}
	async function restoreSelected() {
		if (hasActiveExclusionBatch()) {
			return;
		}
		const selection = getBatchSelection();
		if (selection === null) {
			return;
		}
		const bx = window.BX;
		const model = new ExclusionList();
		model.query = {
			...model.query,
			filter: selection.filter
		};
		model.selectionMode = selection.all ? 'all' : 'page';
		model.selectedPageIds = new Set(selection.entityIds);
		activateExclusionBatch(model);
		try {
			const outcome = await prepareBatch(model, selection.entityTypeId, selection.gridId, {
				containerId: selection.gridId,
				onUpdate: () => {
					if (isActiveExclusionBatch(model)) {
						renderBatchStatus(selection.gridId, model, true);
					}
				},
				onTerminal: () => {
					if (!finishExclusionBatch(model)) {
						return;
					}
					renderBatchStatus(selection.gridId, model, false);
					bx?.Main?.gridManager?.reload(selection.gridId);
				}
			});
			const result = outcome;
			if (result.type === 'confirmation') {
				showConfirmAll(model, result.count ?? 0, selection.gridId);
			} else if (result.type === 'stopped') {
			} else if (result.type !== 'started') {
				finishExclusionBatch(model);
				await disposeBatch(model);
				if (result.type === 'error') {
					notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
				}
			}
		} catch {
			finishExclusionBatch(model);
			await disposeBatch(model);
			notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
		}
	}
	function showConfirmAll(model, count, gridId) {
		const messageBox = ui_dialogs_messagebox.MessageBox.create({
			title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TITLE') ?? '',
			message: main_core.Text.encode((main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TEXT') ?? '').replace('#COUNT#', String(count))),
			yesCaption: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM') ?? '',
			cancelCaption: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CANCEL') ?? '',
			buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_CANCEL,
			useAirDesign: true,
			onYes: () => {
				const started = confirmAndStart(model);
				if (started.type !== 'started') {
					void stopBatch(model).catch(() => {});
					notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
				}
				return true;
			},
			onCancel: () => {
				void stopBatch(model).catch(() => {
					notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
					renderBatchStatus(gridId, model, true);
				});
				return true;
			}
		});
		messageBox.show();
	}
	if (!initialized) {
		initialized = true;
		const bxApi = window.BX;
		bxApi?.addCustomEvent?.(window, 'Grid::beforeRequest', (_gridData, args) => {
			const context = getGridContext();
			const searchInput = getSearchInput();
			const requestData = args.data;
			if (context === null || !searchInput || args?.gridId !== context.gridId || !requestData) {
				return;
			}
			requestData.FIND = searchInput.value;
		});
		main_core.Event.bind(document, 'keydown', event => {
			const target = event.target;
			if (!(target instanceof HTMLInputElement) || !target.matches('.main-ui-filter-search-filter') || event.key !== 'Enter') {
				return;
			}
			event.preventDefault();
			const context = getGridContext();
			if (context === null) {
				return;
			}
			bxApi?.Main?.gridManager?.getInstanceById(context.gridId)?.reloadTable('POST', {
				FIND: target.value
			});
		});
		main_core_events.EventEmitter.subscribe('CRM:DuplicateSearchExclusions:restoreSelected', () => {
			void restoreSelected();
		});
		main_core.Event.bind(document, 'click', async event => {
			const target = event.target;
			if (!(target instanceof Element)) {
				return;
			}
			const button = target.closest('[data-role="crm-duplicate-search-exclusion-restore"]');
			if (!button || button.disabled) {
				return;
			}
			const entityId = Number(button.dataset.entityId);
			const entityTypeId = Number(button.dataset.entityTypeId);
			const gridId = button.dataset.gridId;
			if (!Number.isInteger(entityId) || entityId <= 0 || !Number.isInteger(entityTypeId) || entityTypeId <= 0) {
				return;
			}
			button.disabled = true;
			try {
				await searchService.restoreExclusion(entityTypeId, entityId);
				const bx = window.BX;
				if (gridId) {
					bx?.Main?.gridManager?.reload(gridId);
				}
				notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORED') ?? '');
			} catch {
				button.disabled = false;
				notify(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
			}
		});
	}

	const Strictness = Object.freeze({
		Exact: 'exact',
		Normalized: 'normalized',
		Partial: 'partial',
		Typo: 'typo'
	});
	const StrictnessOrder = Object.freeze([Strictness.Exact, Strictness.Normalized, Strictness.Partial, Strictness.Typo]);
	const DefaultStrictness = Strictness.Normalized;
	const StrictnessTitleLangKey = Object.freeze({
		[Strictness.Exact]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT',
		[Strictness.Normalized]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED',
		[Strictness.Partial]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL',
		[Strictness.Typo]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO'
	});
	const StrictnessExampleLangKey = Object.freeze({
		[Strictness.Exact]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT_EXAMPLE',
		[Strictness.Normalized]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED_EXAMPLE',
		[Strictness.Partial]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL_EXAMPLE',
		[Strictness.Typo]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO_EXAMPLE'
	});

	const MAX_RULE_CONDITIONS = 10;
	function canAddCondition(rule) {
		return rule.length < MAX_RULE_CONDITIONS;
	}
	function exceedsConditionLimit(rule) {
		return rule.length > MAX_RULE_CONDITIONS;
	}
	function createEmptyRule() {
		return [];
	}
	function pickDefaultStrictness(allowedStrictness) {
		if (allowedStrictness.includes(DefaultStrictness)) {
			return DefaultStrictness;
		}
		return allowedStrictness[0] ?? DefaultStrictness;
	}
	function addCondition(rule, fieldId, strictness) {
		if (!canAddCondition(rule) || rule.some(condition => condition.fieldId === fieldId)) {
			return rule;
		}
		return withFirstConditionUnjoined([...rule, {
			fieldId,
			strictness,
			isOrJoined: false
		}]);
	}
	function removeCondition(rule, fieldId) {
		const index = rule.findIndex(condition => condition.fieldId === fieldId);
		return removeConditionAtIndex(rule, index);
	}
	function removeConditionAtIndex(rule, index) {
		if (index < 0 || index >= rule.length) {
			return rule;
		}
		const successor = rule[index + 1];
		const promoted = rule[index].isOrJoined && successor !== undefined && !successor.isOrJoined ? rule.map((condition, position) => position === index + 1 ? {
			...condition,
			isOrJoined: true
		} : condition) : rule;
		return withFirstConditionUnjoined(promoted.filter((condition, position) => position !== index));
	}
	function setStrictness(rule, fieldId, strictness) {
		return rule.map(condition => condition.fieldId === fieldId ? {
			...condition,
			strictness
		} : condition);
	}
	function setJoiner(rule, index, isOrJoined) {
		if (index <= 0 || index >= rule.length) {
			return rule;
		}
		return rule.map((condition, position) => position === index ? {
			...condition,
			isOrJoined
		} : condition);
	}
	function fromDto(dto) {
		return withFirstConditionUnjoined(dto.map(condition => ({
			...condition
		})));
	}
	function withFirstConditionUnjoined(rule) {
		if (rule.length === 0 || !rule[0].isOrJoined) {
			return rule;
		}
		return [{
			...rule[0],
			isOrJoined: false
		}, ...rule.slice(1)];
	}

	function groupByFlag(items, startsGroup) {
		const groups = [];
		let current = [];
		items.forEach(item => {
			if (startsGroup(item)) {
				if (current.length > 0) {
					groups.push(current);
				}
				current = [item];
				return;
			}
			current.push(item);
		});
		if (current.length > 0) {
			groups.push(current);
		}
		return groups;
	}

	const supportedStrictness = [Strictness.Exact, Strictness.Normalized, Strictness.Partial];
	function projectSearchFields(fields) {
		return fields.flatMap(field => {
			const allowedStrictness = supportedStrictness.filter(strictness => {
				return field.allowedStrictness.includes(strictness);
			});
			return allowedStrictness.length > 0 ? [{
				...field,
				allowedStrictness
			}] : [];
		});
	}

	async function resetRule(entityTypeId) {
		try {
			const response = await searchService.loadDefaultRule(entityTypeId);
			return {
				status: 'success',
				rule: fromDto(response.rule)
			};
		} catch (error) {
			return {
				status: 'error',
				view: toErrorView(error)
			};
		}
	}
	async function loadRuleEditorData(entityTypeId) {
		try {
			const [fieldsResponse, templatesResponse] = await Promise.all([searchService.loadFields(entityTypeId), searchService.loadTemplates(entityTypeId)]);
			return {
				status: 'success',
				fields: projectSearchFields(fieldsResponse.fields),
				rule: Array.isArray(fieldsResponse.rule) ? fromDto(fieldsResponse.rule) : [],
				templates: templatesResponse.templates
			};
		} catch (error) {
			return {
				status: 'error',
				view: toErrorView(error)
			};
		}
	}
	function toErrorView(error) {
		if (error instanceof SearchServiceError) {
			return resolveErrorView(error);
		}
		return resolveErrorView({
			code: 'DUPLICATE_SEARCH_TRANSPORT_ERROR',
			message: String(error),
			customData: null
		});
	}

	function inspectRule(rule, fields) {
		const hints = [];
		if (rule.length > 0) {
			hints.push({
				type: 'emptyField'
			});
		}
		const fieldById = new Map(fields.map(field => [field.id, field]));
		for (const condition of rule) {
			if (fieldById.get(condition.fieldId)?.isLowCardinality === true) {
				hints.push({
					type: 'lowCardinality',
					fieldId: condition.fieldId
				});
			}
		}
		return hints;
	}

	async function startRun(entityTypeId, gridId, entityIds, rule, autoMerge) {
		try {
			const response = await searchService.queue(entityTypeId, gridId, entityIds, rule, autoMerge);
			return {
				type: 'started',
				run: toFreshRunSnapshot(response)
			};
		} catch (error) {
			return classify$7(error);
		}
	}
	function toFreshRunSnapshot(response) {
		return {
			runId: response.runId,
			state: response.state,
			processedItems: 0,
			totalItems: response.totalItems,
			totalEntities: null,
			resultIncomplete: false,
			incompleteBuckets: 0,
			foundGroups: 0,
			skippedBuckets: 0,
			updatedAt: '',
			isStalled: false,
			isAgentAlive: true,
			errorCode: null
		};
	}
	function classify$7(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		switch (view.branch) {
			case ErrorBranch.Restricted:
				return {
					type: 'restricted',
					message: view.message
				};
			case ErrorBranch.RuleEmpty:
				return {
					type: 'ruleEmpty',
					message: view.message
				};
			case ErrorBranch.RuleFieldUnknown:
				return {
					type: 'fieldUnknown',
					message: view.message,
					missingFieldIds: view.missingFieldIds
				};
			case ErrorBranch.StrictnessNotAllowed:
				return {
					type: 'strictnessNotAllowed',
					message: view.message,
					fieldId: view.fieldId,
					allowedStrictness: view.allowedStrictness
				};
			case ErrorBranch.RunAlreadyActive:
				return view.activeRun === null || view.activeRun.runId === null ? {
					type: 'error',
					message: view.message
				} : {
					type: 'started',
					run: {
						...view.activeRun,
						runId: view.activeRun.runId,
						state: view.activeRun.state
					}
				};
			case ErrorBranch.QueueBusy:
				return {
					type: 'queueBusy',
					message: view.message
				};
			default:
				return {
					type: 'error',
					message: view.message
				};
		}
	}

	const HintLangKey = Object.freeze({
		emptyField: 'CRM_DUPLICATE_SEARCH_HINT_EMPTY_FIELD',
		lowCardinality: 'CRM_DUPLICATE_SEARCH_HINT_LOW_CARDINALITY'
	});
	function hintTestId(hint) {
		switch (hint.type) {
			case 'emptyField':
				return 'crm-duplicate-search-rule-empty-hint';
			case 'lowCardinality':
				return `crm-duplicate-search-rule-cardinality-hint-${hint.fieldId}`;
			default:
				return '';
		}
	}
	const RuleHints = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchRuleHints',
		components: {
			Alert: ui_system_alert_vue.Alert,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			hints: {
				type: Array,
				default: () => []
			}
		},
		setup() {
			return {
				design: ui_system_alert.AlertDesign.tintedWarning
			};
		},
		methods: {
			langKey(hint) {
				return HintLangKey[hint.type];
			},
			testId: hintTestId
		},
		template: `
		<Alert
			v-for="hint in hints"
			:key="hint.type + ('fieldId' in hint ? hint.fieldId : '')"
			:design="design"
			:data-testid="testId(hint)"
			class="crm-duplicate-search-rule-hints__alert"
		>
			<TextSm tag="span">{{ loc(langKey(hint)) }}</TextSm>
		</Alert>
	`
	});

	const FieldType = Object.freeze({
		Phone: 'phone',
		Email: 'email',
		Requisite: 'requisite',
		Link: 'link'
	});

	const StrictnessSelect = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchStrictnessSelect',
		components: {
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			TextSm: ui_system_typography_vue.TextSm,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		props: {
			fieldId: {
				type: String,
				required: true
			},
			allowed: {
				type: Array,
				required: true
			},
			modelValue: {
				type: String,
				required: true
			},
			fixedReasonLangKey: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		computed: {
			orderedAllowed() {
				return orderAllowedStrictness(this.allowed);
			},
			group() {
				return `crm-duplicate-search-strictness-${this.fieldId}`;
			}
		},
		methods: {
			titleFor(level) {
				return this.loc(StrictnessTitleLangKey[level]);
			},
			exampleFor(level) {
				return this.loc(StrictnessExampleLangKey[level]);
			},
			handleSelect(level) {
				if (level !== this.modelValue) {
					this.$emit('update:modelValue', level);
				}
			}
		},
		template: `
		<div
			class="crm-duplicate-search-strictness-select"
			:data-testid="'crm-duplicate-search-rule-strictness-' + fieldId"
		>
			<div v-if="orderedAllowed.length <= 1" class="crm-duplicate-search-strictness-select__single">
				<TextSm tag="span">{{ titleFor(modelValue) }}</TextSm>
				<Text2Xs tag="span" class="crm-duplicate-search-strictness-select__example">{{ exampleFor(modelValue) }}</Text2Xs>
				<Text2Xs
					v-if="fixedReasonLangKey !== ''"
					tag="span"
					data-testid="crm-duplicate-search-rule-strictness-fixed-reason"
					class="crm-duplicate-search-strictness-select__reason"
				>{{ loc(fixedReasonLangKey) }}</Text2Xs>
			</div>
			<template v-else>
				<label
					v-for="level in orderedAllowed"
					:key="level"
					class="crm-duplicate-search-strictness-select__option"
				>
					<RadioButton
						:group="group"
						:modelValue="modelValue === level"
						@update:modelValue="handleSelect(level)"
					/>
					<span class="crm-duplicate-search-strictness-select__option-text">
						<TextSm tag="span">{{ titleFor(level) }}</TextSm>
						<Text2Xs tag="span" class="crm-duplicate-search-strictness-select__example">{{ exampleFor(level) }}</Text2Xs>
					</span>
				</label>
			</template>
		</div>
	`
	});
	function orderAllowedStrictness(allowed) {
		return StrictnessOrder.filter(level => allowed.includes(level));
	}

	function fixedReasonLangKey(field) {
		if (field.allowedStrictness.length > 1) {
			return '';
		}
		if (field.type === FieldType.Phone || field.type === FieldType.Email) {
			return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_CONTACT';
		}
		if (field.type === FieldType.Requisite) {
			return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_REQUISITE';
		}
		if (field.type === FieldType.Link) {
			return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LINK';
		}
		if (field.isLowCardinality) {
			return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LIST';
		}
		return '';
	}
	function popupIdFor(fieldId) {
		return `crm-duplicate-search-strictness-popup-${fieldId.replaceAll(/\W/g, '-')}`;
	}
	const CLOSE_DELAY_MS = 220;
	const StrictnessPopover = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchStrictnessPopover',
		components: {
			Chip: ui_system_chip_vue.Chip,
			Popup: ui_vue3_components_popup.Popup,
			StrictnessSelect
		},
		props: {
			field: {
				type: Object,
				required: true
			},
			modelValue: {
				type: String,
				required: true
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				chipSize: ui_system_chip_vue.ChipSize.Sm,
				changeableDesign: ui_system_chip_vue.ChipDesign.Outline,
				fixedDesign: ui_system_chip_vue.ChipDesign.OutlineNoAccent
			};
		},
		data() {
			return {
				isOpen: false,
				closeTimerId: 0
			};
		},
		computed: {
			isChangeable() {
				return this.field.allowedStrictness.length > 1;
			},
			triggerText() {
				return this.loc(StrictnessTitleLangKey[this.modelValue]);
			},
			reasonLangKey() {
				return fixedReasonLangKey(this.field);
			},
			triggerTitle() {
				return this.isChangeable ? this.loc('CRM_DUPLICATE_SEARCH_STRICTNESS_CHANGE') : this.loc('CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED');
			}
		},
		beforeUnmount() {
			this.cancelScheduledClose();
		},
		methods: {
			popupOptions() {
				return {
					id: popupIdFor(this.field.id),
					bindElement: this.$refs.trigger?.$el ?? null,
					className: 'crm-duplicate-search-strictness-popover__popup',
					width: 460,
					offsetTop: 2
				};
			},
			handlePointerEnter() {
				this.cancelScheduledClose();
				this.isOpen = true;
			},
			handlePointerLeave() {
				this.cancelScheduledClose();
				this.closeTimerId = setTimeout(() => {
					this.isOpen = false;
				}, CLOSE_DELAY_MS);
			},
			handleToggle() {
				this.cancelScheduledClose();
				this.isOpen = !this.isOpen;
			},
			handleClose() {
				this.cancelScheduledClose();
				this.isOpen = false;
			},
			cancelScheduledClose() {
				if (this.closeTimerId !== 0) {
					clearTimeout(this.closeTimerId);
					this.closeTimerId = 0;
				}
			},
			handleSelect(strictness) {
				this.$emit('update:modelValue', strictness);
			}
		},
		template: `
		<span class="crm-duplicate-search-strictness-popover">
			<Chip
				ref="trigger"
				:text="triggerText"
				:size="chipSize"
				:design="isChangeable ? changeableDesign : fixedDesign"
				:dropdown="isChangeable"
				:lock="!isChangeable"
				:data-testid="'crm-duplicate-search-rule-level-trigger-' + field.id"
				:aria-expanded="String(isOpen)"
				:title="triggerTitle"
				@click="handleToggle"
				@mouseenter="handlePointerEnter"
				@mouseleave="handlePointerLeave"
			/>

			<Popup v-if="isOpen" :options="popupOptions()" @close="handleClose">
				<div
					class="crm-duplicate-search-strictness-popover__panel"
					:data-testid="'crm-duplicate-search-rule-level-panel-' + field.id"
					@mouseenter="handlePointerEnter"
					@mouseleave="handlePointerLeave"
				>
					<StrictnessSelect
						:field-id="field.id"
						:allowed="field.allowedStrictness"
						:fixed-reason-lang-key="reasonLangKey"
						:model-value="modelValue"
						@update:model-value="handleSelect"
					/>
				</div>
			</Popup>
		</span>
	`
	});

	const ConditionRow = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchConditionRow',
		components: {
			Alert: ui_system_alert_vue.Alert,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button,
			StrictnessPopover,
			RuleHints
		},
		props: {
			index: {
				type: Number,
				required: true
			},
			condition: {
				type: Object,
				required: true
			},
			field: {
				type: Object,
				default: null
			},
			isMissing: {
				type: Boolean,
				default: false
			},
			hints: {
				type: Array,
				default: () => []
			},
			canSplit: {
				type: Boolean,
				default: false
			},
			canMerge: {
				type: Boolean,
				default: false
			}
		},
		emits: ['setStrictness', 'splitToNewSet', 'mergeIntoPreviousSet', 'removeCondition'],
		setup() {
			return {
				missingAlertDesign: ui_system_alert.AlertDesign.tintedAlert,
				moveButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT,
				moveButtonSize: ui_vue3_components_button.ButtonSize.EXTRA_SMALL
			};
		},
		computed: {
			title() {
				return this.field?.title ?? this.condition.fieldId;
			},
			moveLangKey() {
				return this.canMerge ? 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_MERGE' : 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_SPLIT';
			}
		},
		methods: {
			handleSetStrictness(strictness) {
				this.$emit('setStrictness', this.condition.fieldId, strictness);
			},
			handleMove() {
				this.$emit(this.canMerge ? 'mergeIntoPreviousSet' : 'splitToNewSet', this.condition.fieldId);
			},
			handleRemove() {
				this.$emit('removeCondition', this.index);
			}
		},
		template: `
		<div
			class="crm-duplicate-search-condition-row"
			:data-testid="'crm-duplicate-search-rule-condition-' + condition.fieldId"
		>
			<div class="crm-duplicate-search-condition-row__line">
				<TextSm accent tag="span" class="crm-duplicate-search-condition-row__title">{{ title }}</TextSm>

				<StrictnessPopover
					v-if="!isMissing && field"
					:field="field"
					:model-value="condition.strictness"
					@update:model-value="handleSetStrictness"
				/>

				<UiButton
					v-if="canSplit || canMerge"
					class="crm-duplicate-search-condition-row__move"
					:dataset="{ testid: 'crm-duplicate-search-rule-move-' + condition.fieldId }"
					:text="loc(moveLangKey)"
					:style="moveButtonStyle"
					:size="moveButtonSize"
					@click="handleMove"
				/>

				<UiButton
					v-if="isMissing"
					class="crm-duplicate-search-condition-row__remove"
					:dataset="{ testid: 'crm-duplicate-search-rule-remove-' + condition.fieldId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RULE_CONDITION_REMOVE')"
					:style="moveButtonStyle"
					:size="moveButtonSize"
					@click="handleRemove"
				/>
			</div>

			<Alert v-if="isMissing" :design="missingAlertDesign" class="crm-duplicate-search-condition-row__missing">
				<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_MISSING', { '#FIELD_ID#': condition.fieldId }) }}</TextSm>
			</Alert>

			<RuleHints :hints="hints" />
		</div>
	`
	});

	const SKELETON_ROW_COUNT = 6;
	const FieldPicker = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchFieldPicker',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox,
			BInput: ui_system_input_vue.BInput,
			BLine: ui_system_skeleton_vue.BLine,
			Alert: ui_system_alert_vue.Alert,
			UiButton: ui_vue3_components_button.Button,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			status: {
				type: String,
				required: true
			},
			fields: {
				type: Array,
				default: () => []
			},
			selectedFieldIds: {
				type: Array,
				required: true
			},
			canAddCondition: {
				type: Boolean,
				default: true
			},
			errorMessage: {
				type: String,
				default: ''
			}
		},
		emits: ['toggleField', 'retry'],
		setup() {
			return {
				inputDesign: ui_system_input_vue.InputDesign.LightGrey,
				alertDesign: ui_system_alert.AlertDesign.tintedAlert,
				retryButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				retryButtonSize: ui_vue3_components_button.ButtonSize.SMALL,
				skeletonRows: Array.from({
					length: SKELETON_ROW_COUNT
				}, (unusedValue, index) => index)
			};
		},
		data() {
			return {
				search: ''
			};
		},
		computed: {
			visibleFields() {
				return filterFields(this.fields, this.search);
			}
		},
		methods: {
			isSelected(fieldId) {
				return this.selectedFieldIds.includes(fieldId);
			},
			handleToggle(field) {
				if (!this.canAddCondition && !this.isSelected(field.id)) {
					return;
				}
				this.$emit('toggleField', field);
			},
			handleRetry() {
				this.$emit('retry');
			}
		},
		template: `
		<div class="crm-duplicate-search-field-picker">
			<BInput
				v-if="status !== 'error'"
				data-testid="crm-duplicate-search-rule-field-search"
				v-model="search"
				:design="inputDesign"
				withSearch
				:placeholder="loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_SEARCH_PLACEHOLDER')"
				class="crm-duplicate-search-field-picker__search"
			/>

			<Alert v-if="status === 'error'" :design="alertDesign" class="crm-duplicate-search-field-picker__error">
				<TextSm tag="div">{{ errorMessage }}</TextSm>
				<UiButton
					:text="loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_RETRY')"
					:style="retryButtonStyle"
					:size="retryButtonSize"
					@click="handleRetry"
				/>
			</Alert>

			<div v-else class="crm-duplicate-search-field-picker__viewport">
				<div v-if="status === 'loading'" class="crm-duplicate-search-field-picker__list">
					<div
						v-for="row in skeletonRows"
						:key="row"
						class="crm-duplicate-search-field-picker__skeleton-row"
					>
						<BLine :width="18" :height="18" :radius="4" />
						<BLine :width="180" :height="14" />
					</div>
				</div>

				<div v-else class="crm-duplicate-search-field-picker__list">
					<TextSm v-if="visibleFields.length === 0" tag="div" class="crm-duplicate-search-field-picker__empty">
						{{ loc(fields.length === 0
							? 'CRM_DUPLICATE_SEARCH_RULE_FIELD_CATALOG_EMPTY'
							: 'CRM_DUPLICATE_SEARCH_RULE_FIELD_EMPTY') }}
					</TextSm>
					<label
						v-for="field in visibleFields"
						:key="field.id"
						class="crm-duplicate-search-field-picker__row"
					>
						<Checkbox
							:data-testid="'crm-duplicate-search-rule-field-' + field.id"
							:modelValue="isSelected(field.id)"
							:disabled="!canAddCondition && !isSelected(field.id)"
							@update:modelValue="handleToggle(field)"
						/>
						<span class="crm-duplicate-search-field-picker__row-text">
							<TextSm tag="span">{{ field.title }}</TextSm>
							<Text2Xs v-if="field.isMultiple" tag="span" class="crm-duplicate-search-field-picker__multi-hint">
								{{ loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_MULTIPLE_HINT') }}
							</Text2Xs>
						</span>
					</label>
				</div>
			</div>
		</div>
	`
	});
	function filterFields(fields, query) {
		const normalized = query.trim().toLowerCase();
		if (normalized === '') {
			return [...fields];
		}
		return fields.filter(field => field.title.toLowerCase().includes(normalized));
	}

	function isTemplateSelectable(template) {
		return template.isApplicable;
	}
	function applyTemplate(template) {
		return fromDto(template.rule);
	}
	async function saveTemplate(entityTypeId, title, rule) {
		try {
			const response = await searchService.saveTemplate(entityTypeId, title, rule);
			return {
				status: 'success',
				templateId: response.templateId
			};
		} catch (error) {
			return {
				status: 'failure',
				outcome: classify$6(error)
			};
		}
	}
	async function deleteTemplate(templateId) {
		try {
			await searchService.deleteTemplate(templateId);
			return {
				status: 'success'
			};
		} catch (error) {
			return {
				status: 'failure',
				outcome: classify$6(error)
			};
		}
	}
	async function listTemplates(entityTypeId) {
		try {
			const response = await searchService.loadTemplates(entityTypeId);
			return {
				status: 'success',
				templates: response.templates
			};
		} catch (error) {
			return {
				status: 'failure',
				outcome: classify$6(error)
			};
		}
	}
	function classify$6(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		switch (view.branch) {
			case ErrorBranch.Restricted:
				return {
					type: 'restricted',
					message: view.message
				};
			case ErrorBranch.RuleEmpty:
				return {
					type: 'ruleEmpty',
					message: view.message
				};
			case ErrorBranch.StrictnessNotAllowed:
				return {
					type: 'strictnessNotAllowed',
					message: view.message,
					fieldId: view.fieldId,
					allowedStrictness: view.allowedStrictness
				};
			case ErrorBranch.TemplateNotFound:
				return {
					type: 'templateNotFound',
					message: view.message
				};
			default:
				return {
					type: 'error',
					message: view.message
				};
		}
	}

	function createDialogButton$1(options) {
		return new ui_buttons.Button(options);
	}
	const TemplateBar = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchTemplateBar',
		components: {
			UiButton: ui_vue3_components_button.Button,
			BInput: ui_system_input_vue.BInput,
			Alert: ui_system_alert_vue.Alert,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			templates: {
				type: Array,
				required: true
			},
			entityTypeId: {
				type: Number,
				required: true
			},
			hasRule: {
				type: Boolean,
				required: true
			},
			currentRule: {
				type: Array,
				required: true
			}
		},
		emits: ['apply', 'update:templates', 'restricted', 'fixStrictness'],
		setup() {
			return {
				inputDesign: ui_system_input_vue.InputDesign.LightGrey,
				panelButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				saveButtonStyle: ui_vue3_components_button.AirButtonStyle.FILLED,
				deleteButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_NO_ACCENT,
				buttonSize: ui_vue3_components_button.ButtonSize.SMALL,
				alertDesign: ui_system_alert.AlertDesign.tintedAlert,
				trashIcon: ui_iconSet_api_vue.Outline.TRASHCAN
			};
		},
		data() {
			return {
				isPanelOpen: false,
				newTitle: '',
				isSaving: false,
				saveErrorMessage: '',
				deletingId: null,
				listErrorMessage: '',
				replaceDialog: null
			};
		},
		computed: {
			ruleExceedsLimit() {
				return exceedsConditionLimit(this.currentRule);
			}
		},
		beforeUnmount() {
			this.closeReplaceDialog();
		},
		methods: {
			isSelectable(template) {
				return isTemplateSelectable(template);
			},
			togglePanel() {
				this.isPanelOpen = !this.isPanelOpen;
			},
			handleSelect(template) {
				if (!this.isSelectable(template)) {
					return;
				}
				if (this.hasRule) {
					this.confirmReplace(template);
					return;
				}
				this.doApply(template);
			},
			confirmReplace(template) {
				const dialog = ui_vue3.markRaw(new ui_system_dialog.Dialog({
					title: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TITLE'),
					content: main_core.Tag.render`<div>${this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TEXT')}</div>`,
					hasOverlay: true,
					rightButtons: [createDialogButton$1({
						text: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CONFIRM'),
						onclick: () => {
							this.closeReplaceDialog();
							this.doApply(template);
							return {};
						}
					}), createDialogButton$1({
						text: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CANCEL'),
						onclick: () => {
							this.closeReplaceDialog();
							return {};
						}
					})]
				}));
				this.replaceDialog = dialog;
				dialog.show();
			},
			closeReplaceDialog() {
				this.replaceDialog?.hide();
				this.replaceDialog = null;
			},
			doApply(template) {
				this.$emit('apply', applyTemplate(template));
				this.isPanelOpen = false;
			},
			async handleSave() {
				const title = this.newTitle.trim();
				if (title === '' || !this.hasRule || this.ruleExceedsLimit || this.isSaving) {
					return;
				}
				this.isSaving = true;
				this.saveErrorMessage = '';
				const result = await saveTemplate(this.entityTypeId, title, this.currentRule);
				this.isSaving = false;
				if (result.status === 'success') {
					this.newTitle = '';
					await this.reload();
					return;
				}
				const {
					outcome
				} = result;
				if (outcome.type === 'restricted') {
					this.$emit('restricted', outcome.message);
					return;
				}
				if (outcome.type === 'strictnessNotAllowed') {
					this.$emit('fixStrictness', {
						fieldId: outcome.fieldId,
						allowedStrictness: outcome.allowedStrictness
					});
				}
				this.saveErrorMessage = outcome.message;
			},
			async handleDelete(template) {
				if (this.deletingId !== null) {
					return;
				}
				this.deletingId = template.id;
				const result = await deleteTemplate(template.id);
				this.deletingId = null;
				if (result.status === 'success') {
					await this.reload();
					return;
				}
				if (result.outcome.type === 'templateNotFound') {
					await this.reload();
					return;
				}
				if (result.outcome.type === 'restricted') {
					this.$emit('restricted', result.outcome.message);
					return;
				}
				this.listErrorMessage = result.outcome.message;
			},
			async reload() {
				const result = await listTemplates(this.entityTypeId);
				if (result.status === 'success') {
					this.$emit('update:templates', result.templates);
					return;
				}
				if (result.outcome.type === 'restricted') {
					this.$emit('restricted', result.outcome.message);
					return;
				}
				this.listErrorMessage = result.outcome.message;
			},
			missingFieldsText(template) {
				return template.missingFieldIds.join(', ');
			}
		},
		template: `
		<div class="crm-duplicate-search-template-bar">
			<UiButton
				:dataset="{ testid: 'crm-duplicate-search-rule-template-select' }"
				:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SELECT')"
				:style="panelButtonStyle"
				:size="buttonSize"
				dropdown
				@click="togglePanel"
			/>

			<div v-if="isPanelOpen" class="crm-duplicate-search-template-bar__panel">
				<Alert v-if="listErrorMessage" :design="alertDesign">
					<TextSm tag="span">{{ listErrorMessage }}</TextSm>
				</Alert>

				<TextSm v-if="templates.length === 0" tag="div" class="crm-duplicate-search-template-bar__empty">
					{{ loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_EMPTY') }}
				</TextSm>

				<div
					v-for="template in templates"
					:key="template.id"
					class="crm-duplicate-search-template-bar__item"
					:class="{ 'crm-duplicate-search-template-bar__item--disabled': !isSelectable(template) }"
				>
					<div class="crm-duplicate-search-template-bar__item-main" @click="handleSelect(template)">
						<TextSm tag="span">{{ template.title }}</TextSm>
						<Text2Xs v-if="!isSelectable(template)" tag="span" class="crm-duplicate-search-template-bar__missing">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_NOT_APPLICABLE', { '#FIELDS#': missingFieldsText(template) }) }}
						</Text2Xs>
					</div>
					<UiButton
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_DELETE')"
						:style="deleteButtonStyle"
						:size="buttonSize"
						:left-icon="trashIcon"
						:loading="deletingId === template.id"
						collapsed
						@click="handleDelete(template)"
					/>
				</div>

				<div class="crm-duplicate-search-template-bar__save">
					<BInput
						v-model="newTitle"
						:design="inputDesign"
						:placeholder="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_TITLE_PLACEHOLDER')"
						stretched
					/>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-rule-template-save-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SAVE')"
						:style="saveButtonStyle"
						:size="buttonSize"
						:disabled="!hasRule || ruleExceedsLimit || newTitle.trim() === ''"
						:loading="isSaving"
						@click="handleSave"
					/>
				</div>
				<Alert v-if="saveErrorMessage" :design="alertDesign">
					<TextSm tag="span">{{ saveErrorMessage }}</TextSm>
				</Alert>
			</div>
		</div>
	`
	});

	function setHeadLangKey(conditionCount) {
		if (conditionCount === 1) {
			return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_ONE';
		}
		if (conditionCount === 2) {
			return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_TWO';
		}
		return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_MANY';
	}
	const RuleEditor = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchRuleEditor',
		components: {
			Alert: ui_system_alert_vue.Alert,
			UiButton: ui_vue3_components_button.Button,
			Switcher: ui_vue3_components_switcher.Switcher,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			FieldPicker,
			ConditionRow,
			RuleHints,
			TemplateBar
		},
		props: {
			entityTypeId: {
				type: Number,
				required: true
			},
			gridId: {
				type: String,
				required: true
			},
			entityIds: {
				type: Array,
				default: null
			}
		},
		emits: ['runStarted', 'restricted', 'onboardingReady', 'openExclusions'],
		setup() {
			return {
				startButtonStyle: ui_vue3_components_button.AirButtonStyle.FILLED,
				startButtonSize: ui_vue3_components_button.ButtonSize.MEDIUM,
				addSetButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_ACCENT_1,
				cancelButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT,
				maxRuleConditions: MAX_RULE_CONDITIONS,
				setButtonSize: ui_vue3_components_button.ButtonSize.SMALL,
				errorAlertDesign: ui_system_alert.AlertDesign.tintedAlert
			};
		},
		data() {
			return {
				rule: createEmptyRule(),
				fieldsStatus: 'loading',
				fields: [],
				fieldsErrorMessage: '',
				templates: [],
				missingFieldIds: [],
				isStarting: false,
				isResetting: false,
				autoMerge: false,
				startErrorMessage: '',
				exclusionCount: null,
				exclusionCountGeneration: 0,
				isNewSetPending: false
			};
		},
		computed: {
			selectedFieldIds() {
				return this.rule.map(condition => condition.fieldId);
			},
			fieldById() {
				return new Map(this.fields.map(field => [field.id, field]));
			},
			hints() {
				return inspectRule(this.rule, this.fields);
			},
			globalHints() {
				return this.hints.filter(hint => hint.type === 'emptyField');
			},
			rows() {
				return this.rule.map((condition, index) => ({
					condition,
					index,
					field: this.fieldById.get(condition.fieldId) ?? null,
					isMissing: !this.fieldById.has(condition.fieldId) || this.missingFieldIds.includes(condition.fieldId),
					hints: this.hints.filter(hint => 'fieldId' in hint && hint.fieldId === condition.fieldId),
					canSplit: index > 0 && !condition.isOrJoined,
					canMerge: condition.isOrJoined
				}));
			},
			conditionSets() {
				return groupByFlag(this.rows, row => row.condition.isOrJoined);
			},
			showSets() {
				return this.rule.length > 1;
			},
			hasSeveralSets() {
				return this.conditionSets.length > 1;
			},
			canStart() {
				return this.fieldsStatus === 'ready' && this.fields.length > 0 && this.rule.length > 0 && !exceedsConditionLimit(this.rule) && !this.isStarting && !this.isResetting && this.rows.every(row => !row.isMissing);
			},
			canAddCondition() {
				return canAddCondition(this.rule);
			},
			exceedsConditionLimit() {
				return exceedsConditionLimit(this.rule);
			},
			canResetRule() {
				return this.fieldsStatus === 'ready' && this.rows.some(row => row.isMissing) && !this.isResetting;
			}
		},
		mounted() {
			void this.loadData();
			void this.refreshExclusionCount();
		},
		methods: {
			setHeadLangKey,
			async refreshExclusionCount() {
				this.exclusionCountGeneration++;
				const generation = this.exclusionCountGeneration;
				const result = await loadExclusionCount(this.entityTypeId);
				if (generation === this.exclusionCountGeneration) {
					this.exclusionCount = result.type === 'success' ? result.count : null;
				}
			},
			openExclusions() {
				this.$emit('openExclusions', () => {
					void this.refreshExclusionCount();
				});
			},
			async loadData() {
				this.fieldsStatus = 'loading';
				this.fieldsErrorMessage = '';
				const result = await loadRuleEditorData(this.entityTypeId);
				if (result.status === 'success') {
					this.fields = result.fields;
					this.templates = result.templates;
					this.applyOpeningRule(result.rule);
					this.fieldsStatus = 'ready';
					await this.$nextTick();
					this.$emit('onboardingReady');
					return;
				}
				if (result.view.branch === 'restricted') {
					this.$emit('restricted', result.view.message);
					return;
				}
				this.fieldsStatus = 'error';
				this.fieldsErrorMessage = result.view.message;
			},
			applyOpeningRule(rule) {
				if (this.rule.length > 0) {
					return;
				}
				this.rule = rule;
			},
			handleToggleField(field) {
				if (this.selectedFieldIds.includes(field.id)) {
					this.rule = removeCondition(this.rule, field.id);
					this.missingFieldIds = this.missingFieldIds.filter(id => id !== field.id);
					return;
				}
				if (!this.canAddCondition) {
					return;
				}
				this.missingFieldIds = this.missingFieldIds.filter(id => id !== field.id);
				const withField = addCondition(this.rule, field.id, pickDefaultStrictness(field.allowedStrictness));
				this.rule = this.isNewSetPending ? setJoiner(withField, withField.length - 1, true) : withField;
				this.isNewSetPending = false;
			},
			handleAddSet() {
				if (this.canAddCondition) {
					this.isNewSetPending = true;
				}
			},
			handleCancelNewSet() {
				this.isNewSetPending = false;
			},
			handleSplitToNewSet(fieldId) {
				this.rule = setJoiner(this.rule, this.indexOfCondition(fieldId), true);
			},
			handleMergeIntoPreviousSet(fieldId) {
				this.rule = setJoiner(this.rule, this.indexOfCondition(fieldId), false);
			},
			handleRemoveCondition(index) {
				const fieldId = this.rule[index]?.fieldId;
				this.rule = removeConditionAtIndex(this.rule, index);
				if (!this.rule.some(condition => condition.fieldId === fieldId)) {
					this.missingFieldIds = this.missingFieldIds.filter(id => id !== fieldId);
				}
				this.startErrorMessage = '';
			},
			async handleResetRule() {
				if (!this.canResetRule) {
					return;
				}
				this.isResetting = true;
				this.startErrorMessage = '';
				const result = await resetRule(this.entityTypeId);
				this.isResetting = false;
				if (result.status === 'success') {
					this.rule = result.rule;
					this.missingFieldIds = [];
					this.isNewSetPending = false;
				} else if (result.view.branch === 'restricted') {
					this.$emit('restricted', result.view.message);
				} else {
					this.startErrorMessage = result.view.message;
				}
			},
			indexOfCondition(fieldId) {
				return this.rule.findIndex(condition => condition.fieldId === fieldId);
			},
			handleSetStrictness(fieldId, strictness) {
				this.rule = setStrictness(this.rule, fieldId, strictness);
			},
			handleApplyTemplate(newRule) {
				this.rule = newRule;
				this.missingFieldIds = [];
				this.startErrorMessage = '';
				this.isNewSetPending = false;
			},
			handleTemplatesUpdated(templates) {
				this.templates = templates;
			},
			handleFixStrictness({
				fieldId,
				allowedStrictness
			}) {
				this.rule = setStrictness(this.rule, fieldId, pickDefaultStrictness(allowedStrictness));
			},
			handleRestricted(message) {
				this.$emit('restricted', message);
			},
			async handleStart() {
				if (!this.canStart) {
					return;
				}
				this.isStarting = true;
				this.startErrorMessage = '';
				const outcome = await startRun(this.entityTypeId, this.gridId, this.entityIds, this.rule, this.autoMerge);
				this.isStarting = false;
				switch (outcome.type) {
					case 'started':
						this.$emit('runStarted', outcome.run);
						break;
					case 'restricted':
						this.$emit('restricted', outcome.message);
						break;
					case 'fieldUnknown':
						this.missingFieldIds = outcome.missingFieldIds;
						this.startErrorMessage = outcome.message;
						break;
					case 'strictnessNotAllowed':
						this.rule = setStrictness(this.rule, outcome.fieldId, pickDefaultStrictness(outcome.allowedStrictness));
						this.startErrorMessage = outcome.message;
						break;
					default:
						this.startErrorMessage = outcome.message;
				}
			}
		},
		template: `
		<div class="crm-duplicate-search-rule-editor">
			<TemplateBar
				data-onboarding="templates"
				:templates="templates"
				:entity-type-id="entityTypeId"
				:has-rule="rule.length > 0"
				:current-rule="rule"
				@apply="handleApplyTemplate"
				@update:templates="handleTemplatesUpdated"
				@restricted="handleRestricted"
				@fix-strictness="handleFixStrictness"
			/>

			<div class="crm-duplicate-search-rule-editor__body">
				<FieldPicker
					class="crm-duplicate-search-rule-editor__fields"
					data-onboarding="fields"
					:status="fieldsStatus"
					:fields="fields"
					:selected-field-ids="selectedFieldIds"
					:can-add-condition="canAddCondition"
					:error-message="fieldsErrorMessage"
					@toggle-field="handleToggleField"
					@retry="loadData"
				/>

				<div class="crm-duplicate-search-rule-editor__conditions" data-onboarding="rule">
					<RuleHints :hints="globalHints" />
					<Alert v-if="!canAddCondition" :design="errorAlertDesign" role="status">
						<TextSm tag="span">{{ loc(exceedsConditionLimit
							? 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_EXCEEDED'
							: 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_REACHED', { '#LIMIT#': String(maxRuleConditions) }) }}</TextSm>
					</Alert>

					<TextSm
						v-if="hasSeveralSets"
						tag="div"
						data-testid="crm-duplicate-search-rule-sets-intro"
						class="crm-duplicate-search-rule-editor__sets-intro"
					>{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_INTRO') }}</TextSm>

					<template v-for="(conditionSet, setIndex) in conditionSets" :key="'set-' + setIndex">
						<div
							v-if="setIndex > 0"
							class="crm-duplicate-search-rule-editor__set-or"
							:data-testid="'crm-duplicate-search-rule-set-or-' + setIndex"
						>
							<TextXs tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_OR') }}</TextXs>
						</div>

						<div
							:class="showSets ? 'crm-duplicate-search-rule-editor__set' : null"
							:data-testid="showSets ? 'crm-duplicate-search-rule-set-box-' + setIndex : null"
						>
							<div v-if="showSets" class="crm-duplicate-search-rule-editor__set-head">
								<TextXs
									v-if="hasSeveralSets"
									tag="span"
									:data-testid="'crm-duplicate-search-rule-set-number-' + setIndex"
									class="crm-duplicate-search-rule-editor__set-number"
								>{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_NUMBER', { '#NUMBER#': String(setIndex + 1) }) }}</TextXs>
								<TextXs
									tag="span"
									:data-testid="'crm-duplicate-search-rule-set-head-' + setIndex"
								>{{ loc(setHeadLangKey(conditionSet.length)) }}</TextXs>
							</div>

							<ConditionRow
								v-for="row in conditionSet"
								:key="row.index"
								:index="row.index"
								:condition="row.condition"
								:field="row.field"
								:is-missing="row.isMissing"
								:hints="row.hints"
								:can-split="row.canSplit"
								:can-merge="row.canMerge"
								@set-strictness="handleSetStrictness"
								@split-to-new-set="handleSplitToNewSet"
								@merge-into-previous-set="handleMergeIntoPreviousSet"
								@remove-condition="handleRemoveCondition"
							/>
						</div>
					</template>

					<div
						v-if="isNewSetPending && rule.length > 0"
						class="crm-duplicate-search-rule-editor__set-or"
						data-testid="crm-duplicate-search-rule-set-or-pending"
					>
						<TextXs tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_OR') }}</TextXs>
					</div>

					<div
						v-if="isNewSetPending"
						class="crm-duplicate-search-rule-editor__set-pending"
						data-testid="crm-duplicate-search-rule-set-pending"
					>
						<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_PENDING') }}</TextSm>
						<UiButton
							:text="loc('CRM_DUPLICATE_SEARCH_RULE_SET_PENDING_CANCEL')"
							:style="cancelButtonStyle"
							:size="setButtonSize"
							@click="handleCancelNewSet"
						/>
					</div>

					<UiButton
						v-else-if="rule.length > 0"
						:dataset="{ testid: 'crm-duplicate-search-rule-set-add-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_SET_ADD')"
						:style="addSetButtonStyle"
						:size="setButtonSize"
						:disabled="!canAddCondition"
						@click="handleAddSet"
					/>

					<UiButton
						v-if="canResetRule"
						:dataset="{ testid: 'crm-duplicate-search-rule-reset-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_RESET')"
						:style="cancelButtonStyle"
						:size="setButtonSize"
						:loading="isResetting"
						@click="handleResetRule"
					/>

					<TextSm
						v-if="rule.length === 0 && fieldsStatus === 'ready'"
						tag="div"
						class="crm-duplicate-search-rule-editor__empty-rule"
					>
						{{ loc('CRM_DUPLICATE_SEARCH_RULE_NO_CONDITIONS') }}
					</TextSm>

					<div class="crm-duplicate-search-rule-editor__start" data-onboarding="start">
						<UiButton
							:dataset="{ testid: 'crm-duplicate-search-rule-start-btn' }"
							:text="loc('CRM_DUPLICATE_SEARCH_RULE_START_BUTTON')"
							:style="startButtonStyle"
							:size="startButtonSize"
							:disabled="!canStart"
							:loading="isStarting"
							@click="handleStart"
						/>
						<UiButton
							v-if="exclusionCount > 0"
							:dataset="{ testid: 'crm-duplicate-search-exclusion-entry' }"
							:text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ENTRY', { '#COUNT#': String(exclusionCount) })"
							:style="cancelButtonStyle"
							:size="setButtonSize"
							@click="openExclusions"
						/>
						<TextSm v-if="rule.length === 0" tag="span" class="crm-duplicate-search-rule-editor__start-hint">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_START_HINT_EMPTY') }}
						</TextSm>
					</div>
					<div class="crm-duplicate-search-rule-editor__auto-merge">
						<Switcher
							data-testid="crm-duplicate-search-rule-auto-merge"
							:is-checked="autoMerge"
							:options="{
								accessible: true,
								ariaLabelledBy: 'crm-duplicate-search-rule-auto-merge-label',
							}"
							@check="autoMerge = true"
							@uncheck="autoMerge = false"
						/>
						<TextSm id="crm-duplicate-search-rule-auto-merge-label" tag="span">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_AUTO_MERGE') }}
						</TextSm>
					</div>

					<Alert v-if="startErrorMessage" :design="errorAlertDesign">
						<TextSm tag="span">{{ startErrorMessage }}</TextSm>
					</Alert>
				</div>
			</div>
		</div>
	`
	});

	const RunState = Object.freeze({
		Preparing: 'preparing',
		Waiting: 'waiting',
		CollectingKeys: 'collecting_keys',
		Grouping: 'grouping',
		AutoMerging: 'auto_merging',
		Deferred: 'deferred',
		Stopping: 'stopping',
		Stopped: 'stopped',
		Done: 'done',
		Failed: 'failed',
		Cancelled: 'cancelled'
	});
	const ActiveRunStates = Object.freeze([RunState.Preparing, RunState.Waiting, RunState.CollectingKeys, RunState.Grouping, RunState.AutoMerging, RunState.Deferred, RunState.Stopping]);
	const FinalRunStates = Object.freeze([RunState.Stopped, RunState.Done, RunState.Failed, RunState.Cancelled]);

	const ProgressBarKind = Object.freeze({
		None: 'none',
		Determinate: 'determinate',
		Indeterminate: 'indeterminate'
	});
	const HIDDEN_VIEW = Object.freeze({
		isHidden: true,
		titleKey: null,
		subtitle: null,
		progressBarKind: ProgressBarKind.None,
		progressRatio: null,
		showStopButton: false,
		showResultLink: false,
		showFoundGroups: false,
		showTotalEntities: false,
		resultIncomplete: false
	});
	function baseView(titleKey, overrides = {}) {
		return {
			isHidden: false,
			titleKey,
			subtitle: null,
			progressBarKind: ProgressBarKind.None,
			progressRatio: null,
			showStopButton: false,
			showResultLink: false,
			showFoundGroups: false,
			showTotalEntities: false,
			resultIncomplete: false,
			...overrides
		};
	}
	function ratioOf(processedItems, totalItems) {
		return totalItems > 0 ? Math.min(processedItems / totalItems, 1) : 1;
	}
	function getRunStateView(state, fields) {
		const hasFoundGroups = fields.foundGroups > 0;
		const hasKnownSnapshotTotal = fields.totalEntities !== null;
		const hasEntityProgress = fields.processedEntities !== null && fields.totalEntities !== null;
		const entitySubtitle = fields.processedEntities !== null && fields.totalEntities !== null && fields.totalEntities > 0 ? {
			type: 'processedOfTotal',
			unit: 'entities',
			processedItems: fields.processedEntities,
			totalItems: fields.totalEntities
		} : null;
		const entityProgressRatio = entitySubtitle === null ? null : ratioOf(entitySubtitle.processedItems, entitySubtitle.totalItems);
		switch (state) {
			case RunState.Preparing:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_PREPARING', {
					progressBarKind: ProgressBarKind.Indeterminate,
					showStopButton: true
				});
			case RunState.Waiting:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_WAITING', {
					showStopButton: true
				});
			case RunState.CollectingKeys:
				{
					if (hasEntityProgress) {
						return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS', {
							subtitle: entitySubtitle,
							progressBarKind: ProgressBarKind.Indeterminate,
							showStopButton: true
						});
					}
					return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS', {
						subtitle: {
							type: 'processedOfTotal',
							unit: 'entities',
							processedItems: fields.processedItems,
							totalItems: fields.totalItems
						},
						progressBarKind: ProgressBarKind.Determinate,
						progressRatio: ratioOf(fields.processedItems, fields.totalItems),
						showStopButton: true
					});
				}
			case RunState.Grouping:
				if (!hasEntityProgress) {
					return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING', {
						progressBarKind: ProgressBarKind.Indeterminate,
						showFoundGroups: true,
						showStopButton: true
					});
				}
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING', {
					subtitle: entitySubtitle,
					progressBarKind: entityProgressRatio === null ? ProgressBarKind.None : ProgressBarKind.Determinate,
					progressRatio: entityProgressRatio,
					showFoundGroups: true,
					showTotalEntities: hasKnownSnapshotTotal,
					showStopButton: true
				});
			case RunState.AutoMerging:
				if (!hasEntityProgress) {
					return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_AUTO_MERGING', {
						progressBarKind: ProgressBarKind.Indeterminate,
						showStopButton: true
					});
				}
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_AUTO_MERGING', {
					subtitle: entitySubtitle,
					progressBarKind: entityProgressRatio === null ? ProgressBarKind.None : ProgressBarKind.Determinate,
					progressRatio: entityProgressRatio,
					showTotalEntities: hasKnownSnapshotTotal,
					showStopButton: true
				});
			case RunState.Deferred:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DEFERRED', {
					showStopButton: true,
					showResultLink: hasFoundGroups
				});
			case RunState.Stopping:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPING');
			case RunState.Stopped:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPED', {
					showResultLink: hasFoundGroups
				});
			case RunState.Done:
				return baseView(fields.resultIncomplete ? 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE_INCOMPLETE' : 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE', {
					subtitle: entitySubtitle,
					progressRatio: entityProgressRatio,
					showTotalEntities: false,
					showResultLink: true,
					resultIncomplete: fields.resultIncomplete
				});
			case RunState.Failed:
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_FAILED', {
					showResultLink: hasFoundGroups
				});
			case RunState.Cancelled:
			default:
				return HIDDEN_VIEW;
		}
	}

	const RUN_ERROR_MESSAGE_KEYS = Object.freeze({
		PASS_FAILED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_PASS_FAILED',
		ACCESS_DENIED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_ACCESS_DENIED',
		STALLED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_STALLED'
	});
	const FALLBACK_MESSAGE_KEY = 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_GENERIC';
	function getRunErrorMessageKey(errorCode) {
		if (errorCode === null) {
			return null;
		}
		return RUN_ERROR_MESSAGE_KEYS[errorCode] ?? FALLBACK_MESSAGE_KEY;
	}

	const HIDDEN = Object.freeze({
		show: false,
		messageKey: null
	});
	function getStallMessage(state, isStalled, isAgentAlive) {
		if (!ActiveRunStates.includes(state)) {
			return HIDDEN;
		}
		if (!isStalled && isAgentAlive) {
			return HIDDEN;
		}
		return {
			show: true,
			messageKey: state === RunState.Stopping ? 'CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT_STOPPING' : 'CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT'
		};
	}

	const inFlightStops = new Map();
	async function stopRun(run) {
		const {
			runId
		} = run;
		if (runId === null) {
			return {
				status: 'failure',
				outcome: {
					type: 'error',
					message: ''
				}
			};
		}
		const existing = inFlightStops.get(runId);
		if (existing !== undefined) {
			return existing;
		}
		const request = performStop(run, runId);
		inFlightStops.set(runId, request);
		try {
			return await request;
		} finally {
			inFlightStops.delete(runId);
		}
	}
	async function performStop(run, runId) {
		let isCurrent = run.runId === runId && run.state !== null && !FinalRunStates.includes(run.state);
		const unsubscribe = run.subscribe(() => {
			if (run.runId !== runId || run.state === null || FinalRunStates.includes(run.state)) {
				isCurrent = false;
			}
		});
		try {
			const response = await searchService.stop(runId);
			if (isCurrent) {
				run.update(mergeState(run, runId, response.state));
			}
			return {
				status: 'success',
				state: response.state === RunState.Stopped ? 'stopped' : 'stopping'
			};
		} catch (error) {
			return classify$5(error);
		} finally {
			unsubscribe();
		}
	}
	function mergeState(run, runId, state) {
		return {
			runId,
			state,
			processedItems: run.processedItems,
			totalItems: run.totalItems,
			totalEntities: run.totalEntities,
			processedEntities: run.processedEntities ?? undefined,
			resultIncomplete: run.resultIncomplete,
			incompleteBuckets: run.incompleteBuckets,
			foundGroups: run.foundGroups,
			skippedBuckets: run.skippedBuckets,
			updatedAt: run.updatedAt,
			isStalled: run.isStalled,
			isAgentAlive: run.isAgentAlive,
			errorCode: run.errorCode,
			phaseTimings: run.phaseTimings
		};
	}
	function classify$5(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				status: 'failure',
				outcome: {
					type: 'error',
					message: String(error)
				}
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.RunAlreadyFinished) {
			return {
				status: 'alreadyFinished'
			};
		}
		if (view.branch === ErrorBranch.RunNotFound) {
			return {
				status: 'runNotFound'
			};
		}
		if (view.branch === ErrorBranch.Restricted) {
			return {
				status: 'failure',
				outcome: {
					type: 'restricted',
					message: view.message
				}
			};
		}
		return {
			status: 'failure',
			outcome: {
				type: 'error',
				message: view.message
			}
		};
	}

	const STORAGE_KEY_PREFIX = 'crm.duplicate-search.closedRun.';
	const TTL_SECONDS = 30 * 24 * 60 * 60;
	function isRunClosed(runId) {
		return main_core.localStorage.get(STORAGE_KEY_PREFIX + runId) === true;
	}
	function markRunClosed(runId) {
		main_core.localStorage.set(STORAGE_KEY_PREFIX + runId, true, TTL_SECONDS);
	}

	function createDialogButton(options) {
		return new ui_buttons.Button(options);
	}
	let nextProgressId = 0;
	const RunProgress = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchRunProgress',
		components: {
			UiButton: ui_vue3_components_button.Button,
			Alert: ui_system_alert_vue.Alert,
			TextSm: ui_system_typography_vue.TextSm,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		props: {
			run: {
				type: Object,
				required: true
			}
		},
		emits: ['retryState', 'openResult', 'restricted', 'runNotFound', 'closed'],
		setup() {
			return {
				stopButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				resultLinkStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT,
				closeButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_NO_ACCENT,
				buttonSize: ui_vue3_components_button.ButtonSize.SMALL,
				warningAlertDesign: ui_system_alert.AlertDesign.tintedWarning,
				errorAlertDesign: ui_system_alert.AlertDesign.tintedAlert
			};
		},
		data() {
			const run = this.run;
			return {
				state: run.state,
				processedItems: run.processedItems,
				totalItems: run.totalItems,
				totalEntities: run.totalEntities,
				processedEntities: run.processedEntities,
				resultIncomplete: run.resultIncomplete,
				foundGroups: run.foundGroups,
				isStalled: run.isStalled,
				isAgentAlive: run.isAgentAlive,
				errorCode: run.errorCode,
				phaseTimings: run.phaseTimings,
				isStateAvailable: run.isStateAvailable,
				isStopping: false,
				isAlreadyFinished: false,
				stopErrorMessage: '',
				unsubscribeFields: null,
				unsubscribeAvailability: null,
				stopDialog: null,
				progressBar: null,
				activeProgressBarKind: null,
				progressTitleId: `crm-duplicate-search-progress-title-${++nextProgressId}`
			};
		},
		computed: {
			runStateView() {
				return getRunStateView(this.state ?? RunState.Cancelled, {
					processedItems: this.processedItems,
					totalItems: this.totalItems,
					foundGroups: this.foundGroups,
					totalEntities: this.totalEntities,
					processedEntities: this.processedEntities,
					resultIncomplete: this.resultIncomplete
				});
			},
			runStateAnnouncement() {
				const {
					titleKey
				} = this.runStateView;
				return titleKey ? this.loc(titleKey) : '';
			},
			stallMessage() {
				if (!this.isStateAvailable) {
					return {
						show: false,
						messageKey: null
					};
				}
				return getStallMessage(this.state ?? RunState.Cancelled, this.isStalled, this.isAgentAlive);
			},
			subtitleText() {
				const {
					subtitle
				} = this.runStateView;
				if (subtitle === null) {
					return '';
				}
				const replacements = {
					'#PROCESSED#': String(subtitle.processedItems),
					'#TOTAL#': String(subtitle.totalItems)
				};
				if (subtitle.unit === 'entities') {
					return this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_OF_TOTAL', replacements);
				}
				const key = subtitle.unit === 'buckets' ? 'CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_BUCKETS_OF_TOTAL' : 'CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_MERGE_GROUPS_OF_TOTAL';
				return main_core.Loc.getMessagePlural(key, subtitle.totalItems, replacements) ?? '';
			},
			foundGroupsText() {
				return main_core.Loc.getMessagePlural('CRM_DUPLICATE_SEARCH_PROGRESS_FOUND_GROUPS', this.foundGroups, {
					'#COUNT#': String(this.foundGroups)
				}) ?? '';
			},
			totalEntitiesText() {
				if (this.totalEntities === null) {
					return '';
				}
				return main_core.Loc.getMessagePlural('CRM_DUPLICATE_SEARCH_PROGRESS_TOTAL_ENTITIES', this.totalEntities, {
					'#TOTAL#': String(this.totalEntities)
				}) ?? '';
			},
			showStopButton() {
				return this.runStateView.showStopButton && !this.isAlreadyFinished;
			},
			runErrorMessage() {
				if (this.errorCode === null || !ActiveRunStates.includes(this.state ?? RunState.Cancelled)) {
					return null;
				}
				return getRunErrorMessageKey(this.errorCode);
			},
			showCloseButton() {
				return FinalRunStates.includes(this.state ?? RunState.Cancelled) && this.state !== RunState.Cancelled;
			},
			phaseTimingRows() {
				return this.phaseTimings.map(timing => ({
					...timing,
					titleKey: timing.phase === 'groups' ? 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING' : 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS'
				}));
			}
		},
		watch: {
			runStateAnnouncement(message, previousMessage) {
				if (previousMessage !== '' && message !== '' && message !== previousMessage) {
					ui_a11y.LiveAnnouncer.announce(message, 'polite');
				}
			},
			runStateView() {
				void this.$nextTick(() => this.syncProgressBar());
			},
			isStateAvailable() {
				void this.$nextTick(() => this.syncProgressBar());
			}
		},
		mounted() {
			const run = this.run;
			this.unsubscribeFields = run.subscribe(fields => {
				this.state = fields.state;
				this.processedItems = fields.processedItems;
				this.totalItems = fields.totalItems;
				this.totalEntities = fields.totalEntities;
				this.processedEntities = fields.processedEntities;
				this.resultIncomplete = fields.resultIncomplete;
				this.foundGroups = fields.foundGroups;
				this.isStalled = fields.isStalled;
				this.isAgentAlive = fields.isAgentAlive;
				this.errorCode = fields.errorCode;
				this.phaseTimings = fields.phaseTimings;
				this.stopErrorMessage = '';
				this.isAlreadyFinished = false;
			});
			this.unsubscribeAvailability = run.subscribeAvailability(isStateAvailable => {
				this.isStateAvailable = isStateAvailable;
			});
			void this.$nextTick(() => this.syncProgressBar());
		},
		beforeUnmount() {
			this.unsubscribeFields?.();
			this.unsubscribeAvailability?.();
			this.closeStopDialog();
			this.destroyProgressBar();
		},
		methods: {
			syncProgressBar() {
				const host = this.$refs.progressBarHost;
				if (!this.isStateAvailable || this.runStateView.progressBarKind === ProgressBarKind.None || !host) {
					this.destroyProgressBar();
					return;
				}
				const progressBarKind = this.runStateView.progressBarKind;
				const isIndeterminate = progressBarKind === ProgressBarKind.Indeterminate;
				const value = isIndeterminate ? 30 : (this.runStateView.progressRatio ?? 0) * 100;
				if (this.progressBar !== null && (this.activeProgressBarKind !== progressBarKind || progressBarKind === ProgressBarKind.Determinate && this.progressBar.getValue() >= 100 && value < 100)) {
					this.destroyProgressBar();
				}
				if (this.progressBar === null) {
					this.progressBar = ui_vue3.markRaw(new ui_progressbar.ProgressBar({
						value,
						maxValue: 100,
						infiniteLoading: isIndeterminate
					}));
					this.activeProgressBarKind = progressBarKind;
					this.progressBar.renderTo(host);
				}
				this.progressBar.update(value);
			},
			destroyProgressBar() {
				this.progressBar?.destroy();
				this.progressBar = null;
				this.activeProgressBarKind = null;
			},
			handleRetryState() {
				this.$emit('retryState');
			},
			handleOpenResult() {
				this.$emit('openResult');
			},
			handleCloseClick() {
				const {
					runId
				} = this.run;
				if (runId !== null) {
					markRunClosed(runId);
				}
				this.$emit('closed');
			},
			handleStopClick() {
				if (this.isStopping) {
					return;
				}
				const dialog = ui_vue3.markRaw(new ui_system_dialog.Dialog({
					title: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TITLE'),
					content: main_core.Tag.render`<div>${this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TEXT')}</div>`,
					hasOverlay: true,
					rightButtons: [createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_YES'),
						useAirDesign: true,
						style: ui_vue3_components_button.AirButtonStyle.FILLED_ALERT,
						onclick: () => {
							this.closeStopDialog();
							void this.doStop();
							return {};
						}
					}), createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_CANCEL'),
						useAirDesign: true,
						style: ui_vue3_components_button.AirButtonStyle.PLAIN,
						onclick: () => {
							this.closeStopDialog();
							return {};
						}
					})]
				}));
				this.stopDialog = dialog;
				dialog.show();
			},
			closeStopDialog() {
				this.stopDialog?.hide();
				this.stopDialog = null;
			},
			async doStop() {
				if (this.isStopping) {
					return;
				}
				this.isStopping = true;
				this.stopErrorMessage = '';
				const result = await stopRun(this.run);
				this.isStopping = false;
				if (result.status === 'success' || result.status === 'alreadyFinished') {
					this.isAlreadyFinished = result.status === 'alreadyFinished';
					return;
				}
				if (result.status === 'runNotFound') {
					this.$emit('runNotFound');
					return;
				}
				if (result.outcome.type === 'restricted') {
					this.$emit('restricted', result.outcome.message);
					return;
				}
				this.stopErrorMessage = result.outcome.message;
			}
		},
		template: `
		<div class="crm-duplicate-search-progress" data-testid="crm-duplicate-search-progress-root">
			<div v-if="!isStateAvailable" class="crm-duplicate-search-progress__unavailable">
				<Alert :design="errorAlertDesign">
					<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE') }}</TextSm>
				</Alert>
				<UiButton
					:dataset="{ testid: 'crm-duplicate-search-progress-retry-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE_RETRY')"
					:style="stopButtonStyle"
					:size="buttonSize"
					@click="handleRetryState"
				/>
			</div>

			<template v-else-if="!runStateView.isHidden">
				<div class="crm-duplicate-search-progress__header">
					<TextSm :id="progressTitleId" tag="span" data-testid="crm-duplicate-search-progress-state">
						{{ loc(runStateView.titleKey) }}
					</TextSm>

					<UiButton
						v-if="showStopButton"
						:dataset="{ testid: 'crm-duplicate-search-progress-stop-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_BUTTON')"
						:style="stopButtonStyle"
						:size="buttonSize"
						:loading="isStopping"
						@click="handleStopClick"
					/>

					<UiButton
						v-if="showCloseButton"
						:dataset="{ testid: 'crm-duplicate-search-progress-close-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_CLOSE_BUTTON')"
						:style="closeButtonStyle"
						:size="buttonSize"
						@click="handleCloseClick"
					/>
				</div>

				<Text2Xs v-if="subtitleText" tag="div" class="crm-duplicate-search-progress__subtitle">
					{{ subtitleText }}
				</Text2Xs>
				<Text2Xs v-if="runStateView.showFoundGroups" tag="div">{{ foundGroupsText }}</Text2Xs>
				<Text2Xs v-if="runStateView.showTotalEntities" tag="div">{{ totalEntitiesText }}</Text2Xs>

				<div
					v-if="runStateView.progressBarKind !== 'none'"
					class="crm-duplicate-search-progress__bar"
					role="progressbar"
					:aria-labelledby="progressTitleId"
					aria-valuemin="0"
					aria-valuemax="100"
					:aria-valuenow="runStateView.progressRatio === null ? null : runStateView.progressRatio * 100"
					:aria-valuetext="subtitleText || null"
				>
					<div ref="progressBarHost" class="crm-duplicate-search-progress__bar-host" aria-hidden="true"></div>
				</div>

				<Alert
					v-if="stallMessage.show"
					data-testid="crm-duplicate-search-progress-stalled-alert"
					:design="warningAlertDesign"
				>
					<TextSm tag="span">{{ loc(stallMessage.messageKey) }}</TextSm>
				</Alert>

				<Alert v-if="runErrorMessage" :design="warningAlertDesign">
					<TextSm tag="span">{{ loc(runErrorMessage) }}</TextSm>
				</Alert>

				<Alert v-if="stopErrorMessage" :design="errorAlertDesign">
					<TextSm tag="span">{{ stopErrorMessage }}</TextSm>
				</Alert>

				<div v-if="phaseTimingRows.length > 0" class="crm-duplicate-search-progress__phase-timings" data-testid="crm-duplicate-search-progress-phase-timings">
					<div
						v-for="timing in phaseTimingRows"
						:key="timing.phase + timing.startedAt"
						class="crm-duplicate-search-progress__phase-timing"
					>
						<Text2Xs tag="span">{{ loc(timing.titleKey) }}</Text2Xs>
						<Text2Xs tag="span">{{ timing.startedAt }} — {{ timing.finishedAt }} · {{ timing.durationMs }} мс · {{ timing.status }}</Text2Xs>
					</div>
				</div>

				<UiButton
					v-if="runStateView.showResultLink"
					class="crm-duplicate-search-progress__result-link"
					:dataset="{ testid: 'crm-duplicate-search-progress-result-link' }"
					:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_RESULT_LINK')"
					:style="resultLinkStyle"
					:size="buttonSize"
					@click="handleOpenResult"
				/>
			</template>
		</div>
	`
	});

	const announcedRunIds = new Set();
	async function applyRunFinished(run, entityTypeId, payload, openResult) {
		if (payload.entityTypeId !== entityTypeId || run.runId !== payload.runId) {
			return false;
		}
		const snapshot = await searchService.getState(payload.runId, null).catch(() => null);
		if (snapshot === null) {
			return false;
		}
		if (run.runId !== payload.runId || snapshot.runId !== payload.runId) {
			return false;
		}
		run.update(snapshot);
		if (!FinalRunStates.includes(snapshot.state)) {
			return false;
		}
		announce(run, openResult);
		return true;
	}
	function announce(run, openResult) {
		const {
			runId
		} = run;
		if (runId === null || announcedRunIds.has(runId)) {
			return;
		}
		announcedRunIds.add(runId);
		ui_notification.Center.notify({
			content: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_NOTIFICATION_FINISHED') ?? '',
			actions: [{
				title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_PROGRESS_RESULT_LINK') ?? '',
				events: {
					click: (event, balloon) => {
						balloon.close();
						openResult();
					}
				}
			}]
		});
	}

	async function fetchRunState(entityTypeId) {
		try {
			const snapshot = await searchService.getState(null, entityTypeId);
			return {
				type: 'success',
				snapshot
			};
		} catch (error) {
			return classify$4(error);
		}
	}
	function classify$4(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.Restricted) {
			return {
				type: 'restricted',
				message: view.message
			};
		}
		return {
			type: 'error',
			message: view.message
		};
	}

	function decideOpenToolAction(snapshot) {
		if (snapshot.runId === null) {
			return {
				type: 'openRuleEditor'
			};
		}
		if (ActiveRunStates.includes(snapshot.state)) {
			return {
				type: 'openRunProgress',
				run: snapshot
			};
		}
		if (snapshot.state === RunState.Cancelled) {
			return {
				type: 'openRuleEditor'
			};
		}
		return {
			type: 'openResult',
			runId: snapshot.runId
		};
	}

	const PollingSchedule = Object.freeze({
		FastIntervalMs: 2 * 1000,
		FastDurationMs: 30 * 1000,
		MediumIntervalMs: 5 * 1000,
		MediumDurationMs: 5 * 60 * 1000,
		SlowIntervalMs: 15 * 1000,
		MaxConsecutiveErrors: 3
	});

	function getPollingIntervalMs(elapsedSinceResetMs) {
		if (elapsedSinceResetMs < PollingSchedule.FastDurationMs) {
			return PollingSchedule.FastIntervalMs;
		}
		if (elapsedSinceResetMs < PollingSchedule.MediumDurationMs) {
			return PollingSchedule.MediumIntervalMs;
		}
		return PollingSchedule.SlowIntervalMs;
	}
	class RunWatcher {
		#runId;
		#callbacks;
		#now;
		#timerId = null;
		#isStopped = false;
		#isPaused = false;
		#isAvailable = true;
		#consecutiveErrors = 0;
		#scheduleAnchor;
		#lastState = null;
		#lastProcessedItems = -1;
		#requestToken = 0;
		#inFlightToken = null;
		constructor(runId, callbacks, now = () => Date.now()) {
			this.#runId = runId;
			this.#callbacks = callbacks;
			this.#now = now;
			this.#scheduleAnchor = now();
		}
		start() {
			void this.#poll();
		}
		stop() {
			this.#isStopped = true;
			this.#clearTimer();
		}
		retry() {
			if (this.#isStopped) {
				return;
			}
			this.#clearTimer();
			void this.#poll();
		}
		handleVisibilityChange(isHidden) {
			if (this.#isStopped) {
				return;
			}
			if (isHidden) {
				this.#isPaused = true;
				this.#clearTimer();
				return;
			}
			if (!this.#isPaused) {
				return;
			}
			this.#isPaused = false;
			void this.#poll();
		}
		#poll = async () => {
			if (this.#isStopped || this.#isPaused || this.#inFlightToken !== null) {
				return;
			}
			this.#clearTimer();
			const token = ++this.#requestToken;
			this.#inFlightToken = token;
			try {
				const snapshot = await searchService.getState(this.#runId, null);
				if (token !== this.#requestToken) {
					this.#finishStaleRequest(token);
					return;
				}
				this.#inFlightToken = null;
				this.#handleSuccess(snapshot);
			} catch (error) {
				if (token !== this.#requestToken) {
					this.#finishStaleRequest(token);
					return;
				}
				this.#inFlightToken = null;
				this.#handleError(error);
			}
		};
		#finishStaleRequest(token) {
			if (this.#inFlightToken === token) {
				this.#inFlightToken = null;
			}
			if (!this.#isStopped && !this.#isPaused) {
				this.#scheduleNext();
			}
		}
		invalidatePending() {
			this.#requestToken += 1;
		}
		#handleSuccess(snapshot) {
			if (this.#isStopped) {
				return;
			}
			this.#consecutiveErrors = 0;
			this.#setAvailable(true);
			if (snapshot.runId === null) {
				this.stop();
				this.#callbacks.onSnapshot(snapshot);
				return;
			}
			const hasMoved = snapshot.state !== this.#lastState || snapshot.processedItems !== this.#lastProcessedItems;
			if (hasMoved) {
				this.#scheduleAnchor = this.#now();
			}
			this.#lastState = snapshot.state;
			this.#lastProcessedItems = snapshot.processedItems;
			this.#callbacks.onSnapshot(snapshot);
			if (FinalRunStates.includes(snapshot.state)) {
				this.stop();
				return;
			}
			this.#scheduleNext();
		}
		#handleError(error) {
			if (this.#isStopped) {
				return;
			}
			if (error instanceof SearchServiceError) {
				if (error.code === ErrorCode.RunNotFound) {
					this.stop();
					this.#callbacks.onSnapshot({
						runId: null
					});
					return;
				}
				if (error.code === ErrorCode.Restricted) {
					this.stop();
					this.#callbacks.onRestricted(error.message);
					return;
				}
			}
			this.#consecutiveErrors += 1;
			if (this.#consecutiveErrors >= PollingSchedule.MaxConsecutiveErrors) {
				this.#setAvailable(false);
			}
			this.#scheduleNext();
		}
		#setAvailable(isAvailable) {
			if (this.#isAvailable === isAvailable) {
				return;
			}
			this.#isAvailable = isAvailable;
			this.#callbacks.onAvailabilityChange(isAvailable);
		}
		#scheduleNext() {
			if (this.#isStopped || this.#isPaused) {
				return;
			}
			const elapsed = this.#now() - this.#scheduleAnchor;
			this.#timerId = setTimeout(this.#poll, getPollingIntervalMs(elapsed));
		}
		#clearTimer() {
			if (this.#timerId !== null) {
				clearTimeout(this.#timerId);
				this.#timerId = null;
			}
		}
	}

	const EMPTY_FIELDS = Object.freeze({
		runId: null,
		state: null,
		processedItems: 0,
		totalItems: 0,
		totalEntities: null,
		processedEntities: null,
		resultIncomplete: false,
		incompleteBuckets: 0,
		foundGroups: 0,
		skippedBuckets: 0,
		updatedAt: '',
		isStalled: false,
		isAgentAlive: false,
		errorCode: null,
		phaseTimings: []
	});
	class Run {
		#fields = {
			...EMPTY_FIELDS
		};
		#isStateAvailable = true;
		#listeners = new Set();
		#availabilityListeners = new Set();
		get runId() {
			return this.#fields.runId;
		}
		get state() {
			return this.#fields.state;
		}
		get processedItems() {
			return this.#fields.processedItems;
		}
		get totalItems() {
			return this.#fields.totalItems;
		}
		get totalEntities() {
			return this.#fields.totalEntities;
		}
		get processedEntities() {
			return this.#fields.processedEntities;
		}
		get resultIncomplete() {
			return this.#fields.resultIncomplete;
		}
		get incompleteBuckets() {
			return this.#fields.incompleteBuckets;
		}
		get foundGroups() {
			return this.#fields.foundGroups;
		}
		get skippedBuckets() {
			return this.#fields.skippedBuckets;
		}
		get updatedAt() {
			return this.#fields.updatedAt;
		}
		get isStalled() {
			return this.#fields.isStalled;
		}
		get isAgentAlive() {
			return this.#fields.isAgentAlive;
		}
		get errorCode() {
			return this.#fields.errorCode;
		}
		get phaseTimings() {
			return this.#fields.phaseTimings;
		}
		get isStateAvailable() {
			return this.#isStateAvailable;
		}
		isActive() {
			return this.#fields.state !== null && ActiveRunStates.includes(this.#fields.state);
		}
		isFinal() {
			return this.#fields.state !== null && FinalRunStates.includes(this.#fields.state);
		}
		update(snapshot) {
			this.#fields = snapshot.runId === null ? {
				...EMPTY_FIELDS
			} : {
				runId: snapshot.runId,
				state: snapshot.state,
				processedItems: snapshot.processedItems,
				totalItems: snapshot.totalItems,
				totalEntities: snapshot.totalEntities,
				processedEntities: snapshot.processedEntities ?? null,
				resultIncomplete: snapshot.resultIncomplete ?? snapshot.skippedBuckets > 0,
				incompleteBuckets: snapshot.incompleteBuckets ?? 0,
				foundGroups: snapshot.foundGroups,
				skippedBuckets: snapshot.skippedBuckets,
				updatedAt: snapshot.updatedAt,
				isStalled: snapshot.isStalled,
				isAgentAlive: snapshot.isAgentAlive,
				errorCode: snapshot.errorCode,
				phaseTimings: snapshot.phaseTimings ?? []
			};
			if (snapshot.runId === null) {
				this.setStateAvailable(true);
			}
			this.#notify();
		}
		setStateAvailable(isStateAvailable) {
			if (this.#isStateAvailable === isStateAvailable) {
				return;
			}
			this.#isStateAvailable = isStateAvailable;
			this.#notifyAvailability();
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		subscribeAvailability(listener) {
			this.#availabilityListeners.add(listener);
			return () => {
				this.#availabilityListeners.delete(listener);
			};
		}
		#notify() {
			for (const listener of this.#listeners) {
				listener(this.#fields);
			}
		}
		#notifyAvailability() {
			for (const listener of this.#availabilityListeners) {
				listener(this.#isStateAvailable);
			}
		}
	}

	class ExclusionSlider {
		#sliderId = null;
		#destroyed = false;
		#opening = null;
		#params;
		constructor(params) {
			this.#params = params;
		}
		open() {
			if (!this.#opening) {
				this.#opening = this.#open().finally(() => {
					this.#opening = null;
				});
			}
			return this.#opening ?? Promise.resolve();
		}
		async #open() {
			try {
				const {
					url
				} = await searchService.getExclusionGridUrl(this.#params.entityTypeId);
				if (this.#destroyed) {
					return;
				}
				this.#sliderId = url;
				main_sidepanel.SidePanel.Instance.open(url, {
					width: 900,
					cacheable: false,
					events: {
						onCloseComplete: () => this.#params.onClosed?.()
					}
				});
			} catch {
				this.#params.onRestricted(main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_ERROR_ACCESS_DENIED') ?? '');
				this.#params.onClosed?.();
			}
		}
		isOpen() {
			return !this.#destroyed && (this.#opening !== null || this.#sliderId !== null && (main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.isOpen() ?? false));
		}
		close() {
			if (this.#sliderId) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.close();
			}
		}
		destroy() {
			this.#destroyed = true;
			this.close();
		}
	}

	const MatchValue = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchMatchValue',
		components: {
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			match: {
				type: Object,
				required: true
			}
		},
		computed: {
			showNormalizedValue() {
				const {
					value,
					normalizedValue,
					matchStrictness
				} = this.match;
				return matchStrictness === Strictness.Normalized && normalizedValue !== '' && normalizedValue.toLowerCase() !== value.toLowerCase();
			},
			showPartialValue() {
				return this.match.matchStrictness === Strictness.Partial && (this.match.matchedValue ?? '') !== '';
			}
		},
		template: `
		<div class="crm-duplicate-search-match-value">
			<Text2Xs tag="span" class="crm-duplicate-search-match-value__title">{{ match.fieldTitle }}</Text2Xs>
			<template v-if="!match.isHidden">
				<TextSm tag="span" class="crm-duplicate-search-match-value__value">{{ match.value }}</TextSm>
				<Text2Xs
					v-if="showNormalizedValue"
					tag="span"
					class="crm-duplicate-search-match-value__normalized"
					data-testid="crm-duplicate-search-match-value-normalized"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_NORMALIZED', { '#VALUE#': match.normalizedValue }) }}</Text2Xs>
				<Text2Xs
					v-if="showPartialValue"
					tag="span"
					class="crm-duplicate-search-match-value__normalized"
					data-testid="crm-duplicate-search-match-value-partial"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_PARTIAL', { '#VALUE#': match.matchedValue }) }}</Text2Xs>
			</template>
			<TextSm v-else tag="span" class="crm-duplicate-search-match-value__hidden">
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_HIDDEN') }}
			</TextSm>
		</div>
	`
	});

	async function loadGroupFields(runId, groupId, entityIds) {
		try {
			const response = await searchService.loadGroupFields(runId, groupId, entityIds);
			return {
				type: 'success',
				items: response.items
			};
		} catch (error) {
			return classify$3(error);
		}
	}
	function classify$3(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.RunNotFound) {
			return {
				type: 'reloadResult'
			};
		}
		if (view.branch === ErrorBranch.Restricted) {
			return {
				type: 'restricted',
				message: view.message
			};
		}
		if (view.branch === ErrorBranch.ItemsLimitExceeded) {
			return {
				type: 'limitExceeded',
				message: view.message
			};
		}
		return {
			type: 'error',
			message: view.message
		};
	}

	const IDENTIFIER_FIELD_ID = 'ID';
	const RECORD_PAGE_SIZE = 10;
	const FIELD_PAGE_SIZE = 20;
	const FieldCompare = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchFieldCompare',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BLine: ui_system_skeleton_vue.BLine,
			UiButton: ui_vue3_components_button.Button,
			Switcher: ui_vue3_components_switcher.Switcher,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			runId: {
				type: Number,
				required: true
			},
			groupId: {
				type: Number,
				required: true
			},
			records: {
				type: Array,
				required: true
			},
			mergeLimit: {
				type: Number,
				required: true
			}
		},
		emits: ['restricted', 'reloadResult'],
		setup() {
			return {
				errorAlertDesign: ui_system_alert.AlertDesign.tintedAlert,
				limitAlertDesign: ui_system_alert.AlertDesign.tintedWarning,
				retryButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				buttonSize: ui_vue3_components_button.ButtonSize.SMALL,
				skeletonRows: [0, 1, 2],
				recordPageSize: RECORD_PAGE_SIZE,
				fieldPageSize: FIELD_PAGE_SIZE,
				switcherOptions: {
					useAirDesign: true
				}
			};
		},
		data() {
			return {
				status: 'loading',
				errorMessage: '',
				limitMessage: '',
				fieldsByEntityId: {},
				showAllFields: false,
				recordPage: 0,
				fieldPage: 0,
				requestGeneration: 0
			};
		},
		computed: {
			entityIds() {
				return this.records.map(record => record.entityId);
			},
			exceedsLimit() {
				return this.records.length > this.mergeLimit;
			},
			rows() {
				const source = this.records.find(record => this.fieldsByEntityId[record.entityId] !== undefined);
				if (!source) {
					return [];
				}
				return this.fieldsByEntityId[source.entityId]
				.filter(field => field.fieldId !== IDENTIFIER_FIELD_ID).map(field => {
					const cellsByEntityId = {};
					let isDiffering = false;
					this.records.forEach(record => {
						const cell = (this.fieldsByEntityId[record.entityId] ?? []).find(candidate => candidate.fieldId === field.fieldId);
						isDiffering = isDiffering || (cell?.isDiffering ?? false);
						cellsByEntityId[record.entityId] = this.displayCell(cell);
					});
					return {
						fieldId: field.fieldId,
						fieldTitle: field.fieldTitle,
						isDiffering,
						cellsByEntityId
					};
				});
			},
			visibleRows() {
				return this.showAllFields ? this.rows : this.rows.filter(row => row.isDiffering);
			},
			pageRows() {
				return this.visibleRows.slice(this.fieldPage * FIELD_PAGE_SIZE, (this.fieldPage + 1) * FIELD_PAGE_SIZE);
			},
			pageRecords() {
				return this.records.slice(this.recordPage * RECORD_PAGE_SIZE, (this.recordPage + 1) * RECORD_PAGE_SIZE);
			},
			diffCount() {
				return this.rows.filter(row => row.isDiffering).length;
			},
			totalCount() {
				return this.rows.length;
			}
		},
		created() {
			void this.loadFields();
		},
		watch: {
			showAllFields() {
				this.fieldPage = 0;
			},
			entityIds(newIds, oldIds) {
				if (JSON.stringify(newIds) === JSON.stringify(oldIds)) {
					return;
				}
				this.recordPage = 0;
				this.fieldPage = 0;
				void this.loadFields();
			}
		},
		methods: {
			async loadFields() {
				const requestGeneration = ++this.requestGeneration;
				if (this.exceedsLimit) {
					this.status = 'limitExceeded';
					this.limitMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_LIMIT_EXCEEDED', {
						'#LIMIT#': String(this.mergeLimit),
						'#SHOWN#': String(this.records.length)
					});
					return;
				}
				this.status = 'loading';
				this.errorMessage = '';
				const outcome = await loadGroupFields(this.runId, this.groupId, this.entityIds);
				if (requestGeneration !== this.requestGeneration) {
					return;
				}
				switch (outcome.type) {
					case 'success':
						this.applyItems(outcome.items);
						break;
					case 'reloadResult':
						this.$emit('reloadResult');
						break;
					case 'restricted':
						this.$emit('restricted', outcome.message);
						break;
					case 'limitExceeded':
						this.status = 'limitExceeded';
						this.limitMessage = outcome.message;
						break;
					default:
						this.status = 'error';
						this.errorMessage = outcome.message;
				}
			},
			applyItems(items) {
				const fieldsByEntityId = {};
				items.forEach(item => {
					fieldsByEntityId[item.entityId] = item.fields;
				});
				this.fieldsByEntityId = fieldsByEntityId;
				this.status = items.some(item => item.fields.length > 0) ? 'ready' : 'empty';
			},
			displayCell(cell) {
				if (!cell || cell.isHidden) {
					return {
						state: 'hidden',
						text: this.loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_HIDDEN')
					};
				}
				const value = cell.value ?? '';
				return value === '' ? {
					state: 'empty',
					text: this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_VALUE_EMPTY')
				} : {
					state: 'value',
					text: value
				};
			}
		},
		template: `
		<div class="crm-duplicate-search-field-compare" :data-testid="'crm-duplicate-search-result-compare-' + groupId">
			<div v-if="status === 'loading'" class="crm-duplicate-search-field-compare__skeleton">
				<BLine v-for="row in skeletonRows" :key="row" :height="20" />
			</div>

			<div
				v-else-if="status === 'error'"
				:data-testid="'crm-duplicate-search-result-compare-error-' + groupId"
				class="crm-duplicate-search-field-compare__error"
			>
				<Alert :design="errorAlertDesign">
					<TextSm tag="div">{{ errorMessage }}</TextSm>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-compare-retry-btn-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_ERROR_RETRY')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="loadFields"
					/>
				</Alert>
			</div>

			<div
				v-else-if="status === 'limitExceeded'"
				:data-testid="'crm-duplicate-search-result-compare-limit-' + groupId"
				class="crm-duplicate-search-field-compare__limit"
			>
				<Alert :design="limitAlertDesign">
					<TextSm tag="span">{{ limitMessage }}</TextSm>
				</Alert>
			</div>

			<TextSm
				v-else-if="status === 'empty'"
				tag="div"
				:data-testid="'crm-duplicate-search-result-compare-empty-' + groupId"
				class="crm-duplicate-search-field-compare__empty"
			>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_EMPTY') }}</TextSm>

			<template v-else>
				<div class="crm-duplicate-search-field-compare__toolbar">
					<TextSm
						tag="span"
						class="crm-duplicate-search-field-compare__filter-label"
						:class="{ '--active': !showAllFields }"
						:data-testid="'crm-duplicate-search-result-compare-filter-diff-' + groupId"
						@click="showAllFields = false"
					>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_DIFF', { '#COUNT#': String(diffCount) }) }}</TextSm>

					<span class="crm-duplicate-search-field-compare__toggle">
						<Switcher
							:data-testid="'crm-duplicate-search-result-compare-toggle-' + groupId"
							:is-checked="showAllFields"
							:options="switcherOptions"
							@check="showAllFields = true"
							@uncheck="showAllFields = false"
						/>
					</span>

					<TextSm
						tag="span"
						class="crm-duplicate-search-field-compare__filter-label"
						:class="{ '--active': showAllFields }"
						:data-testid="'crm-duplicate-search-result-compare-filter-all-' + groupId"
						@click="showAllFields = true"
					>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_ALL', { '#COUNT#': String(totalCount) }) }}</TextSm>
				</div>

				<TextSm
					v-if="visibleRows.length === 0"
					tag="div"
					:data-testid="'crm-duplicate-search-result-compare-no-diff-' + groupId"
					class="crm-duplicate-search-field-compare__no-diff"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_NO_DIFF') }}</TextSm>

				<template v-else>
				<div
					v-if="records.length > recordPageSize"
					role="group"
					:aria-label="loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_SHOWN', { '#SHOWN#': String(pageRecords.length), '#TOTAL#': String(records.length) })"
					class="crm-duplicate-search-field-compare__toolbar"
				>
					<UiButton
						v-if="recordPage > 0"
						:dataset="{ testid: 'crm-duplicate-search-compare-records-previous-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="recordPage--"
					/>
					<Text2Xs tag="span">{{ recordPage * recordPageSize + 1 }}–{{ recordPage * recordPageSize + pageRecords.length }} / {{ records.length }}</Text2Xs>
					<UiButton
						v-if="(recordPage + 1) * recordPageSize < records.length"
						:dataset="{ testid: 'crm-duplicate-search-compare-records-next-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="recordPage++"
					/>
				</div>
				<div class="crm-duplicate-search-field-compare__scroller">
					<div
						v-for="record in pageRecords"
						:key="record.entityId"
						class="crm-duplicate-search-field-compare__card"
						:data-testid="'crm-duplicate-search-result-compare-card-' + groupId + '-' + record.entityId"
					>
						<div class="crm-duplicate-search-field-compare__card-head">
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__card-title">{{ record.title }}</Text2Xs>
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__card-id">#{{ record.entityId }}</Text2Xs>
						</div>

						<div
							v-for="row in pageRows"
							:key="row.fieldId"
							class="crm-duplicate-search-field-compare__row"
							:class="{ '--differs': row.isDiffering }"
						>
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__row-title">{{ row.fieldTitle }}</Text2Xs>
							<TextSm
								tag="span"
								class="crm-duplicate-search-field-compare__row-value"
								:class="'--' + row.cellsByEntityId[record.entityId].state"
							>{{ row.cellsByEntityId[record.entityId].text }}</TextSm>
						</div>
					</div>
				</div>
				<div
					v-if="visibleRows.length > fieldPageSize"
					role="group"
					:aria-label="loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_ALL', { '#COUNT#': String(visibleRows.length) })"
					class="crm-duplicate-search-field-compare__toolbar"
				>
					<UiButton
						v-if="fieldPage > 0"
						:dataset="{ testid: 'crm-duplicate-search-compare-fields-previous-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="fieldPage--"
					/>
					<Text2Xs tag="span">{{ fieldPage * fieldPageSize + 1 }}–{{ fieldPage * fieldPageSize + pageRows.length }} / {{ visibleRows.length }}</Text2Xs>
					<UiButton
						v-if="(fieldPage + 1) * fieldPageSize < visibleRows.length"
						:dataset="{ testid: 'crm-duplicate-search-compare-fields-next-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="fieldPage++"
					/>
				</div>
				</template>
			</template>
		</div>
	`
	});

	async function loadGroupItems(runId, groupId, afterEntityId, limit) {
		try {
			const result = await searchService.loadGroupItems(runId, groupId, afterEntityId, limit);
			return {
				type: 'success',
				result
			};
		} catch (error) {
			return classify$2(error);
		}
	}
	function classify$2(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.RunNotFound) {
			return {
				type: 'reloadResult'
			};
		}
		if (view.branch === ErrorBranch.Restricted) {
			return {
				type: 'restricted',
				message: view.message
			};
		}
		return {
			type: 'error',
			message: view.message
		};
	}

	const MIN_MERGE_SELECTION = 2;
	const STALE_MERGE_EVENT = 'CrmDuplicateSearch:staleMerge';
	function mergeGroup(params) {
		const {
			gridId,
			entityTypeId,
			mergerUrl,
			runId,
			groupId,
			successorEntityId,
			donorEntityIds} = params;
		const entityIds = successorEntityId > 0 ? [successorEntityId, ...donorEntityIds.filter(id => id !== successorEntityId)] : [];
		if (entityIds.length < MIN_MERGE_SELECTION || runId <= 0 || groupId <= 0) {
			return false;
		}
		if (crm_merger_batchmergemanager.BatchMergeManager.isDuplicateSearchRunning(runId)) {
			return false;
		}
		const manager = getOrCreateManager(gridId, entityTypeId, mergerUrl, runId, groupId);
		if (manager.isRunning()) {
			return false;
		}
		manager.setEntityIds(entityIds);
		manager.execute();
		return true;
	}
	function getOrCreateManager(gridId, entityTypeId, mergerUrl, runId, groupId, onStaleMerge) {
		const managerId = `${gridId}_duplicate_search_run_${runId}_group_${groupId}`;
		const existing = crm_merger_batchmergemanager.BatchMergeManager.getItem(managerId);
		if (existing) {
			existing._settings.onStaleMerge = () => {
				main_core_events.EventEmitter.emit(STALE_MERGE_EVENT, {
					gridId,
					runId,
					groupId
				});
			} ;
			return existing;
		}
		const settings = {
			gridId,
			entityTypeId,
			extras: {
				duplicateSearch: {
					runId,
					groupId
				}
			},
			isDuplicateSearchGroupManager: true,
			canStartRequest: () => !crm_merger_batchmergemanager.BatchMergeManager.isDuplicateSearchRunning(runId),
			onRequestBlocked: () => ui_notification.Center.notify({
				content: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BUSY_HINT') ?? ''
			})
		};
		if (main_core.Type.isStringFilled(mergerUrl)) {
			settings.mergerUrl = mergerUrl;
		}
		{
			settings.onStaleMerge = () => {
				main_core_events.EventEmitter.emit(STALE_MERGE_EVENT, {
					gridId,
					runId,
					groupId
				});
			};
		}
		return crm_merger_batchmergemanager.BatchMergeManager.create(managerId, settings);
	}

	async function dismissItem(entityTypeId, runId, groupId, entityId) {
		try {
			const response = await searchService.dismiss(entityTypeId, runId, groupId, entityId);
			return {
				type: 'success',
				totalGroups: response.totalGroups
			};
		} catch (error) {
			return classify$1(error);
		}
	}
	async function refreshGroup(runId, groupId) {
		try {
			const response = await searchService.refreshGroup(runId, groupId);
			return {
				type: 'success',
				totalGroups: response.totalGroups
			};
		} catch (error) {
			if (!(error instanceof SearchServiceError)) {
				return {
					type: 'error',
					message: String(error)
				};
			}
			const view = resolveErrorView(error);
			if (view.branch === ErrorBranch.RunNotFound) {
				return {
					type: 'reloadResult'
				};
			}
			if (view.branch === ErrorBranch.Restricted) {
				return {
					type: 'restricted',
					message: view.message
				};
			}
			if (view.branch === ErrorBranch.RefreshLimitExceeded) {
				return {
					type: 'reloadResult',
					message: refreshLimitMessage(view.message)
				};
			}
			return {
				type: 'reloadResult',
				message: view.message
			};
		}
	}
	function classify$1(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		if (error.code === 'DUPLICATE_SEARCH_RESULT_REFRESH_FAILED') {
			return {
				type: 'reloadResult',
				message: error.message
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.RunNotFound) {
			return {
				type: 'reloadResult'
			};
		}
		if (view.branch === ErrorBranch.Restricted) {
			return {
				type: 'restricted',
				message: view.message
			};
		}
		if (view.branch === ErrorBranch.RefreshLimitExceeded) {
			return {
				type: 'reloadResult',
				message: refreshLimitMessage(view.message)
			};
		}
		return {
			type: 'error',
			message: view.message
		};
	}
	function refreshLimitMessage(serverMessage) {
		return main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_RESULT_REFRESH_LIMIT_EXCEEDED') ?? serverMessage;
	}

	const SuccessorReason = Object.freeze({
		Fullness: 'fullness',
		History: 'history',
		Freshness: 'freshness',
		Age: 'age'
	});
	const SuccessorReasonLangKey = Object.freeze({
		[SuccessorReason.Fullness]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FULLNESS',
		[SuccessorReason.History]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_HISTORY',
		[SuccessorReason.Freshness]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FRESHNESS',
		[SuccessorReason.Age]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_AGE'
	});

	const GROUP_ITEMS_PAGE_LIMIT = 50;
	const MIN_GROUP_SIZE_FOR_PAIRWISE_HINT = 3;
	const GroupCard = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchGroupCard',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox,
			Alert: ui_system_alert_vue.Alert,
			UiButton: ui_vue3_components_button.Button,
			Hint: ui_vue3_components_hint.Hint,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			MatchValue,
			FieldCompare
		},
		props: {
			group: {
				type: Object,
				required: true
			},
			runId: {
				type: Number,
				required: true
			},
			entityTypeId: {
				type: Number,
				required: true
			},
			gridId: {
				type: String,
				required: true
			},
			mergerUrl: {
				type: String,
				required: true
			},
			mergeLimit: {
				type: Number,
				required: true
			},
			savedState: {
				type: Object,
				default: null
			},
			dismissBlocked: {
				type: Boolean,
				default: false
			},
			beginDismiss: {
				type: Function,
				default: () => true
			},
			endDismiss: {
				type: Function,
				default: () => {}
			},
			onGroupChanged: {
				type: Function,
				default: null
			},
			onDismissReload: {
				type: Function,
				default: null
			},
			onManualRefresh: {
				type: Function,
				default: null
			}
		},
		emits: ['restricted', 'reloadResult', 'saveState', 'groupChanged'],
		setup() {
			return {
				itemsPageLimit: GROUP_ITEMS_PAGE_LIMIT,
				errorAlertDesign: ui_system_alert.AlertDesign.tintedAlert,
				warningAlertDesign: ui_system_alert.AlertDesign.tintedWarning,
				moreButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				mergeButtonStyle: ui_vue3_components_button.AirButtonStyle.FILLED,
				dismissButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_NO_ACCENT,
				successorButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT,
				compareButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				buttonSize: ui_vue3_components_button.ButtonSize.SMALL
			};
		},
		data() {
			return {
				items: [],
				itemPage: 0,
				totalItems: 0,
				hasMoreItems: false,
				isRefreshing: false,
				checkedIds: [],
				isLoadingMore: false,
				loadMoreErrorMessage: '',
				limitExceededMessage: '',
				mergeBusyMessage: '',
				dismissingIds: [],
				isAwaitingGroupUpdate: false,
				dismissErrorMessage: '',
				isCompareOpen: false,
				chosenSuccessorId: 0,
				groupGeneration: 0
			};
		},
		computed: {
			visibleItems() {
				const start = this.itemPage * GROUP_ITEMS_PAGE_LIMIT;
				return this.items.slice(start, start + GROUP_ITEMS_PAGE_LIMIT);
			},
			hasNextItemsPage() {
				return (this.itemPage + 1) * GROUP_ITEMS_PAGE_LIMIT < this.items.length;
			},
			showsPairwiseHint() {
				return !this.group.isStale && this.totalItems >= MIN_GROUP_SIZE_FOR_PAIRWISE_HINT;
			},
			lastEntityId() {
				return this.items.length > 0 ? this.items[this.items.length - 1].entityId : 0;
			},
			canMerge() {
				return !this.group.isStale && this.checkedIds.length >= MIN_MERGE_SELECTION;
			},
			checkedItems() {
				return this.items.filter(item => this.isChecked(item.entityId));
			},
			comparisonItems() {
				if (this.items.length <= this.mergeLimit) {
					return this.items;
				}
				return this.checkedItems.length >= MIN_MERGE_SELECTION ? this.checkedItems : this.visibleItems;
			},
			successorId() {
				const candidateIds = this.checkedItems.map(item => item.entityId);
				if (candidateIds.length === 0) {
					return 0;
				}
				if (candidateIds.includes(this.chosenSuccessorId)) {
					return this.chosenSuccessorId;
				}
				const successorEntityId = this.group.successorEntityId ?? 0;
				if (candidateIds.includes(successorEntityId)) {
					return successorEntityId;
				}
				return candidateIds[0];
			},
			isProposalShown() {
				const successorEntityId = this.group.successorEntityId ?? 0;
				return !this.group.isStale && successorEntityId > 0 && this.items.some(item => item.entityId === successorEntityId);
			},
			noteItemId() {
				if (this.canMerge) {
					return this.successorId;
				}
				return this.isProposalShown ? this.group.successorEntityId ?? 0 : 0;
			},
			successorNote() {
				if (this.successorReasonLangKey === '') {
					return this.canMerge ? this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE_PLAIN') : this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL_PLAIN');
				}
				const reason = {
					'#REASON#': this.loc(this.successorReasonLangKey)
				};
				return this.canMerge ? this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE', reason) : this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL', reason);
			},
			successorReasonLangKey() {
				if (this.noteItemId === 0) {
					return '';
				}
				const hasProposal = (this.group.successorEntityId ?? 0) > 0;
				if (hasProposal && this.noteItemId === this.group.successorEntityId) {
					const successorReason = this.group.successorReason;
					return successorReason ? SuccessorReasonLangKey[successorReason] ?? '' : '';
				}
				if (this.noteItemId === this.chosenSuccessorId) {
					return 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_MANUAL';
				}
				return hasProposal ? 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FALLBACK' : '';
			},
			compareButtonText() {
				return this.isCompareOpen ? this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_HIDE_BTN') : this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_BTN');
			}
		},
		watch: {
			group() {
				this.seedFromGroup();
			}
		},
		created() {
			this.seedFromGroup();
			if (this.savedState) {
				this.items = [...this.savedState.items];
				this.itemPage = Math.min(this.savedState.itemPage ?? 0, Math.max(0, Math.ceil(this.items.length / GROUP_ITEMS_PAGE_LIMIT) - 1));
				this.totalItems = this.savedState.totalItems;
				this.hasMoreItems = this.savedState.hasMoreItems;
				this.checkedIds = [...this.savedState.checkedIds];
				this.chosenSuccessorId = this.savedState.chosenSuccessorId;
				this.isCompareOpen = this.savedState.isCompareOpen;
			}
		},
		mounted() {
			main_core_events.EventEmitter.subscribe(STALE_MERGE_EVENT, this.handleStaleMerge);
		},
		beforeUnmount() {
			this.$emit('saveState', this.group.groupId, this.getState());
			main_core_events.EventEmitter.unsubscribe(STALE_MERGE_EVENT, this.handleStaleMerge);
		},
		methods: {
			getState() {
				return {
					items: [...this.items],
					itemPage: this.itemPage,
					totalItems: this.totalItems,
					hasMoreItems: this.hasMoreItems,
					checkedIds: [...this.checkedIds],
					chosenSuccessorId: this.chosenSuccessorId,
					isCompareOpen: this.isCompareOpen
				};
			},
			handleStaleMerge(event) {
				const params = event.getData() ?? {};
				if (params.gridId === this.gridId && params.runId === this.runId && params.groupId === this.group.groupId) {
					this.$emit('reloadResult');
				}
			},
			seedFromGroup() {
				const group = this.group;
				this.groupGeneration += 1;
				this.items = [...group.items];
				this.itemPage = 0;
				this.totalItems = group.totalItems;
				this.hasMoreItems = group.hasMoreItems;
				this.checkedIds = group.isMergeable && !group.isStale ? group.items.map(item => item.entityId) : [];
				this.isLoadingMore = false;
				this.isRefreshing = false;
				this.loadMoreErrorMessage = '';
				this.limitExceededMessage = '';
				this.mergeBusyMessage = '';
				this.dismissingIds = [];
				this.isAwaitingGroupUpdate = false;
				this.dismissErrorMessage = '';
				this.isCompareOpen = false;
				this.chosenSuccessorId = 0;
			},
			isChecked(entityId) {
				return this.checkedIds.includes(entityId);
			},
			hasSuccessorNote(entityId) {
				return this.noteItemId > 0 && entityId === this.noteItemId;
			},
			canPickSuccessor(entityId) {
				return this.canMerge && this.isChecked(entityId) && entityId !== this.successorId;
			},
			handlePickSuccessor(entityId) {
				if (!this.isChecked(entityId)) {
					return;
				}
				this.chosenSuccessorId = entityId;
			},
			handleToggleItem(entityId, checked) {
				this.limitExceededMessage = '';
				if (!checked) {
					this.checkedIds = this.checkedIds.filter(id => id !== entityId);
					return;
				}
				if (this.checkedIds.length >= this.mergeLimit) {
					this.limitExceededMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_LIMIT_HINT', {
						'#LIMIT#': String(this.mergeLimit)
					});
					return;
				}
				this.checkedIds = [...this.checkedIds, entityId];
			},
			async handleLoadMore() {
				if (this.group.isStale || this.isLoadingMore || !this.hasMoreItems) {
					return;
				}
				this.isLoadingMore = true;
				this.loadMoreErrorMessage = '';
				const generation = this.groupGeneration;
				const outcome = await loadGroupItems(this.runId, this.group.groupId, this.lastEntityId, GROUP_ITEMS_PAGE_LIMIT);
				if (generation !== this.groupGeneration) {
					return;
				}
				this.isLoadingMore = false;
				switch (outcome.type) {
					case 'success':
						const firstNewIndex = this.items.length;
						this.items = [...this.items, ...outcome.result.items];
						if (outcome.result.items.length > 0) {
							this.itemPage = Math.floor(firstNewIndex / GROUP_ITEMS_PAGE_LIMIT);
						}
						this.totalItems = outcome.result.totalItems;
						this.hasMoreItems = outcome.result.hasMore;
						break;
					case 'reloadResult':
						this.$emit('reloadResult');
						break;
					case 'restricted':
						this.$emit('restricted', outcome.message);
						break;
					default:
						this.loadMoreErrorMessage = outcome.message;
				}
			},
			showNextItems() {
				if (this.hasNextItemsPage) {
					this.itemPage += 1;
				}
			},
			showPreviousItems() {
				this.itemPage = Math.max(0, this.itemPage - 1);
			},
			handleMerge() {
				if (!this.canMerge) {
					return;
				}
				this.mergeBusyMessage = '';
				const started = mergeGroup({
					gridId: this.gridId,
					entityTypeId: this.entityTypeId,
					mergerUrl: this.mergerUrl,
					runId: this.runId,
					groupId: this.group.groupId,
					successorEntityId: this.successorId,
					donorEntityIds: this.checkedItems.map(item => item.entityId).filter(entityId => entityId !== this.successorId)});
				if (!started) {
					this.mergeBusyMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BUSY_HINT');
				}
			},
			isDismissing(entityId) {
				return this.dismissingIds.includes(entityId);
			},
			async handleDismiss(entityId) {
				if (this.dismissBlocked || this.dismissingIds.length > 0 || this.isAwaitingGroupUpdate) {
					return;
				}
				const removedIndex = this.items.findIndex(item => item.entityId === entityId);
				if (removedIndex === -1) {
					return;
				}
				if (!this.beginDismiss()) {
					return;
				}
				const removedItem = this.items[removedIndex];
				const wasChecked = this.isChecked(entityId);
				const previousItemPage = this.itemPage;
				this.items = this.items.filter(item => item.entityId !== entityId);
				this.itemPage = Math.min(this.itemPage, Math.max(0, Math.ceil(this.items.length / GROUP_ITEMS_PAGE_LIMIT) - 1));
				this.checkedIds = this.checkedIds.filter(id => id !== entityId);
				this.dismissErrorMessage = '';
				this.dismissingIds = [...this.dismissingIds, entityId];
				const generation = this.groupGeneration;
				const outcome = await dismissItem(this.entityTypeId, this.runId, this.group.groupId, entityId);
				if (outcome.type === 'reloadResult' && this.onDismissReload) {
					this.endDismiss();
					this.onDismissReload(outcome.message ?? '');
					return;
				}
				if (generation !== this.groupGeneration) {
					if (outcome.type === 'success') {
						this.isAwaitingGroupUpdate = true;
						this.notifyGroupChanged(outcome.totalGroups);
					} else {
						this.endDismiss();
						if (outcome.type === 'reloadResult') {
							this.$emit('reloadResult', outcome.message ?? '');
						}
					}
					return;
				}
				this.dismissingIds = this.dismissingIds.filter(id => id !== entityId);
				switch (outcome.type) {
					case 'success':
						this.isAwaitingGroupUpdate = true;
						this.notifyGroupChanged(outcome.totalGroups);
						break;
					case 'reloadResult':
						this.endDismiss();
						this.$emit('reloadResult', outcome.message ?? '');
						break;
					case 'restricted':
						this.endDismiss();
						this.restoreItem(removedItem, removedIndex, wasChecked);
						this.itemPage = previousItemPage;
						this.$emit('restricted', outcome.message);
						break;
					default:
						this.endDismiss();
						this.restoreItem(removedItem, removedIndex, wasChecked);
						this.itemPage = previousItemPage;
						this.dismissErrorMessage = outcome.message;
				}
			},
			notifyGroupChanged(totalGroups) {
				if (this.onGroupChanged) {
					this.onGroupChanged(this.group.groupId, totalGroups);
				} else {
					this.$emit('groupChanged', this.group.groupId, totalGroups);
				}
			},
			restoreItem(item, index, wasChecked) {
				const items = [...this.items];
				items.splice(index, 0, item);
				this.items = items;
				if (!wasChecked || this.isChecked(item.entityId)) {
					return;
				}
				if (this.checkedIds.length >= this.mergeLimit) {
					this.limitExceededMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_LIMIT_HINT', {
						'#LIMIT#': String(this.mergeLimit)
					});
					return;
				}
				this.checkedIds = [...this.checkedIds, item.entityId];
			},
			handleToggleCompare() {
				if (this.group.isStale) {
					return;
				}
				this.isCompareOpen = !this.isCompareOpen;
			},
			async handleRefresh() {
				if (!this.group.isStale || this.isRefreshing) {
					return;
				}
				this.isRefreshing = true;
				const generation = this.groupGeneration;
				const outcome = await refreshGroup(this.runId, this.group.groupId);
				if (this.onManualRefresh) {
					this.isRefreshing = false;
					this.onManualRefresh(outcome);
					return;
				}
				if (generation !== this.groupGeneration) {
					return;
				}
				this.isRefreshing = false;
				switch (outcome.type) {
					case 'success':
						this.$emit('reloadResult');
						break;
					case 'reloadResult':
						this.$emit('reloadResult', outcome.message ?? '');
						break;
					case 'restricted':
						this.$emit('restricted', outcome.message);
						break;
					default:
						this.$emit('reloadResult', outcome.message);
				}
			},
			handleCompareReload() {
				this.$emit('reloadResult');
			},
			handleCompareRestricted(message) {
				this.$emit('restricted', message);
			}
		},
		template: `
		<div
			class="crm-duplicate-search-group-card"
			:data-testid="'crm-duplicate-search-result-group-' + group.groupId"
		>
			<Alert v-if="group.isStale" :design="warningAlertDesign" :data-testid="'crm-duplicate-search-result-stale-' + group.groupId">
				<TextSm>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_STALE_HINT') }}</TextSm>
			</Alert>

			<Text2Xs
				v-if="showsPairwiseHint"
				tag="div"
				class="crm-duplicate-search-group-card__hint"
				:data-testid="'crm-duplicate-search-result-group-hint-' + group.groupId"
			>
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_HINT') }}
			</Text2Xs>

			<div class="crm-duplicate-search-group-card__items">
				<div
					v-for="item in visibleItems"
					:key="item.entityId"
					class="crm-duplicate-search-group-card__item"
				>
					<Checkbox
						v-if="!group.isStale"
						:data-testid="'crm-duplicate-search-result-item-' + group.groupId + '-' + item.entityId"
						:modelValue="isChecked(item.entityId)"
						@update:modelValue="(checked) => handleToggleItem(item.entityId, checked)"
					/>

					<div class="crm-duplicate-search-group-card__item-body">
						<div class="crm-duplicate-search-group-card__item-header">
							<a
								:href="item.detailUrl"
								class="crm-duplicate-search-group-card__item-title"
							>{{ item.title }}</a>

							<span class="crm-duplicate-search-group-card__item-actions">
								<UiButton
									v-if="canPickSuccessor(item.entityId)"
									:dataset="{ testid: 'crm-duplicate-search-result-successor-btn-' + group.groupId + '-' + item.entityId }"
									:text="loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PICK_BTN')"
									:style="successorButtonStyle"
									:size="buttonSize"
									@click="handlePickSuccessor(item.entityId)"
								/>

								<UiButton
									:dataset="{ testid: 'crm-duplicate-search-result-dismiss-btn-' + group.groupId + '-' + item.entityId }"
									:text="loc('CRM_DUPLICATE_SEARCH_RESULT_DISMISS_BTN')"
									:style="dismissButtonStyle"
									:size="buttonSize"
									:loading="isDismissing(item.entityId)"
									:disabled="dismissBlocked || dismissingIds.length > 0 || isAwaitingGroupUpdate"
									@click="handleDismiss(item.entityId)"
								/>
								<Hint :text="loc('CRM_DUPLICATE_SEARCH_RESULT_DISMISS_HINT')" />
							</span>
						</div>

						<Text2Xs
							v-if="hasSuccessorNote(item.entityId)"
							tag="div"
							class="crm-duplicate-search-group-card__successor"
							:data-testid="'crm-duplicate-search-result-successor-note-' + group.groupId + '-' + item.entityId"
						>
							{{ successorNote }}
						</Text2Xs>

						<div class="crm-duplicate-search-group-card__matches">
							<MatchValue v-for="match in item.matches" :key="match.fieldId" :match="match" />
						</div>
					</div>
				</div>
			</div>

			<Alert v-if="dismissErrorMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ dismissErrorMessage }}</TextSm>
			</Alert>

			<Alert v-if="limitExceededMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ limitExceededMessage }}</TextSm>
			</Alert>

			<Alert v-if="mergeBusyMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ mergeBusyMessage }}</TextSm>
			</Alert>

			<TextSm
				v-if="canMerge"
				tag="div"
				class="crm-duplicate-search-group-card__merge-note"
				:data-testid="'crm-duplicate-search-result-merge-note-' + group.groupId"
			>
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_TIMELINE_NOTE') }}
			</TextSm>

			<div class="crm-duplicate-search-group-card__footer">
				<Text2Xs tag="span" class="crm-duplicate-search-group-card__shown">
					{{ loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_SHOWN', { '#SHOWN#': String(visibleItems.length), '#TOTAL#': String(totalItems) }) }}
				</Text2Xs>
				<Text2Xs v-if="itemPage > 0 || hasNextItemsPage || hasMoreItems" tag="span">
					{{ itemPage * itemsPageLimit + 1 }}–{{ itemPage * itemsPageLimit + visibleItems.length }}
				</Text2Xs>
				<UiButton
					v-if="itemPage > 0"
					:dataset="{ testid: 'crm-duplicate-search-result-items-previous-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissBlocked || isAwaitingGroupUpdate"
					@click="showPreviousItems"
				/>
				<UiButton
					v-if="hasNextItemsPage"
					:dataset="{ testid: 'crm-duplicate-search-result-items-next-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissBlocked || isAwaitingGroupUpdate"
					@click="showNextItems"
				/>

				<UiButton
					v-if="!group.isStale && hasMoreItems && !hasNextItemsPage"
					:dataset="{ testid: 'crm-duplicate-search-result-group-more-btn-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_MORE_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isLoadingMore"
					@click="handleLoadMore"
				/>

				<UiButton
					v-if="group.isStale"
					:dataset="{ testid: 'crm-duplicate-search-result-refresh-btn-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_REFRESH')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isRefreshing"
					@click="handleRefresh"
				/>

				<template v-else>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-compare-btn-' + group.groupId }"
						:text="compareButtonText"
						:style="compareButtonStyle"
						:size="buttonSize"
						@click="handleToggleCompare"
					/>

					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-merge-btn-' + group.groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BTN')"
						:style="mergeButtonStyle"
						:size="buttonSize"
						:disabled="!canMerge"
						@click="handleMerge"
					/>
				</template>
			</div>

			<TextSm v-if="!group.isStale && checkedIds.length < 2" tag="div" class="crm-duplicate-search-group-card__merge-hint">
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_HINT_MIN') }}
			</TextSm>

			<Alert v-if="loadMoreErrorMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ loadMoreErrorMessage }}</TextSm>
			</Alert>

			<FieldCompare
				v-if="isCompareOpen"
				:run-id="runId"
				:group-id="group.groupId"
				:records="comparisonItems"
				:merge-limit="mergeLimit"
				@restricted="handleCompareRestricted"
				@reload-result="handleCompareReload"
			/>
		</div>
	`
	});

	const ResultNotes = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchResultNotes',
		components: {
			Alert: ui_system_alert_vue.Alert,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			resultIncomplete: {
				type: Boolean,
				required: true
			},
			hasGroups: {
				type: Boolean,
				required: true
			},
			runState: {
				type: String,
				default: null
			},
			autoMerge: {
				type: Boolean,
				default: undefined
			}
		},
		setup() {
			return {
				alertDesign: ui_system_alert.AlertDesign.tintedWarning
			};
		},
		data() {
			return {
				isIncompleteDismissed: false
			};
		},
		computed: {
			mergeMessageKey() {
				if (!this.hasGroups || this.runState !== RunState.Done || !main_core.Type.isBoolean(this.autoMerge)) {
					return '';
				}
				return this.autoMerge ? 'CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_UNFINISHED' : 'CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_DISABLED';
			},
			showIncompleteAlert() {
				return this.resultIncomplete && !this.isIncompleteDismissed;
			},
			messageKey() {
				return this.hasGroups ? 'CRM_DUPLICATE_SEARCH_RESULT_INCOMPLETE' : 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY_INCOMPLETE';
			},
			incompleteAnnouncement() {
				return this.resultIncomplete ? this.loc(this.messageKey) : '';
			}
		},
		watch: {
			incompleteAnnouncement(message, previousMessage) {
				if (message !== '' && message !== previousMessage) {
					ui_a11y.LiveAnnouncer.announce(message, 'polite');
				}
			}
		},
		methods: {
			handleDismissIncomplete() {
				this.isIncompleteDismissed = true;
			}
		},
		template: `
		<div v-if="showIncompleteAlert || mergeMessageKey !== ''" class="crm-duplicate-search-result-notes">
			<div v-if="mergeMessageKey !== ''" data-testid="crm-duplicate-search-result-merge-mode-alert">
				<Alert :design="alertDesign">
					<TextSm tag="span">{{ loc(mergeMessageKey) }}</TextSm>
				</Alert>
			</div>
			<!-- \`Alert\`'s template has two top-level nodes (its own root div plus a v-if close-button,
					 counted as a root candidate by Vue even when the condition is false) — a fallthrough
					 \`data-testid\` on the tag itself never reaches the DOM. The testid moves to this plain
					 wrapper instead of the component (\`ui.system.alert.vue\` is outside this feature's
					 module and not this fix's to change). -->
			<div v-if="showIncompleteAlert" data-testid="crm-duplicate-search-result-incomplete-alert">
				<Alert
					:design="alertDesign"
					hasCloseButton
					@closeButtonClick="handleDismissIncomplete"
				>
					<TextSm tag="span">{{ loc(messageKey) }}</TextSm>
				</Alert>
			</div>
		</div>
	`
	});

	async function loadResult(runId, afterGroupId, afterGroupOrderId, limit) {
		try {
			const result = await searchService.loadResult(runId, afterGroupId, afterGroupOrderId, limit);
			return {
				type: 'success',
				result
			};
		} catch (error) {
			return classify(error);
		}
	}
	function classify(error) {
		if (!(error instanceof SearchServiceError)) {
			return {
				type: 'error',
				message: String(error)
			};
		}
		const view = resolveErrorView(error);
		if (view.branch === ErrorBranch.RunNotFound) {
			return {
				type: 'expired'
			};
		}
		if (view.branch === ErrorBranch.Restricted) {
			return {
				type: 'restricted',
				message: view.message
			};
		}
		return {
			type: 'error',
			message: view.message
		};
	}

	const RESULT_PAGE_LIMIT = 10;
	const RESULT_RENDER_LIMIT = 10;
	const BATCH_MERGE_COMPLETE_EVENT = 'BX.Crm.BatchMergeManager:onComplete';
	const ResultList = ui_vue3.defineComponent({
		name: 'CrmDuplicateSearchResultList',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BLine: ui_system_skeleton_vue.BLine,
			UiButton: ui_vue3_components_button.Button,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			GroupCard,
			ResultNotes
		},
		props: {
			runId: {
				type: Number,
				required: true
			},
			entityTypeId: {
				type: Number,
				required: true
			},
			gridId: {
				type: String,
				required: true
			}
		},
		emits: ['restartSearch', 'restricted'],
		setup() {
			return {
				retryButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				moreButtonStyle: ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT,
				restartButtonStyle: ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT,
				buttonSize: ui_vue3_components_button.ButtonSize.SMALL,
				errorAlertDesign: ui_system_alert.AlertDesign.tintedAlert,
				skeletonRows: [0, 1, 2]
			};
		},
		data() {
			return {
				status: 'loading',
				errorMessage: '',
				loadMoreErrorMessage: '',
				groupRefreshErrorMessage: '',
				groups: [],
				nextGroupId: null,
				nextGroupOrderId: null,
				hasMore: false,
				totalGroups: 0,
				runState: null,
				autoMerge: undefined,
				skippedBuckets: 0,
				resultIncomplete: false,
				incompleteBuckets: 0,
				mergeLimit: 0,
				mergerUrl: '',
				isLoadingMore: false,
				dismissInProgress: false,
				pendingGroupUpdates: 0,
				fetchGeneration: 0,
				groupPage: 0,
				groupPagesLoaded: 0,
				groupPageCursors: [{
					afterGroupId: 0,
					afterGroupOrderId: 0,
					nextGroupId: null,
					nextGroupOrderId: null,
					hasMore: false,
					startIndex: 0,
					endIndex: 0
				}],
				cardStates: {}
			};
		},
		computed: {
			visibleGroups() {
				return this.groups.filter(group => group.isStale || group.totalItems > 1).slice(this.groupPage * RESULT_RENDER_LIMIT, (this.groupPage + 1) * RESULT_RENDER_LIMIT);
			},
			hasMoreVisibleGroups() {
				return this.groups.filter(group => group.isStale || group.totalItems > 1).length > (this.groupPage + 1) * RESULT_RENDER_LIMIT;
			},
			isEmpty() {
				return this.status === 'ready' && this.totalGroups === 0 && !this.hasMore;
			},
			emptyMessageKey() {
				return this.resultIncomplete ? 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY_INCOMPLETE' : 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY';
			}
		},
		mounted() {
			main_core_events.EventEmitter.subscribe(BATCH_MERGE_COMPLETE_EVENT, this.handleBatchMergeComplete, {
				compatMode: true
			});
			void this.loadFirstPage();
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(BATCH_MERGE_COMPLETE_EVENT, this.handleBatchMergeComplete);
		},
		methods: {
			async loadFirstPage() {
				this.status = 'loading';
				this.errorMessage = '';
				this.loadMoreErrorMessage = '';
				this.isLoadingMore = false;
				await this.fetchPage(0, 0, false);
			},
			async loadMore() {
				if (this.isLoadingMore || this.dismissInProgress || !this.hasMore || this.nextGroupId === null || this.nextGroupOrderId === null) {
					return;
				}
				this.isLoadingMore = true;
				this.loadMoreErrorMessage = '';
				const request = this.fetchPage(this.nextGroupId, this.nextGroupOrderId, true);
				const generation = this.fetchGeneration;
				await request;
				if (generation === this.fetchGeneration) {
					this.isLoadingMore = false;
				}
			},
			showMoreGroups() {
				if (!this.dismissInProgress) {
					this.groupPage += 1;
				}
			},
			showPreviousGroups() {
				if (!this.dismissInProgress) {
					this.groupPage = Math.max(0, this.groupPage - 1);
				}
			},
			saveCardState(groupId, state) {
				if (this.status === 'ready' && this.groups.some(group => group.groupId === groupId)) {
					this.cardStates[groupId] = state;
				}
			},
			async fetchPage(afterGroupId, afterGroupOrderId, append, replacePageIndex) {
				const generation = ++this.fetchGeneration;
				const outcome = await loadResult(this.runId, afterGroupId, afterGroupOrderId, RESULT_PAGE_LIMIT);
				if (generation !== this.fetchGeneration) {
					return;
				}
				switch (outcome.type) {
					case 'success':
						this.applyPage(outcome.result, append, afterGroupId, afterGroupOrderId, replacePageIndex);
						this.status = 'ready';
						break;
					case 'expired':
						this.status = 'expired';
						break;
					case 'restricted':
						this.$emit('restricted', outcome.message);
						break;
					default:
						if (append) {
							this.loadMoreErrorMessage = outcome.message;
						} else {
							this.status = 'error';
							this.errorMessage = outcome.message;
						}
				}
			},
			applyResultMetadata(result) {
				this.runState = result.state;
				this.autoMerge = result.autoMerge;
				this.skippedBuckets = result.skippedBuckets;
				this.resultIncomplete = result.resultIncomplete ?? result.skippedBuckets > 0;
				this.incompleteBuckets = result.incompleteBuckets ?? result.skippedBuckets;
			},
			applyPage(result, append, afterGroupId, afterGroupOrderId, replacePageIndex) {
				if (replacePageIndex !== undefined) {
					const pageCursor = this.groupPageCursors[replacePageIndex];
					const pageStart = pageCursor?.startIndex ?? 0;
					const pageEnd = pageCursor?.endIndex ?? pageStart;
					const pageSizeDelta = result.groups.length - (pageEnd - pageStart);
					this.groups = [...this.groups.slice(0, pageStart), ...result.groups, ...this.groups.slice(pageEnd)];
					this.groupPageCursors = this.groupPageCursors.map((cursor, index) => {
						if (index === replacePageIndex) {
							return {
								...cursor,
								afterGroupId,
								afterGroupOrderId,
								nextGroupId: result.nextGroupId,
								nextGroupOrderId: result.nextGroupOrderId,
								hasMore: result.hasMore,
								endIndex: pageStart + result.groups.length
							};
						}
						if (index > replacePageIndex) {
							return {
								...cursor,
								...(index === replacePageIndex + 1 && {
									afterGroupId: result.nextGroupId ?? cursor.afterGroupId,
									afterGroupOrderId: result.nextGroupOrderId ?? cursor.afterGroupOrderId
								}),
								startIndex: cursor.startIndex + pageSizeDelta,
								endIndex: cursor.endIndex + pageSizeDelta
							};
						}
						return cursor;
					});
					this.groupPagesLoaded = this.groupPageCursors.length;
					this.groupPage = Math.min(this.groupPage, Math.max(0, Math.ceil(this.groups.filter(group => group.isStale || group.totalItems > 1).length / RESULT_RENDER_LIMIT) - 1));
					this.cardStates = Object.fromEntries(Object.entries(this.cardStates).filter(([cachedGroupId]) => this.groups.some(group => group.groupId === Number(cachedGroupId))));
				} else if (append) {
					const startIndex = this.groups.length;
					this.groupPageCursors[this.groupPagesLoaded] = {
						afterGroupId,
						afterGroupOrderId,
						nextGroupId: result.nextGroupId,
						nextGroupOrderId: result.nextGroupOrderId,
						hasMore: result.hasMore,
						startIndex,
						endIndex: startIndex + result.groups.length
					};
					this.groupPagesLoaded += 1;
					if (result.groups.some(group => group.isStale || group.totalItems > 1)) {
						const visibleCount = this.groups.filter(group => group.isStale || group.totalItems > 1).length;
						this.groupPage = Math.floor(visibleCount / RESULT_RENDER_LIMIT);
					}
					this.groups = [...this.groups, ...result.groups];
				} else {
					this.groupPage = 0;
					this.groupPagesLoaded = 1;
					this.groupPageCursors = [{
						afterGroupId,
						afterGroupOrderId,
						nextGroupId: result.nextGroupId,
						nextGroupOrderId: result.nextGroupOrderId,
						hasMore: result.hasMore,
						startIndex: 0,
						endIndex: result.groups.length
					}];
					this.cardStates = {};
					this.groups = result.groups;
				}
				const lastPageCursor = replacePageIndex === undefined ? null : this.groupPageCursors[this.groupPageCursors.length - 1];
				this.nextGroupId = lastPageCursor ? lastPageCursor.nextGroupId : result.nextGroupId;
				this.nextGroupOrderId = lastPageCursor ? lastPageCursor.nextGroupOrderId : result.nextGroupOrderId;
				this.hasMore = lastPageCursor ? lastPageCursor.hasMore : result.hasMore;
				this.totalGroups = result.totalGroups;
				this.applyResultMetadata(result);
				this.mergeLimit = result.mergeLimit;
				this.mergerUrl = result.mergerUrl;
			},
			handleRestricted(message) {
				this.$emit('restricted', message);
			},
			handleBatchMergeComplete() {
				this.handleGroupsChanged();
			},
			handleGroupsChanged(message = '') {
				this.groupRefreshErrorMessage = message;
				void this.loadFirstPage();
			},
			handleManualRefresh(outcome) {
				if (outcome.type === 'restricted') {
					this.handleRestricted(outcome.message);
					return;
				}
				this.handleGroupsChanged(outcome.type === 'success' ? '' : outcome.message ?? '');
			},
			beginDismiss() {
				if (this.dismissInProgress || this.status !== 'ready') {
					return false;
				}
				this.dismissInProgress = true;
				this.fetchGeneration += 1;
				this.isLoadingMore = false;
				return true;
			},
			endDismiss() {
				this.dismissInProgress = false;
			},
			async handleGroupChanged(groupId) {
				const groupIndex = this.groups.findIndex(group => group.groupId === groupId);
				if (this.status !== 'ready' || groupIndex === -1) {
					this.endDismiss();
					this.handleGroupsChanged();
					return;
				}
				const pageIndex = this.groupPageCursors.findIndex(cursor => groupIndex >= cursor.startIndex && groupIndex < cursor.endIndex);
				if (pageIndex === -1) {
					this.endDismiss();
					this.handleGroupsChanged();
					return;
				}
				const {
					afterGroupId,
					afterGroupOrderId
				} = this.groupPageCursors[pageIndex];
				const previousNextGroupId = this.groupPageCursors[pageIndex].nextGroupId;
				const previousNextGroupOrderId = this.groupPageCursors[pageIndex].nextGroupOrderId;
				const previousTotalGroups = this.totalGroups;
				const previousCardStates = {
					...this.cardStates
				};
				const cards = this.$refs.groupCards ?? [];
				cards.forEach(card => {
					if (main_core.Type.isFunction(card.getState)) {
						previousCardStates[card.group.groupId] = card.getState();
					}
				});
				delete previousCardStates[groupId];
				this.cardStates = previousCardStates;
				this.pendingGroupUpdates += 1;
				this.endDismiss();
				this.status = 'loading';
				this.errorMessage = '';
				this.loadMoreErrorMessage = '';
				this.isLoadingMore = false;
				let isSuperseded = false;
				const request = this.fetchPage(afterGroupId, afterGroupOrderId, false, pageIndex);
				const generation = this.fetchGeneration;
				await request;
				isSuperseded = generation !== this.fetchGeneration;
				if (!isSuperseded) {
					const refreshedCursor = this.groupPageCursors[pageIndex];
					const pageBoundaryChanged = refreshedCursor.nextGroupId !== previousNextGroupId || refreshedCursor.nextGroupOrderId !== previousNextGroupOrderId || this.totalGroups !== previousTotalGroups;
					if (pageBoundaryChanged || !refreshedCursor.hasMore || refreshedCursor.nextGroupId === null || refreshedCursor.nextGroupOrderId === null) {
						this.groups = this.groups.slice(0, refreshedCursor.endIndex);
						this.groupPageCursors = this.groupPageCursors.slice(0, pageIndex + 1);
						this.groupPagesLoaded = this.groupPageCursors.length;
						this.nextGroupId = refreshedCursor.nextGroupId;
						this.nextGroupOrderId = refreshedCursor.nextGroupOrderId;
						this.hasMore = refreshedCursor.hasMore;
					}
				}
				this.pendingGroupUpdates -= 1;
				if (isSuperseded) {
					return;
				}
				this.cardStates = Object.fromEntries(Object.entries(previousCardStates).filter(([cachedGroupId]) => this.groups.some(group => group.groupId === Number(cachedGroupId))));
			},
			handleRestartSearch() {
				this.$emit('restartSearch');
			}
		},
		template: `
		<div class="crm-duplicate-search-result">
			<!-- Rendered unconditionally, outside the status branches below, so this instance is
					 never torn down and recreated by a \`loadFirstPage()\` (a merge, a dismiss-triggered
					 reload) — a note the user already closed must not come back on every such reload
					 (its own dismissed-state lives in this component instance, for as long as this screen
					 stays mounted). The merge note is visible only for a loaded result. -->
			<ResultNotes
				:result-incomplete="resultIncomplete"
				:has-groups="totalGroups > 0"
				:run-state="status === 'ready' ? runState : null"
				:auto-merge="autoMerge"
			/>

			<div v-if="status === 'loading'" class="crm-duplicate-search-result__skeleton">
				<BLine v-for="row in skeletonRows" :key="row" :height="72" />
			</div>

			<div v-else-if="status === 'error'" data-testid="crm-duplicate-search-result-error" class="crm-duplicate-search-result__error">
				<Alert :design="errorAlertDesign">
					<TextSm tag="div">{{ errorMessage }}</TextSm>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-error-retry-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_ERROR_RETRY')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="loadFirstPage"
					/>
				</Alert>
			</div>

			<div v-else-if="status === 'expired'" data-testid="crm-duplicate-search-result-expired" class="crm-duplicate-search-result__expired">
				<TextSm tag="div">{{ loc('CRM_DUPLICATE_SEARCH_RESULT_EXPIRED') }}</TextSm>
				<UiButton
					:dataset="{ testid: 'crm-duplicate-search-result-restart-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_RESTART_BTN')"
					:style="restartButtonStyle"
					:size="buttonSize"
					@click="handleRestartSearch"
				/>
			</div>

			<template v-else>
				<div class="crm-duplicate-search-result__header">
					<HeadlineXs tag="span">
						{{ loc('CRM_DUPLICATE_SEARCH_RESULT_TOTAL_GROUPS', { '#COUNT#': String(totalGroups) }) }}
					</HeadlineXs>

					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-restart-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_RESTART_BTN')"
						:style="restartButtonStyle"
						:size="buttonSize"
						@click="handleRestartSearch"
					/>
				</div>

				<Alert v-if="groupRefreshErrorMessage" :design="errorAlertDesign" data-testid="crm-duplicate-search-result-refresh-error">
					<TextSm>{{ groupRefreshErrorMessage }}</TextSm>
				</Alert>

				<TextSm v-if="isEmpty" data-testid="crm-duplicate-search-result-empty" tag="div" class="crm-duplicate-search-result__empty">
					{{ loc(emptyMessageKey) }}
				</TextSm>

				<div v-else class="crm-duplicate-search-result__groups">
					<GroupCard
						v-for="group in visibleGroups"
						:key="group.groupId"
						ref="groupCards"
						:group="group"
						:run-id="runId"
						:entity-type-id="entityTypeId"
						:grid-id="gridId"
						:merger-url="mergerUrl"
						:merge-limit="mergeLimit"
						:saved-state="cardStates[group.groupId] ?? null"
						:dismiss-blocked="dismissInProgress"
						:begin-dismiss="beginDismiss"
						:end-dismiss="endDismiss"
						:on-group-changed="handleGroupChanged"
						:on-dismiss-reload="handleGroupsChanged"
						:on-manual-refresh="handleManualRefresh"
						@save-state="saveCardState"
						@restricted="handleRestricted"
						@reload-result="handleGroupsChanged"
					/>
				</div>

				<UiButton
					v-if="groupPage > 0"
					:dataset="{ testid: 'crm-duplicate-search-result-previous-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissInProgress"
					@click="showPreviousGroups"
				/>

				<UiButton
					v-if="hasMoreVisibleGroups"
					:dataset="{ testid: 'crm-duplicate-search-result-render-more-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissInProgress"
					@click="showMoreGroups"
				/>

				<UiButton
					v-if="hasMore && !hasMoreVisibleGroups"
					:dataset="{ testid: 'crm-duplicate-search-result-more-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_MORE_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isLoadingMore"
					:disabled="dismissInProgress || pendingGroupUpdates > 0"
					@click="loadMore"
				/>

				<Alert v-if="loadMoreErrorMessage" :design="errorAlertDesign">
					<TextSm tag="span">{{ loadMoreErrorMessage }}</TextSm>
				</Alert>
			</template>
		</div>
	`
	});

	function restartSearch(host) {
		host.closeResult();
		host.openRuleEditor({
			entityIds: host.entityIds
		});
	}

	const RESULT_SLIDER_WIDTH = 900;
	function getBitrixVue() {
		return window.BX.Vue3.BitrixVue;
	}
	class ResultSlider {
		#sliderId;
		#runId;
		#params;
		#app = null;
		#isDestroyed = false;
		#restartEntityIds;
		constructor(params) {
			this.#params = params;
			this.#runId = params.runId;
			this.#restartEntityIds = params.restartEntityIds;
			this.#sliderId = `crm-duplicate-search-result-${params.gridId}`;
		}
		setRestartEntityIds(entityIds) {
			this.#restartEntityIds = entityIds;
		}
		open() {
			main_sidepanel.SidePanel.Instance.open(this.#sliderId, {
				width: RESULT_SLIDER_WIDTH,
				cacheable: false,
				title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
				contentCallback: () => Promise.resolve(this.#createRoot()),
				events: {
					onCloseComplete: () => this.destroy(),
					onDestroyComplete: () => this.destroy()
				}
			});
		}
		isOpenFor(runId) {
			return !this.#isDestroyed && this.#runId === runId && (main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.isOpen() ?? false);
		}
		close() {
			main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.close();
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			this.#app?.unmount();
			this.#app = null;
			this.close();
		}
		#createRoot() {
			if (this.#isDestroyed) {
				return main_core.Tag.render`<div data-testid="crm-duplicate-search-result-root"></div>`;
			}
			const root = main_core.Tag.render`<div data-testid="crm-duplicate-search-result-root"></div>`;
			this.#app = getBitrixVue().createApp(ResultList, {
				runId: this.#params.runId,
				entityTypeId: this.#params.entityTypeId,
				gridId: this.#params.gridId,
				onRestartSearch: () => this.#handleRestartSearch(),
				onRestricted: message => this.#params.onRestricted(message)
			});
			this.#app.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#app.mount(root);
			return root;
		}
		#handleRestartSearch() {
			restartSearch({
				closeResult: () => this.close(),
				openRuleEditor: this.#params.openRuleEditor,
				entityIds: this.#restartEntityIds
			});
		}
	}

	const NOTIFICATION_AUTO_HIDE_DELAY = 5000;
	const PANEL_REINITIALIZE_EVENT = 'BX.Crm.EntityList.Panel:onReinitialize';
	const restrictedEntityTypeIds = new Set();
	class DuplicateSearch {
		static #instances = new Map();
		static #pendingPanelRestore = new Map();
		#entityTypeId;
		#gridId;
		#progressContainer;
		#run = new Run();
		#isRestricted = false;
		#restrictionMessage = null;
		#isDestroyed = false;
		#sliderId = null;
		#isRuleEditorOpening = false;
		#ruleEditorGeneration = 0;
		#ruleEditorRoot = null;
		#ruleEditorReady = false;
		#tourRegisteredGeneration = null;
		#ruleEditorApp = null;
		#resultSlider = null;
		#exclusionSlider = null;
		#progressApp = null;
		#progressRunId = null;
		#progressSliderId = null;
		#progressSliderApp = null;
		#progressSliderRunId = null;
		#watcher = null;
		#watcherRunId = null;
		#isListeningForRunFinished = false;
		#isApplyingWatcherSnapshot = false;
		#handleVisibilityChange = () => {
			this.#watcher?.handleVisibilityChange(document.visibilityState === 'hidden');
		};
		#handleRunFinishedEvent = event => {
			void this.#handleRunFinishedPull(event.getData());
		};
		constructor(params) {
			this.#entityTypeId = params.entityTypeId;
			this.#gridId = params.gridId;
			this.#progressContainer = params.progressContainer;
			DuplicateSearch.#instances.set(params.gridId, this);
			main_core_events.EventEmitter.subscribe(EventName.RunFinished, this.#handleRunFinishedEvent);
			this.#isListeningForRunFinished = true;
			main_core.Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);
			this.#run.subscribe(() => {
				if (!this.#isApplyingWatcherSnapshot) {
					this.#watcher?.invalidatePending();
				}
			});
		}
		static getOrCreate(params) {
			return DuplicateSearch.#instances.get(params.gridId) ?? new DuplicateSearch(params);
		}
		static getFor(gridId) {
			return DuplicateSearch.#instances.get(gridId) ?? null;
		}
		static destroyFor(gridId) {
			const tool = DuplicateSearch.#instances.get(gridId);
			if (!tool) {
				return;
			}
			DuplicateSearch.#instances.delete(gridId);
			tool.destroy();
		}
		static handlePanelReinitialize(gridId, progressContainer) {
			if (progressContainer === undefined) {
				const tool = DuplicateSearch.#instances.get(gridId);
				if (tool) {
					DuplicateSearch.#pendingPanelRestore.set(gridId, tool.#entityTypeId);
					DuplicateSearch.destroyFor(gridId);
				}
				return;
			}
			const entityTypeId = DuplicateSearch.#pendingPanelRestore.get(gridId);
			if (entityTypeId === undefined) {
				return;
			}
			DuplicateSearch.#pendingPanelRestore.delete(gridId);
			void DuplicateSearch.getOrCreate({
				entityTypeId,
				gridId,
				progressContainer
			}).restore();
		}
		async restore() {
			if (this.#isDestroyed || restrictedEntityTypeIds.has(this.#entityTypeId)) {
				return;
			}
			const outcome = await fetchRunState(this.#entityTypeId);
			if (this.#isDestroyed) {
				return;
			}
			if (outcome.type === 'restricted') {
				this.#gate(outcome.message, true);
				return;
			}
			if (outcome.type !== 'success') {
				return;
			}
			this.#applySnapshot(outcome.snapshot);
		}
		async openRuleEditor(context) {
			if (this.#isDestroyed) {
				return;
			}
			if (this.#isRestricted) {
				this.#notifyRestriction();
				return;
			}
			const outcome = await fetchRunState(this.#entityTypeId);
			if (this.#isDestroyed || this.#isRestricted) {
				return;
			}
			if (outcome.type === 'restricted') {
				this.#gate(outcome.message);
				return;
			}
			if (outcome.type === 'error') {
				this.#openRuleEditorSlider(context.entityIds);
				return;
			}
			const action = decideOpenToolAction(outcome.snapshot);
			if (action.type === 'openRunProgress') {
				this.#run.update(action.run);
				this.#mountActiveOrFinalRun(action.run);
				return;
			}
			if (action.type === 'openResult') {
				this.#run.update(outcome.snapshot);
				this.openResult(action.runId, context.entityIds);
				return;
			}
			this.#openRuleEditorSlider(context.entityIds);
		}
		openResult(runId, restartEntityIds = null) {
			if (this.#isDestroyed || this.#isRestricted) {
				return;
			}
			if (this.#resultSlider?.isOpenFor(runId)) {
				this.#resultSlider.setRestartEntityIds(restartEntityIds);
				return;
			}
			this.#resultSlider?.destroy();
			this.#resultSlider = new ResultSlider({
				runId,
				entityTypeId: this.#entityTypeId,
				gridId: this.#gridId,
				restartEntityIds,
				openRuleEditor: context => {
					this.#openRuleEditorSlider(context.entityIds);
				},
				onRestricted: message => this.#gate(message)
			});
			this.#resultSlider.open();
		}
		destroy() {
			this.#isDestroyed = true;
			if (DuplicateSearch.#instances.get(this.#gridId) === this) {
				DuplicateSearch.#instances.delete(this.#gridId);
			}
			this.#watcher?.stop();
			this.#watcher = null;
			this.#watcherRunId = null;
			this.#stopListeningForRunFinished();
			main_core.Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);
			this.#unmountProgress();
			this.#destroyRuleEditorApp();
			this.#resultSlider?.destroy();
			this.#resultSlider = null;
			this.#exclusionSlider?.destroy();
			this.#exclusionSlider = null;
		}
		#stopListeningForRunFinished() {
			if (!this.#isListeningForRunFinished) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe(EventName.RunFinished, this.#handleRunFinishedEvent);
			this.#isListeningForRunFinished = false;
		}
		#applySnapshot(snapshot) {
			this.#run.update(snapshot);
			if (snapshot.runId === null || snapshot.state === RunState.Cancelled) {
				return;
			}
			if (FinalRunStates.includes(snapshot.state) && isRunClosed(snapshot.runId)) {
				return;
			}
			this.#mountActiveOrFinalRun(snapshot);
		}
		#mountActiveOrFinalRun(run) {
			if (main_core.Type.isDomNode(this.#progressContainer)) {
				this.#mountProgressRoot(run.runId);
			} else {
				this.#openProgressSlider(run.runId);
			}
			if (ActiveRunStates.includes(run.state)) {
				this.#startWatcher(run.runId);
			}
		}
		#handleRunNotFound() {
			this.#watcher?.stop();
			this.#watcher = null;
			this.#watcherRunId = null;
			this.#run.update({
				runId: null
			});
			this.#unmountProgress();
		}
		#gate(message, isSilent = false) {
			this.#isRestricted = true;
			this.#restrictionMessage = main_core.Type.isStringFilled(message) ? message : this.#restrictionMessage;
			restrictedEntityTypeIds.add(this.#entityTypeId);
			this.#watcher?.stop();
			this.#watcher = null;
			this.#watcherRunId = null;
			this.#stopListeningForRunFinished();
			this.#unmountProgress();
			if (this.#sliderId !== null) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.close();
			}
			this.#resultSlider?.close();
			if (!isSilent) {
				this.#notifyRestriction();
			}
		}
		#notifyRestriction() {
			if (!main_core.Type.isStringFilled(this.#restrictionMessage)) {
				return;
			}
			ui_notification.Center.notify({
				content: main_core.Text.encode(this.#restrictionMessage),
				autoHide: true,
				autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY
			});
		}
		#startWatcher(runId) {
			if (this.#watcher !== null) {
				if (this.#watcherRunId === runId) {
					return;
				}
				this.#watcher.stop();
				this.#watcher = null;
				this.#watcherRunId = null;
			}
			const callbacks = {
				onSnapshot: snapshot => this.#handleWatcherSnapshot(snapshot),
				onRestricted: message => this.#gate(message),
				onAvailabilityChange: isAvailable => this.#run.setStateAvailable(isAvailable)
			};
			this.#watcher = new RunWatcher(runId, callbacks);
			this.#watcherRunId = runId;
			this.#watcher.start();
		}
		#handleWatcherSnapshot(snapshot) {
			this.#isApplyingWatcherSnapshot = true;
			this.#run.update(snapshot);
			this.#isApplyingWatcherSnapshot = false;
			if (snapshot.runId === null || snapshot.state === RunState.Cancelled) {
				this.#watcher = null;
				this.#watcherRunId = null;
				this.#unmountProgress();
				return;
			}
			if (FinalRunStates.includes(snapshot.state)) {
				this.#watcher = null;
				this.#watcherRunId = null;
			}
		}
		async #handleRunFinishedPull(payload) {
			const isTerminal = await applyRunFinished(this.#run, this.#entityTypeId, payload, () => this.openResult(payload.runId));
			if (!isTerminal) {
				return;
			}
			this.#watcher?.stop();
			this.#watcher = null;
			this.#watcherRunId = null;
		}
		#mountProgressRoot(runId) {
			if (!main_core.Type.isDomNode(this.#progressContainer)) {
				return;
			}
			if (this.#progressRunId === runId && this.#progressApp !== null) {
				return;
			}
			this.#unmountProgress();
			this.#progressApp = ui_vue3.createApp(RunProgress, {
				run: ui_vue3.markRaw(this.#run),
				onRetryState: () => this.#watcher?.retry(),
				onOpenResult: () => this.openResult(runId),
				onRestricted: message => this.#gate(message),
				onRunNotFound: () => this.#handleRunNotFound(),
				onClosed: () => this.#unmountProgress()
			});
			this.#progressApp.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#progressApp.mount(this.#progressContainer);
			this.#progressRunId = runId;
		}
		#unmountProgress() {
			this.#progressApp?.unmount();
			this.#progressApp = null;
			this.#progressRunId = null;
			this.#closeProgressSlider();
		}
		#openProgressSlider(runId) {
			if (this.#progressSliderRunId === runId && this.#progressSliderApp !== null) {
				return;
			}
			this.#progressSliderId = `crm-duplicate-search-progress-${this.#gridId}`;
			main_sidepanel.SidePanel.Instance.open(this.#progressSliderId, {
				cacheable: false,
				title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
				contentCallback: () => Promise.resolve(this.#createProgressSliderRoot(runId)),
				events: {
					onCloseComplete: () => this.#destroyProgressSliderApp(),
					onDestroyComplete: () => this.#destroyProgressSliderApp()
				}
			});
		}
		#createProgressSliderRoot(runId) {
			this.#progressSliderApp?.unmount();
			const root = main_core.Tag.render`<div class="crm-duplicate-search-progress-slider" data-testid="crm-duplicate-search-progress-slider-root"></div>`;
			this.#progressSliderApp = ui_vue3.createApp(RunProgress, {
				run: ui_vue3.markRaw(this.#run),
				onRetryState: () => this.#watcher?.retry(),
				onOpenResult: () => this.#handleProgressSliderOpenResult(runId),
				onRestricted: message => this.#gate(message),
				onRunNotFound: () => this.#handleRunNotFound(),
				onClosed: () => this.#closeProgressSlider()
			});
			this.#progressSliderApp.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#progressSliderApp.mount(root);
			this.#progressSliderRunId = runId;
			return root;
		}
		#handleProgressSliderOpenResult(runId) {
			this.#closeProgressSlider();
			this.openResult(runId);
		}
		#closeProgressSlider() {
			if (this.#progressSliderId !== null) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#progressSliderId)?.close();
			}
		}
		#destroyProgressSliderApp() {
			this.#progressSliderApp?.unmount();
			this.#progressSliderApp = null;
			this.#progressSliderRunId = null;
			if (this.#progressSliderId !== null) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#progressSliderId)?.close();
			}
		}
		#openRuleEditorSlider(entityIds) {
			if (this.#isRuleEditorOpening || this.#ruleEditorRoot?.isConnected) {
				return;
			}
			this.#isRuleEditorOpening = true;
			this.#sliderId = `crm-duplicate-search-${this.#gridId}`;
			const generation = ++this.#ruleEditorGeneration;
			this.#ruleEditorRoot = null;
			this.#ruleEditorReady = false;
			this.#tourRegisteredGeneration = null;
			const isOpened = main_sidepanel.SidePanel.Instance.open(this.#sliderId, {
				cacheable: false,
				title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
				contentCallback: () => Promise.resolve(this.#createRuleEditorRoot(entityIds)),
				events: {
					onOpenComplete: () => this.#tryRegisterTour(generation),
					onCloseComplete: () => this.#destroyRuleEditorApp(generation),
					onDestroyComplete: () => this.#destroyRuleEditorApp(generation)
				}
			});
			if (!isOpened) {
				this.#isRuleEditorOpening = false;
				this.#ruleEditorGeneration -= 1;
				this.#sliderId = null;
			}
		}
		openExclusions(onClosed) {
			if (this.#isDestroyed || this.#isRestricted) {
				return;
			}
			if (this.#exclusionSlider?.isOpen()) {
				return;
			}
			this.#exclusionSlider?.destroy();
			this.#exclusionSlider = new ExclusionSlider({
				entityTypeId: this.#entityTypeId,
				onClosed,
				onRestricted: message => this.#gate(message)
			});
			this.#exclusionSlider.open();
		}
		#createRuleEditorRoot(entityIds) {
			this.#destroyRuleEditorApp();
			const root = main_core.Tag.render`<div data-testid="crm-duplicate-search-rule-root"></div>`;
			const generation = this.#ruleEditorGeneration;
			this.#ruleEditorRoot = root;
			this.#ruleEditorApp = ui_vue3.createApp(RuleEditor, {
				entityTypeId: this.#entityTypeId,
				gridId: this.#gridId,
				entityIds,
				onRunStarted: run => this.#handleRuleEditorRunStarted(run),
				onRestricted: message => this.#gate(message),
				onOnboardingReady: () => this.#handleOnboardingReady(root, generation),
				onOpenExclusions: onClosed => this.openExclusions(onClosed)
			});
			this.#ruleEditorApp.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#ruleEditorApp.mount(root);
			return root;
		}
		#handleRuleEditorRunStarted(run) {
			this.#applySnapshot(run);
			if (this.#sliderId !== null) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.close();
			}
		}
		#destroyRuleEditorApp(generation = this.#ruleEditorGeneration) {
			if (generation !== this.#ruleEditorGeneration) {
				return;
			}
			if (this.#ruleEditorRoot) {
				const onboardingClass = main_core.Reflection.getClass('BX.Crm.DuplicateSearchOnboarding');
				onboardingClass?.getInstance().closeTour(this.#gridId, this.#ruleEditorRoot);
			}
			this.#ruleEditorApp?.unmount();
			this.#ruleEditorApp = null;
			this.#ruleEditorRoot = null;
			this.#ruleEditorReady = false;
			this.#isRuleEditorOpening = false;
			if (this.#sliderId !== null) {
				main_sidepanel.SidePanel.Instance.getSlider(this.#sliderId)?.close();
			}
		}
		#handleOnboardingReady(root, generation) {
			if (generation !== this.#ruleEditorGeneration || root !== this.#ruleEditorRoot) {
				return;
			}
			this.#ruleEditorReady = true;
			this.#tryRegisterTour(generation);
		}
		#tryRegisterTour(generation) {
			const root = this.#ruleEditorRoot;
			if (generation !== this.#ruleEditorGeneration || this.#tourRegisteredGeneration === generation || !this.#ruleEditorReady || !root?.isConnected || !this.#isRuleEditorOpen(generation, root)) {
				return;
			}
			this.#tourRegisteredGeneration = generation;
			const onboardingClass = main_core.Reflection.getClass('BX.Crm.DuplicateSearchOnboarding');
			onboardingClass?.getInstance().registerTour({
				gridId: this.#gridId,
				sliderId: this.#sliderId ?? undefined,
				root,
				isOpen: () => this.#isRuleEditorOpen(generation, root)
			});
		}
		#isRuleEditorOpen(generation, root) {
			const sliderId = this.#sliderId;
			return generation === this.#ruleEditorGeneration && root === this.#ruleEditorRoot && root.isConnected && sliderId !== null && main_sidepanel.SidePanel.Instance.getSlider(sliderId)?.isOpen() === true;
		}
	}
	main_core_events.EventEmitter.subscribe(PANEL_REINITIALIZE_EVENT, event => {
		const {
			gridId,
			progressContainer
		} = event.getData();
		DuplicateSearch.handlePanelReinitialize(gridId, progressContainer);
	});

	exports.DuplicateSearch = DuplicateSearch;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Event, BX.Pull, BX, BX.UI.Dialogs, BX.Crm.Autorun, BX.SidePanel, window, window, BX.UI.Notification, BX.Vue3.Mixins, BX.Vue3, BX.UI.System.Alert.Vue, BX.UI.System.Alert, BX.Vue3.Components, BX.UI.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.System.Chip.Vue, BX.UI.Vue3.Components, BX.UI.System.RadioButton.Vue, BX.UI.System.RadioButton, BX.UI.System.Checkbox.Vue, BX.UI.System.Checkbox, BX.UI.System.Input.Vue, BX.UI.System.Skeleton.Vue, BX.UI.System, BX.UI, BX.UI.IconSet, BX.UI, BX.UI.Accessibility, BX.Vue3.Components, BX.Crm);
//# sourceMappingURL=duplicate-search.bundle.js.map
