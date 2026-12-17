/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, ui_designTokens, ui_designTokens_air, ui_iconSet_outline, main_core, ui_vue3, ui_vue3_pinia, ui_a11y, ui_iconSet_api_vue, ui_system_illustration_vue, ui_system_typography_vue, ui_system_menu_vue, ui_vue3_components_button, ui_system_skeleton_vue, ui_iconSet_api_disk, ui_system_input_vue, ui_system_label, ui_system_label_vue, ui_vue3_components_popup, ui_vue3_components_avatar, main_loader, ui_system_alert, ui_system_alert_vue) {
	'use strict';

	const DestinationAction = Object.freeze({
		GetStorages: 'disk.Destination.getStorages',
		ListFolders: 'disk.Destination.listFolders',
		Check: 'disk.Destination.check',
		Apply: 'disk.Destination.apply',
		CreateFolder: 'disk.Destination.createFolder'
	});
	const NameConflictPolicy = Object.freeze({
		Report: 'report',
		KeepBoth: 'keep_both'
	});
	const StorageSection = Object.freeze({
		User: 'user',
		Common: 'common',
		Group: 'group',
		Collab: 'collab'
	});
	const StorageType = Object.freeze({
		User: 'user',
		Common: 'common',
		Group: 'group',
		Project: 'project',
		Collab: 'collab'
	});
	const RestrictionCode = Object.freeze({
		Tariff: 'tariff'
	});
	const VerdictReason = Object.freeze({
		NoRights: 'no_rights',
		StorageRestricted: 'storage_restricted',
		NoSpace: 'no_space',
		FolderGone: 'folder_gone',
		AlreadyHere: 'already_here',
		SourceSubtree: 'source_subtree',
		LinkUnsupported: 'link_unsupported'
	});
	const DestinationErrorCode = Object.freeze({
		Transport: 'transport',
		ContractViolation: 'contract_violation',
		FeatureDisabled: 'feature_disabled',
		AccessDenied: 'access_denied',
		ObjectGone: 'object_gone',
		FolderGone: 'folder_gone',
		StorageGone: 'storage_gone',
		StorageRestricted: 'storage_restricted',
		NameConflict: 'name_conflict',
		OperationFailed: 'operation_failed',
		InvalidSelection: 'invalid_selection',
		NameEmpty: 'name_empty',
		InvalidCharacters: 'invalid_characters',
		NameTaken: 'name_taken'
	});
	const LEVEL_PENDING_DELAY = 250;
	const PREFETCH_INTENT_DELAY = 100;
	const PREFETCH_MAX_IN_FLIGHT = 2;
	const LevelStatus = Object.freeze({
		Idle: 'idle',
		Loading: 'loading',
		Loaded: 'loaded',
		Error: 'error'
	});

	class DestinationContractError extends Error {
		method;
		path;
		code = DestinationErrorCode.ContractViolation;
		constructor(method, path) {
			super(`Destination contract violation at ${method}: ${path}`);
			this.method = method;
			this.path = path;
			this.name = 'DestinationContractError';
		}
	}

	const GROUP_KEYS = Object.freeze(['type', 'title', 'storages']);
	const STORAGE_KEYS = Object.freeze(['id', 'rootFolderId', 'name', 'type', 'avatar', 'restriction']);
	const AVATAR_KEYS = Object.freeze(['type', 'url']);
	const RESTRICTION_KEYS = Object.freeze(['code', 'helperId']);
	const FOLDER_KEYS = Object.freeze(['id', 'name', 'hasSubFolders', 'isLink', 'verdict']);
	const VERDICT_KEYS = Object.freeze(['allowed', 'reason', 'nameConflict']);
	const GROUP_VERDICT_KEYS = Object.freeze([...VERDICT_KEYS, 'blockingObjectId']);
	const APPLY_KEYS = Object.freeze(['object', 'destination', 'skippedFilesCount']);
	const GROUP_APPLY_KEYS = Object.freeze(['objects', 'destination', 'total', 'failures', 'skippedFilesCount']);
	const FAILURE_KEYS = Object.freeze(['objectId', 'name', 'code', 'message']);
	const APPLIED_OBJECT_KEYS = Object.freeze(['id', 'name', 'isFolder']);
	const SOURCE_OBJECT_KEYS = Object.freeze(['isFolder']);
	const APPLIED_DESTINATION_KEYS = Object.freeze(['id', 'name']);
	const SECTIONS = Object.freeze(Object.values(StorageSection));
	const STORAGE_TYPES = Object.freeze(Object.values(StorageType));
	const RESTRICTION_CODES = Object.freeze(Object.values(RestrictionCode));
	const VERDICT_REASONS = Object.freeze(Object.values(VerdictReason));
	class Schema {
		method;
		constructor(method) {
			this.method = method;
		}
		fail(path) {
			throw new DestinationContractError(this.method, path);
		}
		object(value, path, allowedKeys) {
			if (!main_core.Type.isPlainObject(value)) {
				this.fail(path);
			}
			const raw = value;
			Object.keys(raw).forEach(key => {
				if (!allowedKeys.includes(key)) {
					this.fail(`${path}.${key}`);
				}
			});
			allowedKeys.forEach(key => {
				if (!Object.prototype.hasOwnProperty.call(raw, key)) {
					this.fail(`${path}.${key}`);
				}
			});
			return raw;
		}
		array(value, path) {
			if (!main_core.Type.isArray(value)) {
				this.fail(path);
			}
			return value;
		}
		id(value, path) {
			if (!main_core.Type.isNumber(value) || !Number.isInteger(value) || value <= 0) {
				this.fail(path);
			}
			return value;
		}
		name(value, path) {
			if (!main_core.Type.isStringFilled(value) || value.trim() === '') {
				this.fail(path);
			}
			return value;
		}
		bool(value, path) {
			if (!main_core.Type.isBoolean(value)) {
				this.fail(path);
			}
			return value;
		}
		oneOf(value, path, allowed) {
			if (!main_core.Type.isStringFilled(value) || !allowed.includes(value)) {
				this.fail(path);
			}
			return value;
		}
	}
	function mapVerdict(schema, value, path, mode) {
		const raw = schema.object(value, path, mode === 'group' ? GROUP_VERDICT_KEYS : VERDICT_KEYS);
		const allowed = schema.bool(raw.allowed, `${path}.allowed`);
		const reason = raw.reason === null ? null : schema.oneOf(raw.reason, `${path}.reason`, VERDICT_REASONS);
		if (allowed === (reason !== null)) {
			schema.fail(`${path}.reason`);
		}
		const blockingObjectId = mode === 'group' && raw.blockingObjectId !== null ? schema.id(raw.blockingObjectId, `${path}.blockingObjectId`) : null;
		if (allowed && blockingObjectId !== null) {
			schema.fail(`${path}.blockingObjectId`);
		}
		return {
			allowed,
			reason,
			nameConflict: schema.bool(raw.nameConflict, `${path}.nameConflict`),
			blockingObjectId
		};
	}
	function mapFolder(schema, value, path, mode) {
		const raw = schema.object(value, path, FOLDER_KEYS);
		return {
			id: schema.id(raw.id, `${path}.id`),
			name: schema.name(raw.name, `${path}.name`),
			hasSubFolders: schema.bool(raw.hasSubFolders, `${path}.hasSubFolders`),
			isLink: schema.bool(raw.isLink, `${path}.isLink`),
			verdict: mapVerdict(schema, raw.verdict, `${path}.verdict`, mode)
		};
	}
	function mapStorage(schema, value, path) {
		const raw = schema.object(value, path, STORAGE_KEYS);
		const avatar = raw.avatar === null ? null : schema.object(raw.avatar, `${path}.avatar`, AVATAR_KEYS);
		const restriction = raw.restriction === null ? null : schema.object(raw.restriction, `${path}.restriction`, RESTRICTION_KEYS);
		return {
			id: schema.id(raw.id, `${path}.id`),
			rootFolderId: schema.id(raw.rootFolderId, `${path}.rootFolderId`),
			name: schema.name(raw.name, `${path}.name`),
			type: schema.oneOf(raw.type, `${path}.type`, STORAGE_TYPES),
			avatar: avatar === null ? null : {
				type: schema.name(avatar.type, `${path}.avatar.type`),
				url: schema.name(avatar.url, `${path}.avatar.url`)
			},
			restriction: restriction === null ? null : {
				code: schema.oneOf(restriction.code, `${path}.restriction.code`, RESTRICTION_CODES),
				helperId: restriction.helperId === null ? null : schema.name(restriction.helperId, `${path}.restriction.helperId`)
			}
		};
	}
	function mapStorageGroups(schema, value) {
		const seenSections = [];
		const seenStorages = new Set();
		return schema.array(value, 'data.groups').map((groupValue, index) => {
			const path = `data.groups[${index}]`;
			const group = schema.object(groupValue, path, GROUP_KEYS);
			const type = schema.oneOf(group.type, `${path}.type`, SECTIONS);
			if (seenSections.includes(type)) {
				schema.fail(`${path}.type`);
			}
			seenSections.push(type);
			const storages = schema.array(group.storages, `${path}.storages`).map((storageValue, storageIndex) => {
				const storage = mapStorage(schema, storageValue, `${path}.storages[${storageIndex}]`);
				if (seenStorages.has(storage.id)) {
					schema.fail(`${path}.storages[${storageIndex}].id`);
				}
				seenStorages.add(storage.id);
				return storage;
			});
			return {
				type,
				title: schema.name(group.title, `${path}.title`),
				storages
			};
		});
	}
	function mapObjects(schema, value, path) {
		const seen = new Set();
		const objects = schema.array(value, path).map((objectValue, index) => {
			const object = mapObject(schema, objectValue, `${path}[${index}]`);
			if (seen.has(object.id)) {
				schema.fail(`${path}[${index}].id`);
			}
			seen.add(object.id);
			return object;
		});
		if (objects.length === 0) {
			schema.fail(path);
		}
		return objects;
	}
	function mapObject(schema, value, path) {
		const raw = schema.object(value, path, APPLIED_OBJECT_KEYS);
		return {
			id: schema.id(raw.id, `${path}.id`),
			name: schema.name(raw.name, `${path}.name`),
			isFolder: schema.bool(raw.isFolder, `${path}.isFolder`)
		};
	}
	function mapDestination(schema, value, path) {
		const raw = schema.object(value, path, APPLIED_DESTINATION_KEYS);
		return {
			id: schema.id(raw.id, `${path}.id`),
			name: schema.name(raw.name, `${path}.name`)
		};
	}
	function mapStorages(data) {
		const schema = new Schema('getStorages');
		const raw = schema.object(data, 'data', ['groups', 'object']);
		const groups = mapStorageGroups(schema, raw.groups);
		const object = schema.object(raw.object, 'data.object', SOURCE_OBJECT_KEYS);
		return {
			groups,
			object: {
				isFolder: schema.bool(object.isFolder, 'data.object.isFolder')
			}
		};
	}
	function mapGroupStorages(data) {
		const schema = new Schema('getStorages');
		const raw = schema.object(data, 'data', ['groups', 'objects']);
		const groups = mapStorageGroups(schema, raw.groups);
		const objects = mapObjects(schema, raw.objects, 'data.objects');
		return {
			groups,
			objects
		};
	}
	function mapFolderLevel(data, mode = 'single') {
		const schema = new Schema('listFolders');
		const raw = schema.object(data, 'data', ['items']);
		const seen = new Set();
		const items = schema.array(raw.items, 'data.items').map((value, index) => {
			const folder = mapFolder(schema, value, `data.items[${index}]`, mode);
			if (seen.has(folder.id)) {
				schema.fail(`data.items[${index}].id`);
			}
			seen.add(folder.id);
			return folder;
		});
		return {
			items
		};
	}
	function mapCreateFolder(data, mode = 'single') {
		const schema = new Schema('createFolder');
		const raw = schema.object(data, 'data', ['folder']);
		return {
			folder: mapFolder(schema, raw.folder, 'data.folder', mode)
		};
	}
	function mapCheck(data, mode = 'single') {
		const schema = new Schema('check');
		const raw = schema.object(data, 'data', ['verdict']);
		return {
			verdict: mapVerdict(schema, raw.verdict, 'data.verdict', mode)
		};
	}
	function mapApply(data) {
		const schema = new Schema('apply');
		const raw = schema.object(data, 'data', APPLY_KEYS);
		return {
			object: mapObject(schema, raw.object, 'data.object'),
			destination: mapDestination(schema, raw.destination, 'data.destination'),
			skippedFilesCount: mapSkippedFilesCount(schema, raw.skippedFilesCount)
		};
	}
	function mapSkippedFilesCount(schema, value) {
		if (!main_core.Type.isNumber(value)) {
			schema.fail('data.skippedFilesCount');
		}
		return value;
	}
	function mapFailure(schema, value, path) {
		const raw = schema.object(value, path, FAILURE_KEYS);
		if (!main_core.Type.isString(raw.message)) {
			schema.fail(`${path}.message`);
		}
		return {
			objectId: schema.id(raw.objectId, `${path}.objectId`),
			name: schema.name(raw.name, `${path}.name`),
			code: schema.name(raw.code, `${path}.code`),
			message: raw.message
		};
	}
	function mapGroupApply(data) {
		const schema = new Schema('apply');
		const raw = schema.object(data, 'data', GROUP_APPLY_KEYS);
		const objects = mapObjects(schema, raw.objects, 'data.objects');
		const failures = schema.array(raw.failures, 'data.failures').map((value, index) => mapFailure(schema, value, `data.failures[${index}]`));
		if (!main_core.Type.isNumber(raw.total) || raw.total !== objects.length + failures.length) {
			schema.fail('data.total');
		}
		return {
			objects,
			destination: mapDestination(schema, raw.destination, 'data.destination'),
			total: raw.total,
			failures,
			skippedFilesCount: mapSkippedFilesCount(schema, raw.skippedFilesCount)
		};
	}

	class DestinationRequestError extends Error {
		code;
		objectId;
		constructor(code, objectId = null) {
			super(`Destination request failed: ${code}`);
			this.code = code;
			this.objectId = objectId;
			this.name = 'DestinationRequestError';
		}
	}
	function selectionPayload(objectIds) {
		return objectIds.length === 1 ? {
			objectId: objectIds[0]
		} : {
			objectIds: [...objectIds]
		};
	}
	function selectionMode(objectIds) {
		return objectIds.length === 1 ? 'single' : 'group';
	}
	function destinationErrorCode(error) {
		if (error instanceof DestinationRequestError || error instanceof DestinationContractError) {
			return error.code;
		}
		return DestinationErrorCode.Transport;
	}
	function assertEngineSuccess(response) {
		if (!main_core.Type.isPlainObject(response) || response.status !== 'success' || !main_core.Type.isPlainObject(response.data)) {
			throw new DestinationRequestError(DestinationErrorCode.Transport);
		}
		return response.data;
	}
	function isPositiveInteger(value) {
		return main_core.Type.isNumber(value) && Number.isInteger(value) && value > 0;
	}
	function toRequestError(rejection) {
		const errors = main_core.Type.isPlainObject(rejection) ? rejection.errors : null;
		if (main_core.Type.isArrayFilled(errors)) {
			const error = errors[0];
			if (main_core.Type.isStringFilled(error?.code)) {
				const customData = main_core.Type.isPlainObject(error.customData) ? error.customData : {};
				return new DestinationRequestError(error.code, isPositiveInteger(customData.objectId) ? customData.objectId : null);
			}
		}
		return new DestinationRequestError(DestinationErrorCode.Transport);
	}
	async function callAction(action, payload, map) {
		const response = await main_core.ajax.runAction(action, {
			data: payload
		}).catch(rejection => {
			throw toRequestError(rejection);
		});
		const data = assertEngineSuccess(response);
		try {
			return map(data);
		} catch (error) {
			if (error instanceof DestinationContractError) {
				console.error('DestinationPicker: contract violation', {
					method: error.method,
					path: error.path
				});
			}
			throw error;
		}
	}
	function getStorages(request) {
		return callAction(DestinationAction.GetStorages, {
			...selectionPayload(request.objectIds),
			operation: request.operation
		}, mapStorages);
	}
	function getSelectionStorages(request) {
		return callAction(DestinationAction.GetStorages, {
			...selectionPayload(request.objectIds),
			operation: request.operation
		}, mapGroupStorages);
	}
	function listFolders(request) {
		return callAction(DestinationAction.ListFolders, {
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation
		}, data => mapFolderLevel(data, selectionMode(request.objectIds)));
	}
	function checkDestination(request) {
		return callAction(DestinationAction.Check, {
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation
		}, data => mapCheck(data, selectionMode(request.objectIds)));
	}
	function createFolder$1(request) {
		return callAction(DestinationAction.CreateFolder, {
			...selectionPayload(request.objectIds),
			parentFolderId: request.parentFolderId,
			name: request.name,
			operation: request.operation
		}, data => mapCreateFolder(data, selectionMode(request.objectIds)));
	}
	function applyDestination(request) {
		return callAction(DestinationAction.Apply, {
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation,
			conflictPolicy: request.conflictPolicy
		}, mapApply);
	}
	function applySelection(request) {
		return callAction(DestinationAction.Apply, {
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation,
			conflictPolicy: request.conflictPolicy
		}, mapGroupApply);
	}

	const FRESH_DURATION = 600;
	let freshTimeoutId = null;
	const useFolderTreeStore = ui_vue3_pinia.defineStore('diskDestinationFolderTree', {
		state: () => ({
			root: null,
			epoch: 0,
			nodes: {},
			children: {},
			parents: {},
			levels: {},
			levelPending: {},
			errors: {},
			prefetchRefused: {},
			expanded: {},
			draft: null,
			createdFolderId: null
		}),
		getters: {
			rootFolderId() {
				return this.root?.folderId ?? null;
			},
			levelStatus() {
				return folderId => this.levels[folderId] ?? LevelStatus.Idle;
			},
			hasLevel() {
				return folderId => this.levels[folderId] === LevelStatus.Loaded;
			},
			isLevelLoading() {
				return folderId => this.levels[folderId] === LevelStatus.Loading;
			},
			isLevelPending() {
				return folderId => this.levelPending[folderId] === true;
			},
			levelError() {
				return folderId => this.errors[folderId] ?? null;
			},
			isPrefetchRefused() {
				return folderId => this.prefetchRefused[folderId] === true;
			},
			childrenOf() {
				return folderId => (this.children[folderId] ?? []).map(id => this.nodes[id]).filter(folder => folder !== undefined);
			},
			nodeById() {
				return folderId => this.nodes[folderId] ?? null;
			},
			isExpanded() {
				return folderId => this.expanded[folderId] === true;
			},
			draftParentId() {
				return this.draft?.parentId ?? null;
			},
			pathTo() {
				return folderId => {
					const root = this.root;
					if (root === null || folderId === null) {
						return [];
					}
					const trail = [];
					let currentId = folderId;
					while (currentId !== null && currentId !== root.folderId) {
						const node = this.nodes[currentId];
						if (node === undefined) {
							return [];
						}
						trail.unshift({
							id: node.id,
							name: node.name
						});
						currentId = this.parents[currentId] ?? null;
					}
					if (currentId === null) {
						return [];
					}
					trail.unshift({
						id: root.folderId,
						name: root.name
					});
					return trail;
				};
			}
		},
		actions: {
			setRoot(root) {
				const epoch = this.epoch + 1;
				if (freshTimeoutId !== null) {
					clearTimeout(freshTimeoutId);
					freshTimeoutId = null;
				}
				this.$reset();
				this.epoch = epoch;
				this.root = root;
			},
			beginLevelLoad(folderId) {
				const status = this.levels[folderId] ?? LevelStatus.Idle;
				if (status === LevelStatus.Loaded || status === LevelStatus.Loading) {
					return null;
				}
				this.levels[folderId] = LevelStatus.Loading;
				delete this.errors[folderId];
				return this.epoch;
			},
			showLevelPending(folderId) {
				this.levelPending[folderId] = true;
			},
			hideLevelPending(token, folderId) {
				if (token !== this.epoch) {
					return false;
				}
				delete this.levelPending[folderId];
				return true;
			},
			releaseLevel(token, folderId) {
				if (token !== this.epoch) {
					return false;
				}
				delete this.levels[folderId];
				return true;
			},
			rememberPrefetchRefusal(token, folderId) {
				if (token !== this.epoch) {
					return false;
				}
				this.prefetchRefused[folderId] = true;
				return true;
			},
			applyLevel(token, folderId, items) {
				if (token !== this.epoch) {
					return false;
				}
				items.forEach(folder => {
					this.nodes[folder.id] = folder;
					this.parents[folder.id] = folderId;
				});
				this.children[folderId] = items.map(folder => folder.id);
				this.levels[folderId] = LevelStatus.Loaded;
				delete this.errors[folderId];
				delete this.prefetchRefused[folderId];
				return true;
			},
			failLevel(token, folderId, code) {
				if (token !== this.epoch) {
					return false;
				}
				this.levels[folderId] = LevelStatus.Error;
				this.errors[folderId] = code;
				return true;
			},
			appendToLevel(parentId, folder) {
				if (freshTimeoutId !== null) {
					clearTimeout(freshTimeoutId);
				}
				this.createdFolderId = folder.id;
				freshTimeoutId = setTimeout(() => {
					freshTimeoutId = null;
					if (this.createdFolderId === folder.id) {
						this.createdFolderId = null;
					}
				}, FRESH_DURATION);
				this.nodes[folder.id] = folder;
				this.parents[folder.id] = parentId;
				const ids = this.children[parentId] ?? [];
				if (!ids.includes(folder.id)) {
					this.children[parentId] = [...ids, folder.id];
				}
				const parent = this.nodes[parentId];
				if (parent !== undefined && !parent.hasSubFolders) {
					this.nodes[parentId] = {
						...parent,
						hasSubFolders: true
					};
				}
			},
			openDraft(parentId, name) {
				this.draft = {
					parentId,
					name,
					saving: false,
					error: null
				};
			},
			setDraftName(name) {
				if (this.draft === null) {
					return;
				}
				this.draft = {
					...this.draft,
					name,
					error: null
				};
			},
			beginDraftSave() {
				if (this.draft === null || this.draft.saving) {
					return false;
				}
				this.draft = {
					...this.draft,
					saving: true,
					error: null
				};
				return true;
			},
			failDraftSave(code) {
				if (this.draft === null) {
					return;
				}
				this.draft = {
					...this.draft,
					saving: false,
					error: code
				};
			},
			closeDraft() {
				this.draft = null;
			},
			expand(folderId) {
				this.expanded[folderId] = true;
			},
			collapse(folderId) {
				delete this.expanded[folderId];
			},
			reset() {
				this.$reset();
			}
		}
	});

	const useSessionStore = ui_vue3_pinia.defineStore('diskDestinationSession', {
		state: () => ({
			objectIds: [],
			objects: [],
			objectName: '',
			objectIsFolder: null,
			operation: 'move',
			initialized: false,
			callbacks: null,
			targetFolderId: null,
			verdict: null,
			verdictLoading: false,
			verdictError: null,
			verdictEpoch: 0,
			submitting: false,
			operationError: null,
			operationErrorObjectId: null,
			conflictPending: false
		}),
		getters: {
			objectId() {
				return this.objectIds[0] ?? 0;
			},
			isGroup() {
				return this.objectIds.length > 1;
			},
			isStarted() {
				return this.objectIds.length > 0;
			},
			isSourceId() {
				return id => this.objectIds.includes(id);
			},
			blockingObject() {
				const id = this.verdict?.blockingObjectId ?? this.operationErrorObjectId;
				if (id === null) {
					return null;
				}
				return this.objects.find(object => object.id === id) ?? null;
			},
			isVerdictCheckCurrent() {
				return token => token === this.verdictEpoch;
			},
			hasTarget() {
				return this.targetFolderId !== null;
			},
			canConfirm() {
				return this.targetFolderId !== null && this.verdictLoading === false && this.verdict?.allowed === true
				&& useFolderTreeStore().draft?.saving !== true;
			},
			hasNameConflict() {
				return this.verdict?.nameConflict === true;
			},
			targetLocked() {
				return this.submitting || this.conflictPending;
			}
		},
		actions: {
			start(options) {
				this.objectIds = [...options.objectIds];
				this.objectName = options.objectName ?? '';
				this.operation = options.operation;
				this.callbacks = ui_vue3.markRaw(options.callbacks);
			},
			setObjectIsFolder(isFolder) {
				this.objectIsFolder = isFolder;
			},
			setObjects(objects) {
				this.objects = objects.map(object => ({
					...object
				}));
				if (!this.isGroup && objects.length === 1) {
					this.objectIsFolder = objects[0].isFolder;
				}
			},
			clearCallbacks() {
				this.callbacks = null;
			},
			markInitialized() {
				this.initialized = true;
			},
			setTarget(folderId) {
				this.targetFolderId = folderId;
				this.dropVerdict();
				this.clearOperationOutcome();
			},
			clearTarget() {
				this.setTarget(null);
			},
			dropMissingTarget() {
				this.targetFolderId = null;
				this.dropVerdict();
			},
			beginVerdictCheck() {
				this.dropVerdict();
				this.verdictLoading = true;
				return this.verdictEpoch;
			},
			applyVerdict(token, verdict) {
				if (token !== this.verdictEpoch) {
					return false;
				}
				this.verdict = verdict;
				this.verdictError = null;
				this.verdictLoading = false;
				return true;
			},
			failVerdict(token, code) {
				if (token !== this.verdictEpoch) {
					return false;
				}
				this.verdict = null;
				this.verdictError = code;
				this.verdictLoading = false;
				return true;
			},
			dropVerdict() {
				this.verdictEpoch += 1;
				this.verdict = null;
				this.verdictError = null;
				this.verdictLoading = false;
			},
			beginOperation() {
				this.submitting = true;
				this.clearOperationOutcome();
			},
			finishOperation() {
				this.submitting = false;
			},
			failOperation(code, details) {
				this.submitting = false;
				this.operationError = code;
				this.operationErrorObjectId = details?.objectId ?? null;
			},
			raiseNameConflict() {
				this.submitting = false;
				this.conflictPending = true;
			},
			dismissNameConflict() {
				this.conflictPending = false;
			},
			clearOperationOutcome() {
				this.operationError = null;
				this.operationErrorObjectId = null;
				this.conflictPending = false;
			},
			reset() {
				this.$reset();
			}
		}
	});

	const pendingTimers = new Map();
	function stopLevelPendingTimer(tree, folderId) {
		const pending = pendingTimers.get(folderId);
		if (pending === undefined || pending.tree !== tree) {
			return;
		}
		clearTimeout(pending.timer);
		pendingTimers.delete(folderId);
	}
	function startLevelPending(tree, folderId) {
		stopLevelPendingTimer(tree, folderId);
		const timer = setTimeout(() => {
			pendingTimers.delete(folderId);
			if (tree.isLevelLoading(folderId)) {
				tree.showLevelPending(folderId);
			}
		}, LEVEL_PENDING_DELAY);
		pendingTimers.set(folderId, {
			tree,
			timer
		});
	}
	function stopLevelPending(tree, token, folderId) {
		if (!tree.hideLevelPending(token, folderId)) {
			return;
		}
		stopLevelPendingTimer(tree, folderId);
	}
	function resetLevelPendingTimers() {
		pendingTimers.forEach(pending => clearTimeout(pending.timer));
		pendingTimers.clear();
	}
	async function expandFolder(folderId) {
		const tree = useFolderTreeStore();
		const session = useSessionStore();
		tree.expand(folderId);
		const token = tree.beginLevelLoad(folderId);
		if (token === null) {
			if (tree.isLevelLoading(folderId)) {
				startLevelPending(tree, folderId);
			}
			return;
		}
		startLevelPending(tree, folderId);
		try {
			const {
				items
			} = await listFolders({
				objectIds: session.objectIds,
				folderId,
				operation: session.operation
			});
			tree.applyLevel(token, folderId, items);
		} catch (error) {
			tree.failLevel(token, folderId, destinationErrorCode(error));
		} finally {
			stopLevelPending(tree, token, folderId);
		}
	}

	const timers = new Map();
	let inFlight = 0;
	let generation = 0;
	function isWorthFetching(tree, folderId) {
		const folder = tree.nodeById(folderId);
		if (folder === null || !folder.hasSubFolders || tree.isPrefetchRefused(folderId)) {
			return false;
		}
		return tree.levelStatus(folderId) === LevelStatus.Idle;
	}
	function onIntent(folderId) {
		const tree = useFolderTreeStore();
		if (!isWorthFetching(tree, folderId)) {
			return;
		}
		onIntentCancelled(folderId);
		const intent = {
			folderId,
			epoch: tree.epoch,
			tree,
			session: useSessionStore()
		};
		timers.set(folderId, setTimeout(() => {
			timers.delete(folderId);
			void startPrefetch(intent);
		}, PREFETCH_INTENT_DELAY));
	}
	function onIntentCancelled(folderId) {
		const timer = timers.get(folderId);
		if (timer !== undefined) {
			clearTimeout(timer);
			timers.delete(folderId);
		}
	}
	function resetPrefetchState() {
		timers.forEach(timer => clearTimeout(timer));
		timers.clear();
		inFlight = 0;
		generation += 1;
	}
	async function startPrefetch(intent) {
		const {
			folderId,
			epoch,
			tree,
			session
		} = intent;
		if (tree.epoch !== epoch || !isWorthFetching(tree, folderId)) {
			return;
		}
		if (inFlight >= PREFETCH_MAX_IN_FLIGHT) {
			return;
		}
		const token = tree.beginLevelLoad(folderId);
		if (token === null) {
			return;
		}
		const sentIn = generation;
		inFlight += 1;
		try {
			const {
				items
			} = await listFolders({
				objectIds: session.objectIds,
				folderId,
				operation: session.operation
			});
			tree.applyLevel(token, folderId, items);
		} catch (error) {
			if (tree.isExpanded(folderId)) {
				tree.failLevel(token, folderId, destinationErrorCode(error));
			} else {
				tree.releaseLevel(token, folderId);
				tree.rememberPrefetchRefusal(token, folderId);
			}
		} finally {
			if (sentIn === generation) {
				inFlight -= 1;
				stopLevelPending(tree, token, folderId);
			}
		}
	}

	function isTargetableFolder(folderId) {
		if (useSessionStore().isSourceId(folderId)) {
			return false;
		}
		const node = useFolderTreeStore().nodeById(folderId);
		return node === null || node.verdict.reason !== VerdictReason.SourceSubtree;
	}
	async function selectFolder(folderId, options = {}) {
		if (!isTargetableFolder(folderId)) {
			return;
		}
		const session = useSessionStore();
		const tree = useFolderTreeStore();
		if (tree.draft !== null && !tree.draft.saving) {
			tree.closeDraft();
		}
		session.setTarget(folderId);
		const token = session.beginVerdictCheck();
		if (options.after) {
			await options.after.catch(() => {});
			if (!session.isVerdictCheckCurrent(token) || session.callbacks === null) {
				return;
			}
		}
		try {
			const {
				verdict
			} = await checkDestination({
				objectIds: session.objectIds,
				folderId,
				operation: session.operation
			});
			session.applyVerdict(token, verdict);
		} catch (error) {
			session.failVerdict(token, destinationErrorCode(error));
		}
	}

	const CHEVRON_SIZE$1 = 24;
	const MENU_REOPEN_GUARD = 150;
	const MORE_SIZE = 24;
	const MAX_PLAIN_LENGTH = 3;
	const Breadcrumbs = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerBreadcrumbs',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		setup() {
			return {
				chevronIcon: ui_iconSet_api_vue.Outline.CHEVRON_RIGHT_S,
				moreIcon: ui_iconSet_api_vue.Outline.MORE_S,
				CHEVRON_SIZE: CHEVRON_SIZE$1,
				MORE_SIZE
			};
		},
		data() {
			return {
				menuTrigger: null,
				closedAt: 0
			};
		},
		computed: {
			rows() {
				const tree = useFolderTreeStore();
				const session = useSessionStore();
				const targetFolderId = session.targetFolderId;
				const path = targetFolderId === null ? this.rootCrumbs() : tree.pathTo(targetFolderId);
				return path.map((crumb, index) => ({
					index,
					crumb,
					current: crumb.id === targetFolderId,
					selectable: !session.targetLocked && crumb.id !== targetFolderId && isTargetableFolder(crumb.id)
				}));
			},
			visibleRows() {
				const rows = this.rows;
				return rows.length > MAX_PLAIN_LENGTH ? [rows[0], rows[rows.length - 1]] : rows;
			},
			collapsedRows() {
				const rows = this.rows;
				return rows.length > MAX_PLAIN_LENGTH ? rows.slice(1, -1) : [];
			},
			currentTypography() {
				return this.rows.length > 1 ? 'TextXs' : 'HeadlineSm';
			},
			solo() {
				return this.rows.length === 1;
			},
			collapsed() {
				return this.collapsedRows.length > 0;
			},
			menuOptions() {
				return {
					bindElement: this.menuTrigger,
					items: this.collapsedRows.map(row => ({
						id: `disk-move-copy-breadcrumb-menu-item-${row.index}`,
						title: row.crumb.name,
						disabled: !row.selectable,
						onClick: () => {
							this.menuTrigger = null;
							this.handleSelect(row);
						}
					}))
				};
			}
		},
		watch: {
			collapsed(value) {
				if (!value) {
					this.menuTrigger = null;
				}
			}
		},
		methods: {
			collapseTrigger() {
				const trigger = this.$refs.collapseButton;
				return (Array.isArray(trigger) ? trigger[0] : trigger) ?? null;
			},
			handleMenuClose() {
				const trigger = this.menuTrigger;
				this.menuTrigger = null;
				this.closedAt = Date.now();
				trigger?.focus();
			},
			handleCollapseClick() {
				if (Date.now() - this.closedAt < MENU_REOPEN_GUARD) {
					return;
				}
				this.menuTrigger = this.menuTrigger === null ? this.collapseTrigger() : null;
			},
			rootCrumbs() {
				const root = useFolderTreeStore().root;
				return root === null ? [] : [{
					id: root.folderId,
					name: root.name
				}];
			},
			selectLabel(crumb) {
				return main_core.Loc.getMessage('DISK_DESTINATION_PICKER_BREADCRUMB_SELECT', {
					'#NAME#': crumb.name
				}) ?? '';
			},
			handleSelect(row) {
				if (!row.selectable) {
					return;
				}
				void selectFolder(row.crumb.id);
			}
		},
		template: `
		<nav
			class="disk-destination-picker-breadcrumbs"
			data-testid="disk-move-copy-breadcrumbs"
			:aria-label="loc('DISK_DESTINATION_PICKER_BREADCRUMBS')"
		>
			<template v-for="(row, position) in visibleRows" :key="row.crumb.id">
				<BIcon
					v-if="position > 0"
					class="disk-destination-picker-breadcrumbs__separator"
					:data-testid="'disk-move-copy-picker-header-target-chevron-' + (row.index - 1)"
					:name="chevronIcon"
					:size="CHEVRON_SIZE"
					color="var(--ui-color-base-3)"
					aria-hidden="true"
				/>
				<template v-if="position > 0 && collapsed">
					<button
						ref="collapseButton"
						type="button"
						class="disk-destination-picker-breadcrumbs__collapse"
						data-testid="disk-move-copy-picker-header-target-collapse"
						:aria-label="loc('DISK_DESTINATION_PICKER_BREADCRUMB_COLLAPSED')"
						aria-haspopup="menu"
						:aria-expanded="menuTrigger === null ? 'false' : 'true'"
						@click="handleCollapseClick"
					>
						<BIcon
							:name="moreIcon"
							:size="MORE_SIZE"
							color="var(--ui-color-base-2)"
							aria-hidden="true"
						/>
					</button>
					<BIcon
						class="disk-destination-picker-breadcrumbs__separator"
						:name="chevronIcon"
						:size="CHEVRON_SIZE"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
				</template>
				<button
					v-if="row.selectable"
					type="button"
					class="disk-destination-picker-breadcrumbs__segment --link"
					:class="{ '--solo': solo }"
					:data-folder-id="row.crumb.id"
					:data-testid="'disk-move-copy-picker-header-target-segment-' + row.index"
					:title="row.crumb.name"
					:aria-label="selectLabel(row.crumb)"
					@click="handleSelect(row)"
				>
					<component :is="currentTypography" wrap="truncate">{{ row.crumb.name }}</component>
				</button>
				<component
					v-else
					:is="currentTypography"
					class="disk-destination-picker-breadcrumbs__segment"
					:class="{ '--current': row.current, '--solo': solo }"
					wrap="truncate"
					:title="row.crumb.name"
					:data-folder-id="row.crumb.id"
					:data-testid="'disk-move-copy-picker-header-target-segment-' + row.index"
					:aria-current="row.current ? 'true' : null"
				>{{ row.crumb.name }}</component>
			</template>
			<BMenu
				v-if="menuTrigger"
				:options="menuOptions"
				@close="handleMenuClose"
			/>
		</nav>
	`
	});

	const CREATE_FOLDER_DATASET = Object.freeze({
		testid: 'disk-move-copy-create-folder-btn'
	});
	const CreateFolderButton = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerCreateFolderButton',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['createFolder'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline,
				CREATE_FOLDER_DATASET
			};
		},
		computed: {
			disabled() {
				const session = useSessionStore();
				const tree = useFolderTreeStore();
				if (session.submitting || tree.draft !== null) {
					return true;
				}
				const parentId = session.targetFolderId ?? tree.rootFolderId;
				return parentId !== null && tree.levelError(parentId) !== null;
			}
		},
		template: `
		<span class="disk-destination-picker-create-folder">
			<UiButton
				:dataset="CREATE_FOLDER_DATASET"
				:text="loc('DISK_DESTINATION_PICKER_CREATE_FOLDER')"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.MEDIUM"
				:left-icon="Outline.FOLDER_PLUS"
				:disabled="disabled"
				@click="$emit('createFolder')"
			/>
		</span>
	`
	});

	function toSearchable(group) {
		return {
			...group,
			storages: group.storages.map(storage => ({
				...storage,
				searchName: storage.name.toLowerCase()
			}))
		};
	}
	const useStorageStore = ui_vue3_pinia.defineStore('diskDestinationStorage', {
		state: () => ({
			groups: [],
			loading: false,
			answered: false,
			error: null,
			selectedStorageId: null,
			searchQuery: ''
		}),
		getters: {
			storages() {
				return this.groups.flatMap(group => group.storages);
			},
			selectedStorage() {
				const selectedId = this.selectedStorageId;
				return this.storages.find(storage => storage.id === selectedId) ?? null;
			},
			visibleGroups() {
				const query = this.searchQuery.trim().toLowerCase();
				if (query === '') {
					return this.groups;
				}
				return this.groups.map(group => ({
					...group,
					storages: group.storages.filter(storage => storage.searchName.includes(query))
				})).filter(group => group.storages.length > 0);
			},
			isEmpty() {
				return this.storages.length === 0;
			}
		},
		actions: {
			setGroups(groups) {
				this.answered = true;
				this.groups = groups.map(group => toSearchable(group));
			},
			setLoading(loading) {
				this.loading = loading;
			},
			setError(code) {
				this.error = code;
			},
			selectStorage(storageId) {
				this.selectedStorageId = storageId;
			},
			setSearchQuery(query) {
				this.searchQuery = query;
			},
			reset() {
				this.$reset();
			}
		}
	});

	function switchStorage(target) {
		const storage = useStorageStore();
		if (storage.selectedStorageId !== target.id) {
			storage.selectStorage(target.id);
			useFolderTreeStore().setRoot({
				folderId: target.rootFolderId,
				name: target.name
			});
			useSessionStore().clearTarget();
			const level = expandFolder(target.rootFolderId);
			void selectFolder(target.rootFolderId, {
				after: level
			});
			return;
		}
		void selectFolder(target.rootFolderId);
	}

	function firstAvailable(storages) {
		return storages.find(storage => storage.restriction === null) ?? null;
	}
	function pickInitialStorage(groups) {
		const personal = groups.find(group => group.type === StorageSection.User);
		return firstAvailable(personal?.storages ?? []) ?? firstAvailable(groups.flatMap(group => group.storages));
	}
	async function loadStorages() {
		const session = useSessionStore();
		const storage = useStorageStore();
		if (!session.isStarted || storage.loading) {
			return;
		}
		storage.setLoading(true);
		storage.setError(null);
		let groups = [];
		let sourceIsFolder = null;
		let objects = null;
		let failure = null;
		const request = {
			objectIds: session.objectIds,
			operation: session.operation
		};
		try {
			if (session.isGroup) {
				const answer = await getSelectionStorages(request);
				groups = answer.groups;
				objects = answer.objects;
			} else {
				const answer = await getStorages(request);
				groups = answer.groups;
				sourceIsFolder = answer.object.isFolder;
			}
		} catch (error) {
			failure = destinationErrorCode(error);
		}
		storage.setLoading(false);
		if (session.callbacks === null) {
			return;
		}
		storage.setGroups(groups);
		storage.setError(failure);
		if (sourceIsFolder !== null) {
			session.setObjectIsFolder(sourceIsFolder);
		}
		if (objects !== null) {
			session.setObjects(objects);
		}
		if (storage.selectedStorageId === null) {
			const initial = pickInitialStorage(groups);
			if (initial !== null) {
				switchStorage(initial);
			}
		}
		session.markInitialized();
	}

	const IMAGE_SIZE$1 = 84;
	const EmptyState = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerEmptyState',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			image: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			},
			actionLabel: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				required: true
			},
			actionTestId: {
				type: String,
				default: ''
			}
		},
		emits: ['action'],
		setup() {
			return {
				IMAGE_SIZE: IMAGE_SIZE$1,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		template: `
		<div class="disk-destination-picker-empty-state" :data-testid="testId">
			<UiIllustration
				class="disk-destination-picker-empty-state__image"
				:name="image"
				:size="IMAGE_SIZE"
			/>
			<TextMd
				class="disk-destination-picker-empty-state__title"
				:data-testid="testId + '-title'"
			>{{ title }}</TextMd>
			<TextXs
				v-if="description"
				class="disk-destination-picker-empty-state__description"
				:data-testid="testId + '-description'"
			>{{ description }}</TextXs>
			<UiButton
				v-if="actionLabel"
				class="disk-destination-picker-empty-state__action"
				:dataset="{ testid: actionTestId }"
				:text="actionLabel"
				:style="AirButtonStyle.FILLED"
				:size="ButtonSize.SMALL"
				@click="$emit('action')"
			/>
		</div>
	`
	});

	function toLoweredSet(taken) {
		return new Set(taken.map(value => value.toLowerCase()));
	}
	function suggestFolderName(base, taken) {
		const lowered = toLoweredSet(taken);
		if (!lowered.has(base.toLowerCase())) {
			return base;
		}
		let index = 1;
		while (lowered.has(`${base} (${index})`.toLowerCase())) {
			index += 1;
		}
		return `${base} (${index})`;
	}

	const DEFAULT_NAME_MESSAGE = 'DISK_DESTINATION_PICKER_NEW_FOLDER';
	const CREATED_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATED';
	const CREATED_IN_STORAGE_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATED_IN_STORAGE';
	function announceCreatedOutOfSight(name, storageName) {
		const phrase = storageName === '' ? main_core.Loc.getMessage(CREATED_MESSAGE, {
			'#NAME#': name
		}) : main_core.Loc.getMessage(CREATED_IN_STORAGE_MESSAGE, {
			'#NAME#': name,
			'#STORAGE#': storageName
		});
		ui_a11y.LiveAnnouncer.announce(phrase ?? '');
	}
	async function startFolderCreation() {
		const tree = useFolderTreeStore();
		const parentId = useSessionStore().targetFolderId ?? tree.rootFolderId;
		if (parentId === null || tree.draft !== null) {
			return;
		}
		tree.pathTo(parentId).forEach(crumb => tree.expand(crumb.id));
		const epoch = tree.epoch;
		await expandFolder(parentId);
		if (tree.epoch !== epoch) {
			return;
		}
		if ((useSessionStore().targetFolderId ?? tree.rootFolderId) !== parentId) {
			return;
		}
		if (tree.levelError(parentId) !== null) {
			return;
		}
		const taken = tree.childrenOf(parentId).map(folder => folder.name);
		const base = main_core.Loc.getMessage(DEFAULT_NAME_MESSAGE) ?? '';
		tree.openDraft(parentId, suggestFolderName(base, taken));
	}
	async function createFolder() {
		const tree = useFolderTreeStore();
		const session = useSessionStore();
		const draft = tree.draft;
		if (draft === null || !tree.beginDraftSave()) {
			return;
		}
		const epoch = tree.epoch;
		const storageName = tree.root?.name ?? '';
		const targetOnSend = session.targetFolderId;
		try {
			const {
				folder
			} = await createFolder$1({
				objectIds: session.objectIds,
				parentFolderId: draft.parentId,
				name: draft.name,
				operation: session.operation
			});
			session.callbacks?.emitFolderCreated?.({
				folderId: folder.id,
				parentFolderId: draft.parentId
			});
			if (tree.epoch !== epoch) {
				announceCreatedOutOfSight(folder.name, storageName);
				return;
			}
			tree.appendToLevel(draft.parentId, folder);
			tree.closeDraft();
			if (session.targetFolderId !== targetOnSend) {
				return;
			}
			await selectFolder(folder.id);
		} catch (error) {
			tree.failDraftSave(destinationErrorCode(error));
		}
	}
	function cancelFolderCreation() {
		useFolderTreeStore().closeDraft();
	}

	const ESCAPE_KEY = 'Escape';
	function swallowNextEscapeKeyUp() {
		const handler = event => {
			main_core.Event.unbind(window, 'keyup', handler, true);
			main_core.Event.unbind(window, 'blur', handler);
			if ('key' in event && event.key === ESCAPE_KEY) {
				event.stopPropagation();
			}
		};
		main_core.Event.bind(window, 'keyup', handler, true);
		main_core.Event.bind(window, 'blur', handler);
	}

	const GLYPH_SIZE$2 = 24;
	const GLYPH_ICONS = Object.freeze({
		[ui_iconSet_api_disk.DiskIconType.folder]: ui_iconSet_api_vue.DiskCompact.FOLDER,
		[ui_iconSet_api_disk.DiskIconType.folderGroup]: ui_iconSet_api_vue.DiskCompact.FOLDER_GROUP,
		[ui_iconSet_api_disk.DiskIconType.folderShared]: ui_iconSet_api_vue.DiskCompact.FOLDER_SHARED,
		[ui_iconSet_api_disk.DiskIconType.folderCollab]: ui_iconSet_api_vue.DiskCompact.FOLDER_COLLAB,
		[ui_iconSet_api_disk.DiskIconType.folder24]: ui_iconSet_api_vue.DiskCompact.FOLDER_24,
		[ui_iconSet_api_disk.DiskIconType.folderPerson]: ui_iconSet_api_vue.DiskCompact.FOLDER_PERSON
	});
	const FolderGlyph = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerFolderGlyph',
		props: {
			type: {
				type: String,
				required: true
			}
		},
		computed: {
			iconClass() {
				return ['ui-icon-set', `--${GLYPH_ICONS[this.type] ?? ui_iconSet_api_vue.DiskCompact.FOLDER}`, '--fixed-color'];
			},
			glyphStyle() {
				return {
					width: `${GLYPH_SIZE$2}px`,
					height: `${GLYPH_SIZE$2}px`
				};
			},
			iconStyle() {
				return {
					'--ui-icon-set__icon-size': `${GLYPH_SIZE$2}px`
				};
			}
		},
		template: `
		<span title="" class="ui-icon-set_disk-icon" :style="glyphStyle">
			<div :class="iconClass" :style="iconStyle"></div>
		</span>
	`
	});

	const ERROR_MESSAGES = Object.freeze({
		[DestinationErrorCode.NameEmpty]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_EMPTY',
		[DestinationErrorCode.InvalidCharacters]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_INVALID',
		[DestinationErrorCode.NameTaken]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_TAKEN'
	});
	const FALLBACK_ERROR_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATE_FAILED';
	const FolderCreateRow = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerFolderCreateRow',
		components: {
			BInput: ui_system_input_vue.BInput,
			FolderGlyph
		},
		props: {
			depth: {
				type: Number,
				default: 0
			}
		},
		setup() {
			return {
				DiskIconType: ui_iconSet_api_disk.DiskIconType,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			name: {
				get() {
					return useFolderTreeStore().draft?.name ?? '';
				},
				set(value) {
					useFolderTreeStore().setDraftName(value);
				}
			},
			saving() {
				return useFolderTreeStore().draft?.saving === true;
			},
			errorText() {
				const code = useFolderTreeStore().draft?.error ?? null;
				if (code === null) {
					return '';
				}
				return main_core.Loc.getMessage(ERROR_MESSAGES[code] ?? FALLBACK_ERROR_MESSAGE) ?? '';
			},
			rowStyle() {
				return {
					'--disk-destination-picker-folder-depth': String(this.depth)
				};
			}
		},
		watch: {
			errorText(value) {
				if (value !== '') {
					ui_a11y.LiveAnnouncer.announce(value);
				}
			}
		},
		async mounted() {
			this.$el.scrollIntoView({
				block: 'nearest'
			});
			await this.$nextTick();
			const field = this.$refs.field;
			if (!field) {
				return;
			}
			field.focus?.();
			field.$el?.querySelector('input')?.select();
		},
		methods: {
			handleSubmit() {
				void createFolder();
			},
			handleCancel() {
				swallowNextEscapeKeyUp();
				cancelFolderCreation();
			}
		},
		template: `
		<div
			class="disk-destination-picker-folder-create-row"
			:class="{ '--errored': errorText !== '' }"
			:style="rowStyle"
			data-testid="disk-move-copy-folder-name-form"
		>
			<div class="disk-destination-picker-folder-create-row__line" data-testid="disk-move-copy-folder-name-row">
				<span
					class="disk-destination-picker-folder-create-row__icon"
					data-testid="disk-move-copy-folder-name-icon"
					aria-hidden="true"
				><FolderGlyph :type="DiskIconType.folder"/></span>
				<BInput
					ref="field"
					v-model="name"
					class="disk-destination-picker-folder-create-row__field"
					data-testid="disk-move-copy-folder-name-field"
					:size="InputSize.Md"
					:design="InputDesign.Primary"
					:error="errorText"
					:readonly="saving"
					:aria-label="loc('DISK_DESTINATION_PICKER_FOLDER_NAME')"
					stretched
					@keydown.enter.prevent="handleSubmit"
					@keydown.esc.stop.prevent="handleCancel"
				/>
			</div>
		</div>
	`
	});

	async function rereadLevelOf(folderId) {
		const tree = useFolderTreeStore();
		const parentId = tree.parents[folderId] ?? tree.rootFolderId;
		if (parentId === null) {
			return;
		}
		tree.releaseLevel(tree.epoch, parentId);
		await expandFolder(parentId);
	}
	async function submitOperation(policy = NameConflictPolicy.Report) {
		const session = useSessionStore();
		const folderId = session.targetFolderId;
		if (!session.canConfirm || session.submitting || folderId === null) {
			return;
		}
		session.beginOperation();
		try {
			const request = {
				objectIds: session.objectIds,
				folderId,
				operation: session.operation,
				conflictPolicy: policy
			};
			const result = session.isGroup ? await applySelection(request) : await applyDestination(request);
			if (session.callbacks === null) {
				return;
			}
			session.finishOperation();
			session.callbacks.emitApply(result);
		} catch (error) {
			if (session.callbacks === null) {
				return;
			}
			const code = destinationErrorCode(error);
			if (code === DestinationErrorCode.NameConflict) {
				session.raiseNameConflict();
				return;
			}
			const details = error instanceof DestinationRequestError ? {
				objectId: error.objectId
			} : undefined;
			session.failOperation(code, details);
			if (code === DestinationErrorCode.FolderGone) {
				session.dropMissingTarget();
				session.callbacks.emitTargetGone?.({
					objectId: session.objectId,
					folderId
				});
				await rereadLevelOf(folderId);
			}
		}
	}

	const CHEVRON_SIZE = 20;
	const STAGGER_ROWS = 6;
	const ENTER_DURATION = 240;
	const ENTER_STAGGER_STEP = 25;
	const NOTE_MESSAGES = Object.freeze({
		[VerdictReason.NoRights]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_READ_ONLY',
		[VerdictReason.FolderGone]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_UNAVAILABLE',
		[VerdictReason.AlreadyHere]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_ALREADY_HERE'
	});
	const SOURCE_NOTE_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_NOTE_SOURCE';
	const FolderNode = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerFolderNode',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			FolderGlyph,
			TextMd: ui_system_typography_vue.TextMd,
			UiLabel: ui_system_label_vue.Label
		},
		props: {
			folder: {
				type: Object,
				required: true
			},
			depth: {
				type: Number,
				default: 0
			},
			index: {
				type: Number,
				required: true
			},
			position: {
				type: Number,
				required: true
			},
			levelSize: {
				type: Number,
				required: true
			},
			active: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				CHEVRON_SIZE
			};
		},
		data() {
			return {
				toggling: false,
				enterTimeoutId: null,
				entering: true
			};
		},
		computed: {
			expandable() {
				return this.folder.hasSubFolders;
			},
			expanded() {
				return useFolderTreeStore().isExpanded(this.folder.id);
			},
			levelLoading() {
				const tree = useFolderTreeStore();
				return tree.isExpanded(this.folder.id) && tree.isLevelLoading(this.folder.id);
			},
			selected() {
				return useSessionStore().targetFolderId === this.folder.id;
			},
			draftParent() {
				return useFolderTreeStore().draftParentId === this.folder.id;
			},
			isSource() {
				return useSessionStore().isSourceId(this.folder.id);
			},
			selectable() {
				return isTargetableFolder(this.folder.id);
			},
			unavailable() {
				return this.folder.verdict.reason === VerdictReason.FolderGone;
			},
			noteCode() {
				const reason = this.folder.verdict.reason;
				if (reason === VerdictReason.SourceSubtree) {
					return this.isSource ? SOURCE_NOTE_MESSAGE : null;
				}
				return reason === null ? null : NOTE_MESSAGES[reason] ?? null;
			},
			noteStyle() {
				if (this.unavailable) {
					return ui_system_label.LabelStyle.TINTED_ALERT;
				}
				return this.noteCode === SOURCE_NOTE_MESSAGE ? ui_system_label.LabelStyle.TINTED : ui_system_label.LabelStyle.TINTED_NO_ACCENT;
			},
			chevronColor() {
				return this.selected ? 'color-mix(in srgb, var(--ui-color-base-white-fixed) 70%, transparent)' : 'var(--ui-color-base-4)';
			},
			chevronIcon() {
				return ui_iconSet_api_vue.Outline.CHEVRON_RIGHT_M;
			},
			iconType() {
				return this.folder.isLink ? ui_iconSet_api_disk.DiskIconType.folderShared : ui_iconSet_api_disk.DiskIconType.folder;
			},
			rowClass() {
				return {
					'--selected': this.selected,
					'--locked': !this.selectable,
					'--unavailable': this.unavailable,
					'--toggling': this.toggling,
					'--fresh': this.fresh,
					'--entering': this.entering,
					'--draft-parent': this.draftParent
				};
			},
			rowStyle() {
				return {
					'--disk-destination-picker-folder-depth': String(this.depth),
					'--disk-destination-picker-row-index': String(Math.min(this.position - 1, STAGGER_ROWS))
				};
			},
			fresh() {
				return useFolderTreeStore().createdFolderId === this.folder.id;
			}
		},
		mounted() {
			const delay = Math.min(this.position - 1, STAGGER_ROWS) * ENTER_STAGGER_STEP;
			this.enterTimeoutId = setTimeout(() => {
				this.enterTimeoutId = null;
				this.entering = false;
			}, ENTER_DURATION + delay);
		},
		beforeUnmount() {
			if (this.enterTimeoutId !== null) {
				clearTimeout(this.enterTimeoutId);
				this.enterTimeoutId = null;
			}
			onIntentCancelled(this.folder.id);
		},
		methods: {
			handleSelect() {
				if (!this.selectable) {
					return;
				}
				void selectFolder(this.folder.id);
			},
			handleEnter(event) {
				if (!this.selected || !useSessionStore().canConfirm) {
					return;
				}
				event.preventDefault();
				void submitOperation(NameConflictPolicy.Report);
			},
			handleTogglePress() {
				this.toggling = true;
			},
			handleToggleRelease() {
				this.toggling = false;
			},
			handleToggle() {
				const tree = useFolderTreeStore();
				if (this.expanded) {
					tree.collapse(this.folder.id);
					return;
				}
				void expandFolder(this.folder.id);
			},
			handleIntent() {
				onIntent(this.folder.id);
			},
			handleIntentCancelled() {
				onIntentCancelled(this.folder.id);
			}
		},
		template: `
		<button
			type="button"
			role="treeitem"
			class="disk-destination-picker-folder-node"
			:class="rowClass"
			:style="rowStyle"
			:tabindex="active ? 0 : -1"
			:data-folder-id="folder.id"
			:data-testid="'disk-move-copy-folder-row-' + index"
			:aria-level="depth + 1"
			:aria-posinset="position"
			:aria-setsize="levelSize"
			:aria-expanded="expandable ? expanded : null"
			:aria-busy="levelLoading ? 'true' : null"
			:aria-selected="selected"
			:aria-disabled="selectable ? null : 'true'"
			@click="handleSelect"
			@keydown.enter="handleEnter"
			@mouseenter="handleIntent"
			@mouseleave="handleIntentCancelled"
		>
			<span
				class="disk-destination-picker-folder-node__icon"
				:data-testid="'disk-move-copy-folder-icon-' + index"
				aria-hidden="true"
			><FolderGlyph :type="iconType"/></span>
			<TextMd
				class="disk-destination-picker-folder-node__name"
				wrap="truncate"
				:title="folder.name"
				:data-testid="'disk-move-copy-folder-name-' + index"
			>{{ folder.name }}</TextMd>
			<span
				v-if="noteCode"
				class="disk-destination-picker-folder-node__note"
				:data-testid="'disk-move-copy-folder-note-' + index"
			>
				<UiLabel :value="loc(noteCode)" :style="noteStyle" :size="LabelSize.SM"/>
			</span>
			<span
				v-if="expandable"
				class="disk-destination-picker-folder-node__toggle"
				:class="{ '--expanded': expanded }"
				:data-testid="'disk-move-copy-folder-toggle-' + index"
				aria-hidden="true"
				@pointerdown="handleTogglePress"
				@pointerup="handleToggleRelease"
				@pointerleave="handleToggleRelease"
				@pointercancel="handleToggleRelease"
				@click.stop="handleToggle"
			>
				<BIcon
					:data-testid="'disk-move-copy-folder-chevron-' + index"
					:name="chevronIcon"
					:size="CHEVRON_SIZE"
					:color="chevronColor"
				/>
			</span>
			<span
				v-else
				class="disk-destination-picker-folder-node__toggle"
				:data-testid="'disk-move-copy-folder-toggle-' + index"
				aria-hidden="true"
			></span>
		</button>
	`
	});

	const PENDING_ROWS = [{
		index: 0,
		depth: 0,
		width: 256
	}, {
		index: 1,
		depth: 1,
		width: 340
	}, {
		index: 2,
		depth: 1,
		width: 222
	}];
	const LINE_HEIGHT$1 = 12;
	const PILL_RADIUS$1 = 20;
	const GLYPH_SIZE$1 = 20;
	const GLYPH_RADIUS = 4;
	const PENDING_LEVEL_WIDTH = 256;
	const STORAGES_FAILURE = Object.freeze({
		[DestinationErrorCode.ObjectGone]: {
			image: ui_system_illustration_vue.IllustrationName.WARNING_GENERIC,
			title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE',
			text: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT',
			testId: 'disk-move-copy-tree-object-gone'
		},
		[DestinationErrorCode.FeatureDisabled]: {
			image: ui_system_illustration_vue.IllustrationName.WARNING_GENERIC,
			title: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE',
			text: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
			testId: 'disk-move-copy-tree-feature-disabled'
		}
	});
	const ROOT_FAILURE = Object.freeze({
		[DestinationErrorCode.StorageGone]: {
			image: ui_system_illustration_vue.IllustrationName.STORAGE__ALERT,
			title: 'DISK_DESTINATION_PICKER_STORAGE_GONE_TITLE',
			text: 'DISK_DESTINATION_PICKER_STORAGE_GONE_TEXT',
			testId: 'disk-move-copy-empty-state'
		},
		[DestinationErrorCode.ObjectGone]: {
			image: ui_system_illustration_vue.IllustrationName.WARNING_GENERIC,
			title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE',
			text: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT',
			testId: 'disk-move-copy-tree-object-gone'
		},
		[DestinationErrorCode.FeatureDisabled]: {
			image: ui_system_illustration_vue.IllustrationName.WARNING_GENERIC,
			title: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE',
			text: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
			testId: 'disk-move-copy-tree-feature-disabled'
		}
	});
	const NAVIGATION_KEYS = Object.freeze(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End']);
	const FolderTree = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerFolderTree',
		emits: ['view-change', 'tree-state'],
		components: {
			BLine: ui_system_skeleton_vue.BLine,
			EmptyState,
			FolderCreateRow,
			FolderNode,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		setup() {
			return {
				IllustrationName: ui_system_illustration_vue.IllustrationName,
				PENDING_ROWS,
				LINE_HEIGHT: LINE_HEIGHT$1,
				PILL_RADIUS: PILL_RADIUS$1,
				GLYPH_SIZE: GLYPH_SIZE$1,
				GLYPH_RADIUS,
				PENDING_LEVEL_WIDTH
			};
		},
		data() {
			return {
				keyboardFolderId: null
			};
		},
		computed: {
			rootFolderId() {
				return useFolderTreeStore().rootFolderId;
			},
			rootLoading() {
				const rootId = this.rootFolderId;
				return rootId !== null && useFolderTreeStore().isLevelLoading(rootId);
			},
			rootError() {
				const rootId = this.rootFolderId;
				return rootId === null ? null : useFolderTreeStore().levelError(rootId);
			},
			storageGone() {
				return this.rootError === DestinationErrorCode.StorageGone || useSessionStore().verdictError === DestinationErrorCode.StorageGone;
			},
			rootFailure() {
				const code = this.storageGone ? DestinationErrorCode.StorageGone : this.rootError;
				return code === null ? null : this.withOperationTitle(code, ROOT_FAILURE[code] ?? null);
			},
			rows() {
				const rootId = this.rootFolderId;
				if (rootId === null) {
					return [];
				}
				let index = 0;
				return this.collectNodes(rootId, 0).map(node => {
					if (node.kind !== 'folder') {
						return node;
					}
					const row = {
						...node,
						index
					};
					index += 1;
					return row;
				});
			},
			isEmpty() {
				const rootId = this.rootFolderId;
				return rootId !== null && useFolderTreeStore().hasLevel(rootId) && this.rows.length === 0;
			},
			storagesFailure() {
				const code = useStorageStore().error;
				return code === null ? null : this.withOperationTitle(code, STORAGES_FAILURE[code] ?? null);
			},
			storagesError() {
				const store = useStorageStore();
				return store.error !== null && this.storagesFailure === null;
			},
			storagesEmpty() {
				const store = useStorageStore();
				return store.answered && !store.loading && store.error === null && store.isEmpty;
			},
			view() {
				if (this.storagesFailure !== null) {
					return 'storagesFailure';
				}
				if (this.storagesError) {
					return 'storagesError';
				}
				if (this.storagesEmpty) {
					return 'storagesEmpty';
				}
				if (this.rootFailure !== null) {
					return 'rootFailure';
				}
				if (this.rootError !== null) {
					return 'rootError';
				}
				if (this.rootLoading) {
					return 'rootLoading';
				}
				return this.isEmpty ? 'empty' : 'rows';
			},
			treeRole() {
				return this.view === 'rows' && this.rows.length > 0 ? 'tree' : null;
			},
			levelErrorCount() {
				return this.rows.filter(row => row.kind === 'error').length;
			},
			pendingLevelCount() {
				const rootId = this.rootFolderId;
				const rootPending = rootId !== null && useFolderTreeStore().isLevelPending(rootId);
				return this.rows.filter(row => row.kind === 'pending').length + (rootPending ? 1 : 0);
			},
			visibleFolderIds() {
				const ids = [];
				this.rows.forEach(row => {
					if (row.kind === 'folder') {
						ids.push(row.folder.id);
					}
				});
				return ids;
			},
			tabbableFolderId() {
				const ids = this.visibleFolderIds;
				if (this.keyboardFolderId !== null && ids.includes(this.keyboardFolderId)) {
					return this.keyboardFolderId;
				}
				const targetId = useSessionStore().targetFolderId;
				return targetId !== null && ids.includes(targetId) ? targetId : ids[0] ?? null;
			},
			treeState() {
				return {
					view: this.view,
					tabbableFolderId: this.tabbableFolderId
				};
			}
		},
		watch: {
			levelErrorCount(value, previous) {
				if (value > previous) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') ?? '');
				}
			},
			pendingLevelCount(value, previous) {
				if (value > previous) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_DESTINATION_PICKER_LOADING_FOLDERS') ?? '');
				}
			},
			view(value) {
				this.$emit('view-change', value);
				if (value === 'rootError') {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') ?? '');
					return;
				}
				if (value === 'rootFailure') {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(this.rootFailure?.title ?? '') ?? '');
					return;
				}
				if (value === 'storagesError') {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_DESTINATION_PICKER_STORAGES_LOAD_FAILED') ?? '');
					return;
				}
				if (value === 'storagesFailure') {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(this.storagesFailure?.title ?? '') ?? '');
				}
			},
			rootFolderId: {
				immediate: true,
				handler(folderId) {
					if (folderId !== null) {
						void expandFolder(folderId);
					}
				}
			},
			treeState: {
				immediate: true,
				handler(state) {
					this.$emit('tree-state', state);
				}
			}
		},
		methods: {
			withOperationTitle(code, failure) {
				if (failure === null) {
					return failure;
				}
				if (code === DestinationErrorCode.FeatureDisabled) {
					const title = useSessionStore().operation === 'copy' ? 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_COPY_TITLE' : 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE';
					return {
						...failure,
						title
					};
				}
				const isFolder = useSessionStore().objectIsFolder;
				if (code !== DestinationErrorCode.ObjectGone || isFolder === null) {
					return failure;
				}
				const title = isFolder ? 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FOLDER' : 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FILE';
				return {
					...failure,
					title
				};
			},
			collectNodes(parentId, depth) {
				const tree = useFolderTreeStore();
				const nodes = [];
				const children = tree.childrenOf(parentId);
				children.forEach((folder, position) => {
					nodes.push({
						kind: 'folder',
						key: `folder-${folder.id}`,
						depth,
						position: position + 1,
						levelSize: children.length,
						folder
					});
					if (!tree.isExpanded(folder.id)) {
						return;
					}
					if (tree.isLevelPending(folder.id)) {
						nodes.push({
							kind: 'pending',
							key: `pending-${folder.id}`,
							depth: depth + 1,
							folderId: folder.id
						});
						return;
					}
					if (tree.levelError(folder.id) === null) {
						nodes.push(...this.collectNodes(folder.id, depth + 1));
						return;
					}
					nodes.push({
						kind: 'error',
						key: `error-${folder.id}`,
						depth: depth + 1,
						folderId: folder.id
					});
				});
				if (tree.draftParentId === parentId) {
					nodes.push({
						kind: 'draft',
						key: 'draft',
						depth
					});
				}
				return nodes;
			},
			depthStyle(depth) {
				return {
					'--disk-destination-picker-folder-depth': String(depth)
				};
			},
			handleRetry(folderId) {
				void expandFolder(folderId);
			},
			handleStoragesRetry() {
				void loadStorages();
			},
			handleRootRetry() {
				const rootId = this.rootFolderId;
				if (rootId !== null) {
					this.handleRetry(rootId);
				}
			},
			handleKeydown(event) {
				if (!NAVIGATION_KEYS.includes(event.key)) {
					return;
				}
				const row = event.target?.closest?.('[data-folder-id]') ?? null;
				if (row === null) {
					return;
				}
				event.preventDefault();
				const folderId = Number(row.dataset.folderId);
				this.runNavigationKey(event.key, folderId);
			},
			runNavigationKey(key, folderId) {
				if (key === 'ArrowDown' || key === 'ArrowUp') {
					this.moveFocus(folderId, key === 'ArrowDown' ? 1 : -1);
					return;
				}
				if (key === 'Home' || key === 'End') {
					this.moveFocusToEdge(key === 'Home');
					return;
				}
				if (key === 'ArrowRight') {
					this.openOrEnter(folderId);
					return;
				}
				this.foldOrLeave(folderId);
			},
			moveFocus(folderId, step) {
				const ids = this.visibleFolderIds;
				const nextId = ids[ids.indexOf(folderId) + step];
				if (nextId !== undefined) {
					this.focusRow(nextId);
				}
			},
			moveFocusToEdge(first) {
				const ids = this.visibleFolderIds;
				const edgeId = first ? ids[0] : ids.at(-1);
				if (edgeId !== undefined) {
					this.focusRow(edgeId);
				}
			},
			openOrEnter(folderId) {
				const tree = useFolderTreeStore();
				if (tree.nodeById(folderId)?.hasSubFolders !== true) {
					return;
				}
				if (!tree.isExpanded(folderId)) {
					void expandFolder(folderId);
					return;
				}
				const firstChild = tree.childrenOf(folderId)[0] ?? null;
				if (firstChild !== null) {
					this.focusRow(firstChild.id);
				}
			},
			foldOrLeave(folderId) {
				const tree = useFolderTreeStore();
				if (tree.nodeById(folderId)?.hasSubFolders === true && tree.isExpanded(folderId)) {
					tree.collapse(folderId);
					return;
				}
				const parentId = tree.parents[folderId] ?? null;
				if (parentId !== null && this.visibleFolderIds.includes(parentId)) {
					this.focusRow(parentId);
				}
			},
			focusRow(folderId) {
				this.keyboardFolderId = folderId;
				const row = this.$el.querySelector(`[data-folder-id="${folderId}"]`);
				row?.focus();
			}
		},
		template: `
		<div
			class="disk-destination-picker-folder-tree"
			data-testid="disk-move-copy-folder-tree"
			:role="treeRole"
			:aria-label="treeRole === null ? null : loc('DISK_DESTINATION_PICKER_FOLDERS_TREE')"
			@keydown="handleKeydown"
		>
			<EmptyState
				v-if="view === 'storagesFailure'"
				:image="storagesFailure.image"
				:title="loc(storagesFailure.title)"
				:description="loc(storagesFailure.text)"
				:test-id="storagesFailure.testId"
			/>
			<EmptyState
				v-else-if="view === 'storagesError'"
				:image="IllustrationName.REFRESH_ISSUE"
				:title="loc('DISK_DESTINATION_PICKER_STORAGES_LOAD_FAILED')"
				:action-label="loc('DISK_DESTINATION_PICKER_RETRY')"
				test-id="disk-move-copy-tree-storages-error"
				action-test-id="disk-move-copy-tree-storages-retry-btn"
				@action="handleStoragesRetry"
			/>
			<EmptyState
				v-else-if="view === 'storagesEmpty'"
				:image="IllustrationName.STORAGE__WARNING"
				:title="loc('DISK_DESTINATION_PICKER_STORAGES_EMPTY')"
				test-id="disk-move-copy-tree-storages-empty"
			/>
			<EmptyState
				v-else-if="view === 'rootFailure'"
				:image="rootFailure.image"
				:title="loc(rootFailure.title)"
				:description="loc(rootFailure.text)"
				:test-id="rootFailure.testId"
			/>
			<EmptyState
				v-else-if="view === 'rootError'"
				:image="IllustrationName.CONNECTION_ERROR"
				:title="loc('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED')"
				:action-label="loc('DISK_DESTINATION_PICKER_RETRY')"
				test-id="disk-move-copy-tree-error"
				action-test-id="disk-move-copy-tree-retry-btn"
				@action="handleRootRetry"
			/>
			<div
				v-else-if="view === 'rootLoading'"
				class="disk-destination-picker-folder-tree__pending"
				data-testid="disk-move-copy-tree-pending-list"
				aria-hidden="true"
			>
				<div
					v-for="row in PENDING_ROWS"
					:key="row.index"
					class="disk-destination-picker-folder-tree__pending-row"
					:style="depthStyle(row.depth)"
					:data-testid="'disk-move-copy-tree-pending-row-' + row.index"
				>
					<BLine :width="GLYPH_SIZE" :height="GLYPH_SIZE" :radius="GLYPH_RADIUS"/>
					<BLine :width="row.width" :height="LINE_HEIGHT" :radius="PILL_RADIUS"/>
				</div>
			</div>
			<EmptyState
				v-else-if="view === 'empty'"
				:image="IllustrationName.FOLDER"
				:title="loc('DISK_DESTINATION_PICKER_FOLDERS_EMPTY')"
				test-id="disk-move-copy-tree-empty"
			/>
			<template v-else>
				<template v-for="row in rows" :key="row.key">
					<FolderNode
						v-if="row.kind === 'folder'"
						:folder="row.folder"
						:depth="row.depth"
						:index="row.index"
						:position="row.position"
						:level-size="row.levelSize"
						:active="row.folder.id === tabbableFolderId"
					/>
					<FolderCreateRow
						v-else-if="row.kind === 'draft'"
						:depth="row.depth"
						role="treeitem"
						:aria-level="row.depth + 1"
						:aria-label="loc('DISK_DESTINATION_PICKER_FOLDER_NAME')"
					/>
					<div
						v-else-if="row.kind === 'pending'"
						class="disk-destination-picker-folder-tree__pending-row"
						:style="depthStyle(row.depth)"
						:data-testid="'disk-move-copy-tree-level-pending-' + row.folderId"
						role="treeitem"
						:aria-level="row.depth + 1"
						aria-busy="true"
						:aria-label="loc('DISK_DESTINATION_PICKER_LOADING_FOLDERS')"
					>
						<BLine :width="GLYPH_SIZE" :height="GLYPH_SIZE" :radius="GLYPH_RADIUS"/>
						<BLine :width="PENDING_LEVEL_WIDTH" :height="LINE_HEIGHT" :radius="PILL_RADIUS"/>
					</div>
					<div
						v-else
						class="disk-destination-picker-folder-tree__level-error"
						:style="depthStyle(row.depth)"
						:data-testid="'disk-move-copy-tree-level-error-' + row.folderId"
						role="treeitem"
						:aria-level="row.depth + 1"
					>
						<Text2Xs>{{ loc('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') }}</Text2Xs>
						<button
							type="button"
							class="disk-destination-picker-folder-tree__retry"
							:data-testid="'disk-move-copy-tree-level-retry-btn-' + row.folderId"
							@click="handleRetry(row.folderId)"
						>
							<Text2Xs>{{ loc('DISK_DESTINATION_PICKER_RETRY') }}</Text2Xs>
						</button>
					</div>
				</template>
			</template>
		</div>
	`
	});

	const PickerLayout = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerLayout',
		props: {
			navExpanded: {
				type: Boolean,
				default: false
			},
			navId: {
				type: String,
				default: undefined
			},
			treeOutOfTabOrder: {
				type: Boolean,
				default: false
			}
		},
		template: `
		<div
			class="disk-destination-picker-layout --ui-context-edge-dark"
			:class="{ '--nav-expanded': navExpanded }"
			data-testid="disk-move-copy-picker-dialog"
		>
			<div
				:id="navId"
				class="disk-destination-picker-layout__nav"
				data-testid="disk-move-copy-nav-panel"
			>
				<slot name="sidebar"/>
			</div>
			<div
				v-if="$slots.breadcrumbs"
				class="disk-destination-picker-layout__header"
				data-testid="disk-move-copy-picker-header-target"
			>
				<div class="disk-destination-picker-layout__header-body">
					<slot name="breadcrumbs"/>
				</div>
				<div
					v-if="$slots.breadcrumbsActions"
					class="disk-destination-picker-layout__header-actions"
				>
					<slot name="breadcrumbsActions"/>
				</div>
			</div>
			<div class="disk-destination-picker-layout__content --ui-context-content-light" data-testid="disk-move-copy-picker-content">
				<div class="disk-destination-picker-layout__object" data-testid="disk-move-copy-picker-header">
					<div class="disk-destination-picker-layout__object-body">
						<slot name="header"/>
					</div>
					<div
						v-if="$slots.headerActions"
						class="disk-destination-picker-layout__object-actions"
					>
						<slot name="headerActions"/>
					</div>
				</div>
				<div
					class="disk-destination-picker-layout__tree"
					data-testid="disk-move-copy-tree-scroll-area"
					data-scroll-container
					:tabindex="treeOutOfTabOrder ? '-1' : null"
				>
					<slot name="tree"/>
				</div>
				<div
					v-if="$slots.alert"
					class="disk-destination-picker-layout__alert"
					data-testid="disk-move-copy-alert-area"
				>
					<slot name="alert"/>
				</div>
				<div class="disk-destination-picker-layout__footer" data-testid="disk-move-copy-picker-footer">
					<slot name="footer"/>
				</div>
			</div>
		</div>
	`
	});

	const NAV_LEAD_WIDTH = 77;
	const NAV_GROUPS = [{
		index: 0,
		titleWidth: 75,
		rows: [{
			index: 1,
			width: 97
		}, {
			index: 2,
			width: 66
		}, {
			index: 3,
			width: 86
		}]
	}, {
		index: 1,
		titleWidth: 99,
		rows: [{
			index: 4,
			width: 72
		}, {
			index: 5,
			width: 102
		}, {
			index: 6,
			width: 55
		}, {
			index: 7,
			width: 91
		}]
	}];
	const TREE_ROWS = [{
		index: 0,
		indent: 8,
		width: 256
	}, {
		index: 1,
		indent: 28,
		width: 340
	}, {
		index: 2,
		indent: 28,
		width: 222
	}, {
		index: 3,
		indent: 48,
		width: 279
	}, {
		index: 4,
		indent: 28,
		width: 392
	}, {
		index: 5,
		indent: 8,
		width: 202
	}, {
		index: 6,
		indent: 28,
		width: 314
	}, {
		index: 7,
		indent: 28,
		width: 262
	}];
	const AVATAR_SIZE$1 = 24;
	const LINE_HEIGHT = 12;
	const GROUP_TITLE_HEIGHT = 10;
	const PILL_RADIUS = 20;
	const FOLDER_ICON_SIZE = 20;
	const FOLDER_ICON_RADIUS = 4;
	const BUTTON_RADIUS = 8;
	const PATH_WIDTH = 120;
	const CREATE_FOLDER_WIDTH = 168;
	const CREATE_FOLDER_HEIGHT = 34;
	const SUBMIT_WIDTH = 152;
	const FOOTER_BUTTON_HEIGHT = 38;
	const CANCEL_DATASET$2 = Object.freeze({
		testid: 'disk-move-copy-cancel-btn'
	});
	const LoadingSkeleton = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerLoadingSkeleton',
		components: {
			BCircle: ui_system_skeleton_vue.BCircle,
			BLine: ui_system_skeleton_vue.BLine,
			PickerLayout,
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['cancel'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CANCEL_DATASET: CANCEL_DATASET$2,
				NAV_LEAD_WIDTH,
				NAV_GROUPS,
				TREE_ROWS,
				AVATAR_SIZE: AVATAR_SIZE$1,
				LINE_HEIGHT,
				GROUP_TITLE_HEIGHT,
				PILL_RADIUS,
				FOLDER_ICON_SIZE,
				FOLDER_ICON_RADIUS,
				BUTTON_RADIUS,
				PATH_WIDTH,
				CREATE_FOLDER_WIDTH,
				CREATE_FOLDER_HEIGHT,
				SUBMIT_WIDTH,
				FOOTER_BUTTON_HEIGHT
			};
		},
		template: `
		<PickerLayout tree-out-of-tab-order>
			<template #sidebar>
				<div
					class="disk-destination-picker-skeleton__nav"
					data-testid="disk-move-copy-nav-loading-list"
					aria-hidden="true"
				>
					<div
						class="disk-destination-picker-skeleton__nav-row --lead"
						data-testid="disk-move-copy-nav-loading-row-0"
					>
						<BCircle data-testid="disk-move-copy-nav-loading-avatar-0" :size="AVATAR_SIZE"/>
						<BLine
							data-testid="disk-move-copy-nav-loading-line-0"
							:width="NAV_LEAD_WIDTH"
							:height="LINE_HEIGHT"
							:radius="PILL_RADIUS"
						/>
					</div>
					<div
						v-for="group in NAV_GROUPS"
						:key="group.index"
						class="disk-destination-picker-skeleton__nav-group"
						:data-testid="'disk-move-copy-nav-loading-group-' + group.index"
					>
						<div
							class="disk-destination-picker-skeleton__nav-group-title"
							:data-testid="'disk-move-copy-nav-loading-group-title-' + group.index"
						>
							<BLine
								:data-testid="'disk-move-copy-nav-loading-group-line-' + group.index"
								:width="group.titleWidth"
								:height="GROUP_TITLE_HEIGHT"
								:radius="PILL_RADIUS"
							/>
						</div>
						<div
							v-for="row in group.rows"
							:key="row.index"
							class="disk-destination-picker-skeleton__nav-row"
							:data-testid="'disk-move-copy-nav-loading-row-' + row.index"
						>
							<BCircle
								:data-testid="'disk-move-copy-nav-loading-avatar-' + row.index"
								:size="AVATAR_SIZE"
							/>
							<BLine
								:data-testid="'disk-move-copy-nav-loading-line-' + row.index"
								:width="row.width"
								:height="LINE_HEIGHT"
								:radius="PILL_RADIUS"
							/>
						</div>
					</div>
				</div>
			</template>

			<template #breadcrumbs>
				<BLine
					data-testid="disk-move-copy-path-loading-line"
					:width="PATH_WIDTH"
					:height="LINE_HEIGHT"
					:radius="PILL_RADIUS"
				/>
			</template>

			<template #breadcrumbsActions>
				<BLine
					data-testid="disk-move-copy-create-folder-loading-btn"
					:width="CREATE_FOLDER_WIDTH"
					:height="CREATE_FOLDER_HEIGHT"
					:radius="BUTTON_RADIUS"
				/>
			</template>

			<template #tree>
				<div
					class="disk-destination-picker-skeleton__tree"
					data-testid="disk-move-copy-tree-loading-list"
					aria-hidden="true"
				>
					<div
						v-for="row in TREE_ROWS"
						:key="row.index"
						class="disk-destination-picker-skeleton__tree-row"
						:style="{ paddingLeft: row.indent + 'px' }"
						:data-testid="'disk-move-copy-tree-loading-row-' + row.index"
					>
						<div
							class="disk-destination-picker-skeleton__tree-toggle"
							:data-testid="'disk-move-copy-tree-loading-toggle-' + row.index"
						></div>
						<BLine
							:data-testid="'disk-move-copy-tree-loading-icon-' + row.index"
							:width="FOLDER_ICON_SIZE"
							:height="FOLDER_ICON_SIZE"
							:radius="FOLDER_ICON_RADIUS"
						/>
						<BLine
							:data-testid="'disk-move-copy-tree-loading-line-' + row.index"
							:width="row.width"
							:height="LINE_HEIGHT"
							:radius="PILL_RADIUS"
						/>
					</div>
				</div>
			</template>

			<template #footer>
				<div
					class="disk-destination-picker-skeleton__actions"
					data-testid="disk-move-copy-actions-loading-list"
				>
					<UiButton
						:dataset="CANCEL_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						@click="$emit('cancel')"
					/>
					<BLine
						data-testid="disk-move-copy-submit-loading-btn"
						aria-hidden="true"
						:width="SUBMIT_WIDTH"
						:height="FOOTER_BUTTON_HEIGHT"
						:radius="BUTTON_RADIUS"
					/>
				</div>
			</template>
		</PickerLayout>
	`
	});

	const NAME_CONFLICT_DIALOG_ID = 'disk-move-copy-conflict-dialog';
	const DIALOG_WIDTH = 440;
	const CLOSE_ICON_SIZE = 20;
	const CANCEL_DATASET$1 = Object.freeze({
		testid: 'disk-move-copy-conflict-dialog-cancel-btn'
	});
	const KEEP_BOTH_DATASET = Object.freeze({
		testid: 'disk-move-copy-conflict-dialog-keep-both-btn',
		autofocus: ''
	});
	const DIALOG_TITLE = 'DISK_DESTINATION_PICKER_CONFLICT_TITLE';
	const MOVE_TEXT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE';
	const COPY_TEXT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY';
	const MOVE_TEXT_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_ANY';
	const COPY_TEXT_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_ANY';
	const MOVE_TEXT_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_OBJECT';
	const COPY_TEXT_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_OBJECT';
	const MOVE_TEXT_NAMELESS_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_ANY_OBJECT';
	const COPY_TEXT_NAMELESS_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_ANY_OBJECT';
	const MOVE_TEXT_SELECTION = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_SELECTION';
	const COPY_TEXT_SELECTION = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_SELECTION';
	const MOVE_TEXT_SELECTION_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_SELECTION_ANY';
	const COPY_TEXT_SELECTION_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_SELECTION_ANY';
	function selectionConflictTextCode(isCopy, hasFolderName) {
		if (hasFolderName) {
			return isCopy ? COPY_TEXT_SELECTION : MOVE_TEXT_SELECTION;
		}
		return isCopy ? COPY_TEXT_SELECTION_NAMELESS : MOVE_TEXT_SELECTION_NAMELESS;
	}
	function conflictTextCode(isCopy, hasFolderName, hasObjectName) {
		if (hasObjectName) {
			if (hasFolderName) {
				return isCopy ? COPY_TEXT_OBJECT : MOVE_TEXT_OBJECT;
			}
			return isCopy ? COPY_TEXT_NAMELESS_OBJECT : MOVE_TEXT_NAMELESS_OBJECT;
		}
		if (hasFolderName) {
			return isCopy ? COPY_TEXT : MOVE_TEXT;
		}
		return isCopy ? COPY_TEXT_NAMELESS : MOVE_TEXT_NAMELESS;
	}
	const NameConflictDialog = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerNameConflictDialog',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			Popup: ui_vue3_components_popup.Popup,
			TextMd: ui_system_typography_vue.TextMd,
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['keepBoth', 'cancel'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline,
				DIALOG_TITLE,
				CLOSE_ICON_SIZE,
				CANCEL_DATASET: CANCEL_DATASET$1,
				KEEP_BOTH_DATASET
			};
		},
		computed: {
			popupOptions() {
				return {
					id: NAME_CONFLICT_DIALOG_ID,
					className: 'disk-destination-picker-conflict-popup',
					ariaLabel: main_core.Loc.getMessage(DIALOG_TITLE) ?? '',
					width: DIALOG_WIDTH,
					padding: 0,
					contentPadding: 0,
					closeIcon: false,
					closeByEsc: true,
					autoHide: false,
					overlay: true,
					cacheable: false,
					angle: false,
					focusTrap: {
						initialFocus: ['[data-autofocus]', 'container'],
						restoreFocus: false
					}
				};
			},
			targetFolderName() {
				const session = useSessionStore();
				return useFolderTreeStore().pathTo(session.targetFolderId).at(-1)?.name ?? '';
			},
			text() {
				const session = useSessionStore();
				const folderName = this.targetFolderName;
				const objectName = session.objectName;
				const isCopy = session.operation === 'copy';
				const code = session.isGroup ? selectionConflictTextCode(isCopy, folderName !== '') : conflictTextCode(isCopy, folderName !== '', objectName !== '');
				return main_core.Loc.getMessage(code, {
					'#FOLDER#': folderName,
					'#OBJECT#': objectName
				}) ?? '';
			}
		},
		template: `
		<Popup :options="popupOptions" @close="$emit('cancel')">
			<div class="disk-destination-picker-conflict-dialog" data-testid="disk-move-copy-conflict-dialog">
				<div class="disk-destination-picker-conflict-dialog__header">
					<HeadlineXs
						class="disk-destination-picker-conflict-dialog__title"
						data-testid="disk-move-copy-conflict-dialog-title"
					>{{ loc(DIALOG_TITLE) }}</HeadlineXs>
					<button
						type="button"
						class="disk-destination-picker-conflict-dialog__close"
						data-testid="disk-move-copy-conflict-dialog-close-btn"
						:aria-label="loc('DISK_DESTINATION_PICKER_CLOSE')"
						@click="$emit('cancel')"
					>
						<BIcon :name="Outline.CROSS_M" :size="CLOSE_ICON_SIZE" color="var(--ui-color-base-4)"/>
					</button>
				</div>
				<TextMd
					class="disk-destination-picker-conflict-dialog__text"
					data-testid="disk-move-copy-conflict-dialog-text"
				>{{ text }}</TextMd>
				<div
					class="disk-destination-picker-conflict-dialog__actions"
					data-testid="disk-move-copy-conflict-dialog-actions"
				>
					<UiButton
						:dataset="CANCEL_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						@click="$emit('cancel')"
					/>
					<UiButton
						:dataset="KEEP_BOTH_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CONFLICT_KEEP_BOTH')"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						@click="$emit('keepBoth')"
					/>
				</div>
			</div>
		</Popup>
	`
	});

	const GLYPH_SIZE = 24;
	const GLYPH_BY_EXTENSION = Object.freeze({
		doc: ui_iconSet_api_vue.DiskCompact.DOC,
		docx: ui_iconSet_api_vue.DiskCompact.DOCX,
		odt: ui_iconSet_api_vue.DiskCompact.ODT,
		pdf: ui_iconSet_api_vue.DiskCompact.PDF,
		ppt: ui_iconSet_api_vue.DiskCompact.PPT,
		pptx: ui_iconSet_api_vue.DiskCompact.PPTX,
		odp: ui_iconSet_api_vue.DiskCompact.ODP,
		xls: ui_iconSet_api_vue.DiskCompact.XLS,
		xlsx: ui_iconSet_api_vue.DiskCompact.XLSX,
		ods: ui_iconSet_api_vue.DiskCompact.ODS,
		txt: ui_iconSet_api_vue.DiskCompact.TXT,
		php: ui_iconSet_api_vue.DiskCompact.PHP,
		psd: ui_iconSet_api_vue.DiskCompact.PSD,
		zip: ui_iconSet_api_vue.DiskCompact.ZIP,
		rar: ui_iconSet_api_vue.DiskCompact.RAR,
		'7z': ui_iconSet_api_vue.DiskCompact.ARCHIVE,
		tar: ui_iconSet_api_vue.DiskCompact.ARCHIVE,
		gz: ui_iconSet_api_vue.DiskCompact.ARCHIVE,
		jpg: ui_iconSet_api_vue.DiskCompact.IMAGE,
		jpeg: ui_iconSet_api_vue.DiskCompact.IMAGE,
		png: ui_iconSet_api_vue.DiskCompact.IMAGE,
		gif: ui_iconSet_api_vue.DiskCompact.IMAGE,
		webp: ui_iconSet_api_vue.DiskCompact.IMAGE,
		svg: ui_iconSet_api_vue.DiskCompact.IMAGE,
		mp4: ui_iconSet_api_vue.DiskCompact.VIDEO,
		mov: ui_iconSet_api_vue.DiskCompact.VIDEO,
		avi: ui_iconSet_api_vue.DiskCompact.VIDEO,
		mkv: ui_iconSet_api_vue.DiskCompact.VIDEO,
		mp3: ui_iconSet_api_vue.DiskCompact.AUDIO,
		wav: ui_iconSet_api_vue.DiskCompact.AUDIO,
		m4a: ui_iconSet_api_vue.DiskCompact.AUDIO
	});
	const ObjectGlyph = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerObjectGlyph',
		props: {
			name: {
				type: String,
				required: true
			},
			isFolder: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			iconClass() {
				return ['ui-icon-set', `--${this.glyphName}`, '--fixed-color'];
			},
			glyphName() {
				if (this.isFolder) {
					return ui_iconSet_api_vue.DiskCompact.FOLDER;
				}
				const dot = this.name.lastIndexOf('.');
				const extension = dot > 0 ? this.name.slice(dot + 1).toLowerCase() : '';
				return GLYPH_BY_EXTENSION[extension] ?? ui_iconSet_api_vue.DiskCompact.EMPTY;
			},
			glyphStyle() {
				return {
					width: `${GLYPH_SIZE}px`,
					height: `${GLYPH_SIZE}px`
				};
			},
			iconStyle() {
				return {
					'--ui-icon-set__icon-size': `${GLYPH_SIZE}px`
				};
			}
		},
		template: `
		<span title="" class="ui-icon-set_disk-icon" :style="glyphStyle">
			<div :class="iconClass" :style="iconStyle"></div>
		</span>
	`
	});

	const CANCEL_DATASET = Object.freeze({
		testid: 'disk-move-copy-cancel-btn'
	});
	const SUBMIT_DATASET = Object.freeze({
		testid: 'disk-move-copy-submit-btn'
	});
	const PickerFooter = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerFooter',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['cancel', 'submit'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CANCEL_DATASET,
				SUBMIT_DATASET
			};
		},
		computed: {
			submitLabel() {
				return useSessionStore().operation === 'copy' ? 'DISK_DESTINATION_PICKER_SUBMIT_COPY' : 'DISK_DESTINATION_PICKER_SUBMIT_MOVE';
			},
			submitting() {
				return useSessionStore().submitting;
			},
			submitDisabled() {
				return !useSessionStore().canConfirm || this.submitting;
			}
		},
		template: `
		<div class="disk-destination-picker-footer">
			<div class="disk-destination-picker-footer__actions">
				<div class="disk-destination-picker-footer__submit" data-testid="disk-move-copy-submit-slot">
					<UiButton
						:dataset="SUBMIT_DATASET"
						:text="loc(submitLabel)"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:disabled="submitDisabled"
						wide
						@click="$emit('submit')"
					/>
				</div>
				<UiButton
					:dataset="CANCEL_DATASET"
					:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.LARGE"
					@click="$emit('cancel')"
				/>
			</div>
		</div>
	`
	});

	function resolveCompositeNavigationIndex(currentIndex, itemCount, key, pageSize) {
		if (itemCount === 0) {
			return -1;
		}
		const lastIndex = itemCount - 1;
		const current = Math.min(Math.max(currentIndex, 0), lastIndex);
		const page = Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 1;
		switch (key) {
			case 'ArrowDown':
			case 'ArrowRight':
				return Math.min(current + 1, lastIndex);
			case 'ArrowUp':
			case 'ArrowLeft':
				return Math.max(current - 1, 0);
			case 'Home':
				return 0;
			case 'End':
				return lastIndex;
			case 'PageDown':
				return Math.min(current + page, lastIndex);
			case 'PageUp':
				return Math.max(current - page, 0);
			default:
				return current;
		}
	}

	const TINT_COUNT = 4;
	function resolveAvatarTint(storageId) {
		return Math.abs(storageId) % TINT_COUNT + 1;
	}
	const INITIAL_SYMBOL_PATTERN = /[\p{L}\p{N} ]/u;
	function resolveAvatarInitials(title) {
		const words = title.split(/[\s,]/).filter(word => INITIAL_SYMBOL_PATTERN.test(word.charAt(0)));
		if (words.length === 0) {
			return '';
		}
		const initials = words.length > 1 ? words[0].charAt(0) + words[1].charAt(0) : words[0].charAt(0);
		return initials.toUpperCase();
	}

	const INFO_HELPER_EXTENSION = 'ui.info-helper';
	const INFO_HELPER_CLASS = 'BX.UI.InfoHelper';
	async function showTariffSlider(helperId) {
		try {
			await main_core.Runtime.loadExtension(INFO_HELPER_EXTENSION);
			main_core.Reflection.getClass(INFO_HELPER_CLASS)?.show?.(helperId);
		} catch {
			console.error('DestinationPicker: tariff slider is unavailable');
		}
	}

	const DISKS_TESTID = 'disk-move-copy-picker-disks-btn';
	const AVATAR_SIZE = 28;
	const LOCK_ICON_SIZE = 16;
	const PERSONAL_ICON_SIZE = 20;
	const SEARCH_QUERY_DELAY = 200;
	const SEARCH_ICON_SIZE = 20;
	const ROW_SELECTOR = '.disk-destination-picker-storage-sidebar__item[data-storage-id]';
	const ROW_NAVIGATION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
	let sidebarInstanceCount = 0;
	const SECTION_SHORT_TITLES = Object.freeze({
		[StorageSection.Common]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_COMMON_SHORT',
		[StorageSection.Group]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_GROUP_SHORT',
		[StorageSection.Collab]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_COLLAB_SHORT'
	});
	const StorageSidebar = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerStorageSidebar',
		emits: ['expand', 'collapse'],
		props: {
			expanded: {
				type: Boolean,
				default: false
			},
			navId: {
				type: String,
				default: undefined
			}
		},
		components: {
			Avatar: ui_vue3_components_avatar.Avatar,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			Text3Xs: ui_system_typography_vue.Text3Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				lockIcon: ui_iconSet_api_vue.Outline.LOCK_M,
				searchIcon: ui_iconSet_api_vue.Outline.SEARCH,
				SEARCH_ICON_SIZE,
				personalIcon: ui_iconSet_api_vue.Solid.STORAGE,
				LOCK_ICON_SIZE,
				PERSONAL_ICON_SIZE
			};
		},
		data() {
			return {
				draftQuery: useStorageStore().searchQuery,
				commitTimeoutId: null,
				instanceId: 0,
				focusedStorageId: null
			};
		},
		computed: {
			loading() {
				return useStorageStore().loading;
			},
			error() {
				return useStorageStore().error;
			},
			targetLocked() {
				return useSessionStore().targetLocked;
			},
			hasStorages() {
				return !useStorageStore().isEmpty;
			},
			query: {
				get() {
					return this.draftQuery;
				},
				set(value) {
					this.draftQuery = value;
					this.scheduleCommit(value);
				}
			},
			sections() {
				let rowIndex = 0;
				return useStorageStore().visibleGroups.map((group, index) => ({
					index,
					type: group.type,
					title: group.title,
					shortTitle: this.shortTitleOf(group.type),
					titled: group.type !== StorageSection.User,
					rows: group.storages.map(storage => {
						const row = {
							index: rowIndex,
							storage
						};
						rowIndex += 1;
						return row;
					})
				}));
			},
			visibleStorageIds() {
				return this.sections.flatMap(section => {
					return section.rows.map(row => row.storage.id);
				});
			},
			tabbableStorageId() {
				const ids = this.visibleStorageIds;
				if (this.focusedStorageId !== null && ids.includes(this.focusedStorageId)) {
					return this.focusedStorageId;
				}
				const selectedId = useStorageStore().selectedStorageId;
				if (selectedId !== null && ids.includes(selectedId)) {
					return selectedId;
				}
				return ids[0] ?? null;
			}
		},
		watch: {
			visibleStorageIds(ids) {
				if (this.focusedStorageId !== null && !ids.includes(this.focusedStorageId)) {
					this.focusedStorageId = null;
				}
			}
		},
		created() {
			sidebarInstanceCount += 1;
			this.instanceId = sidebarInstanceCount;
		},
		beforeUnmount() {
			this.cancelCommit();
		},
		methods: {
			scheduleCommit(value) {
				const store = useStorageStore();
				this.cancelCommit();
				this.commitTimeoutId = setTimeout(() => {
					this.commitTimeoutId = null;
					store.setSearchQuery(value);
				}, SEARCH_QUERY_DELAY);
			},
			cancelCommit() {
				if (this.commitTimeoutId !== null) {
					clearTimeout(this.commitTimeoutId);
					this.commitTimeoutId = null;
				}
			},
			isSelected(storage) {
				return useStorageStore().selectedStorageId === storage.id;
			},
			isRestricted(storage) {
				return storage.restriction !== null;
			},
			offersNothing(storage) {
				return storage.restriction !== null && storage.restriction.helperId === null;
			},
			avatarType(storage) {
				return storage.type === StorageType.Collab ? 'hexagon-guest' : 'round';
			},
			avatarKey(storage) {
				return `${storage.id}:${this.avatarType(storage)}:${storage.avatar?.url ?? ''}`;
			},
			avatarOptions(storage) {
				return {
					title: storage.name,
					picPath: storage.avatar?.url ?? undefined,
					size: AVATAR_SIZE
				};
			},
			isPersonalStorage(storage) {
				return storage.type === StorageType.User;
			},
			hasLetterAvatar(storage) {
				return !storage.avatar?.url && storage.type !== StorageType.Collab;
			},
			letterAvatarClass(storage) {
				return `--tint-${resolveAvatarTint(storage.id)}`;
			},
			storageInitials(storage) {
				return resolveAvatarInitials(storage.name);
			},
			sectionTitleId(section) {
				return `disk-destination-picker-storage-sidebar-${this.instanceId}-group-title-${section.index}`;
			},
			handleRowFocus(storage) {
				this.focusedStorageId = storage.id;
			},
			handleRowKeydown(event) {
				if (event.altKey || event.ctrlKey || event.metaKey || !ROW_NAVIGATION_KEYS.has(event.key)) {
					return;
				}
				const target = event.target;
				if (!(target instanceof HTMLElement) || !target.matches(ROW_SELECTOR)) {
					return;
				}
				const rows = this.rowElements();
				const index = rows.indexOf(target);
				if (index < 0) {
					return;
				}
				event.preventDefault();
				const next = resolveCompositeNavigationIndex(index, rows.length, event.key, this.measurePageSize(rows));
				rows[next]?.focus();
			},
			rowElements() {
				const viewport = this.$refs.viewport;
				return [...(viewport?.querySelectorAll(ROW_SELECTOR) ?? [])];
			},
			measurePageSize(rows) {
				if (rows.length === 0) {
					return 1;
				}
				let step = rows[0].offsetHeight;
				for (let index = 1; index < rows.length; index++) {
					const row = rows[index - 1];
					const next = rows[index];
					if (row.parentElement === next.parentElement) {
						step = next.offsetTop - row.offsetTop;
						break;
					}
				}
				const viewport = this.$refs.viewport;
				return Math.floor((viewport?.clientHeight ?? 0) / step);
			},
			handleSelect(storage) {
				const restriction = storage.restriction;
				if (restriction !== null) {
					if (restriction.helperId !== null) {
						void showTariffSlider(restriction.helperId);
					}
					return;
				}
				switchStorage(storage);
				this.handleSearchClose();
			},
			shortTitleOf(sectionType) {
				const code = SECTION_SHORT_TITLES[sectionType] ?? '';
				if (code === '') {
					return '';
				}
				const settings = main_core.Extension.getSettings('disk.destination-picker.internal');
				const filesTitle = settings.get('filesTerminologyEnabled', false) && (sectionType === StorageSection.Group || sectionType === StorageSection.Collab) ? main_core.Loc.getMessage(`${code}_FILES`) : null;
				return filesTitle ?? main_core.Loc.getMessage(code) ?? '';
			},
			handleSearchOpen() {
				this.$emit('expand');
				void this.$nextTick(() => {
					const field = this.$refs.search;
					field?.$el?.querySelector('input')?.focus();
				});
			},
			handleSearchClose() {
				this.$emit('collapse');
			},
			handleSearchKeydown(event) {
				if (event.key !== 'Escape') {
					return;
				}
				if (this.query !== '' || this.expanded) {
					event.stopPropagation();
					swallowNextEscapeKeyUp();
				}
				this.handleClearQuery();
				this.handleSearchClose();
			},
			handleFocusOut(event) {
				const next = event.relatedTarget;
				if (next instanceof Node && this.$el.contains(next)) {
					return;
				}
				if (next instanceof Element && next.closest(`[data-testid="${DISKS_TESTID}"]`) !== null) {
					return;
				}
				this.handleSearchClose();
			},
			handleClearQuery() {
				this.query = '';
			}
		},
		template: `
		<div
			class="disk-destination-picker-storage-sidebar"
			:class="{ '--expanded': expanded }"
			data-testid="disk-move-copy-nav-list"
			@focusout="handleFocusOut"
		>
			<button
				type="button"
				class="disk-destination-picker-storage-sidebar__search-btn"
				data-testid="disk-move-copy-nav-search-btn"
				:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				:aria-expanded="expanded ? 'true' : 'false'"
				:aria-controls="navId ?? null"
				:disabled="targetLocked"
				@click="handleSearchOpen"
			>
				<BIcon :name="searchIcon" :size="SEARCH_ICON_SIZE" color="var(--ui-color-base-4)"/>
			</button>
			<BInput
				ref="search"
				v-model="query"
				class="disk-destination-picker-storage-sidebar__search"
				data-testid="disk-move-copy-nav-search"
				@keydown="handleSearchKeydown"
				:size="InputSize.Md"
				:design="InputDesign.LightGrey"
				:placeholder="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				with-search
				:with-clear="query.length > 0"
				stretched
				@clear="handleClearQuery"
			/>
			<div
				v-if="!error"
				class="disk-destination-picker-storage-sidebar__scroll-area"
				data-testid="disk-move-copy-nav-scroll-area"
			>
				<div
					class="disk-destination-picker-storage-sidebar__scroll"
					ref="viewport"
					data-testid="disk-move-copy-nav-scroll-viewport"
					data-scroll-container
					@keydown="handleRowKeydown"
				>
					<div role="status">
						<Text2Xs
							v-if="sections.length === 0 && hasStorages"
							class="disk-destination-picker-storage-sidebar__empty"
							data-testid="disk-move-copy-nav-empty"
						>{{ loc('DISK_DESTINATION_PICKER_STORAGES_NOT_FOUND') }}</Text2Xs>
					</div>
					<div
						v-for="section in sections"
						:key="section.type"
						class="disk-destination-picker-storage-sidebar__group"
						:role="section.titled ? 'group' : null"
						:aria-labelledby="section.titled ? sectionTitleId(section) : null"
						:data-testid="'disk-move-copy-nav-group-' + section.index"
					>
						<div
							v-if="section.titled"
							class="disk-destination-picker-storage-sidebar__group-title"
							:data-testid="'disk-move-copy-nav-group-title-' + section.index"
						>
							<TextXs
								:id="sectionTitleId(section)"
								class="disk-destination-picker-storage-sidebar__group-title-full"
								:data-testid="'disk-move-copy-nav-group-label-' + section.index"
							>{{ section.title }}</TextXs>
							<TextXs
								class="disk-destination-picker-storage-sidebar__group-title-short"
								:data-testid="'disk-move-copy-nav-group-short-label-' + section.index"
							>{{ section.shortTitle }}</TextXs>
						</div>
						<button
							v-for="row in section.rows"
							:key="row.storage.id"
							type="button"
							class="disk-destination-picker-storage-sidebar__item"
							:class="{
								'--selected': isSelected(row.storage),
								'--restricted': isRestricted(row.storage),
							}"
							:title="row.storage.name"
							:aria-current="isSelected(row.storage) ? 'page' : null"
							:aria-disabled="offersNothing(row.storage) ? 'true' : null"
							:disabled="targetLocked"
							:tabindex="row.storage.id === tabbableStorageId ? 0 : -1"
							:data-storage-id="row.storage.id"
							:data-testid="'disk-move-copy-nav-disk-' + row.index"
							@click="handleSelect(row.storage)"
							@focusin="handleRowFocus(row.storage)"
						>
							<span
								class="disk-destination-picker-storage-sidebar__avatar --ui-context-content-light"
								:data-testid="'disk-move-copy-nav-disk-avatar-' + row.index"
								aria-hidden="true"
							>
								<span
									v-if="isPersonalStorage(row.storage)"
									class="disk-destination-picker-storage-sidebar__icon-avatar --personal"
								>
									<BIcon :name="personalIcon" :size="PERSONAL_ICON_SIZE"/>
								</span>
								<span
									v-else-if="hasLetterAvatar(row.storage)"
									class="disk-destination-picker-storage-sidebar__icon-avatar"
									:class="letterAvatarClass(row.storage)"
								>
									<Text3Xs
										accent
										class="disk-destination-picker-storage-sidebar__initials"
									>{{ storageInitials(row.storage) }}</Text3Xs>
								</span>
								<Avatar
									v-else
									:key="avatarKey(row.storage)"
									:type="avatarType(row.storage)"
									:options="avatarOptions(row.storage)"
								/>
							</span>
							<TextSm
								class="disk-destination-picker-storage-sidebar__name"
								wrap="truncate"
								:data-testid="'disk-move-copy-nav-disk-name-' + row.index"
							>{{ row.storage.name }}</TextSm>
							<BIcon
								v-if="isRestricted(row.storage)"
								class="disk-destination-picker-storage-sidebar__lock"
								:data-testid="'disk-move-copy-nav-disk-lock-' + row.index"
								:name="lockIcon"
								:size="LOCK_ICON_SIZE"
								color="var(--ui-color-base-4)"
								role="img"
								:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_RESTRICTED')"
							/>
						</button>
					</div>
				</div>
			</div>
		</div>
	`
	});

	const LOADER_SIZE = 60;
	const LOADER_COLOR = 'var(--ui-color-accent-main-primary)';
	const SubmitSpinner = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerSubmitSpinner',
		data() {
			return {
				loader: null
			};
		},
		computed: {
			label() {
				return useSessionStore().operation === 'copy' ? 'DISK_DESTINATION_PICKER_SUBMITTING_COPY' : 'DISK_DESTINATION_PICKER_SUBMITTING_MOVE';
			}
		},
		mounted() {
			const loader = ui_vue3.markRaw(new main_loader.Loader({
				target: this.$refs.area,
				size: LOADER_SIZE,
				color: LOADER_COLOR,
				mode: 'inline'
			}));
			void loader.show();
			this.loader = loader;
			if (ui_a11y.FocusNavigator.isFocusLost() || !ui_a11y.InteractivityChecker.isFocusable(document.activeElement)) {
				ui_a11y.FocusNavigator.focusTarget(this.$refs.area);
			}
		},
		beforeUnmount() {
			this.loader?.destroy();
			this.loader = null;
		},
		template: `
		<div
			ref="area"
			class="disk-destination-picker-submit-spinner"
			data-testid="disk-move-copy-submit-spinner-area"
			tabindex="-1"
			role="status"
			:aria-label="loc(label)"
		></div>
	`
	});

	const IMAGE_SIZE = 54;
	const ACTION_DATASET = Object.freeze({
		testid: 'disk-move-copy-alert-retry-btn'
	});
	function preset(design, image, title, text, action = 'none') {
		return {
			design,
			image,
			imageModifier: '',
			title,
			text,
			action
		};
	}
	function localPreset(design, imageModifier, title, text, action = 'none') {
		return {
			design,
			image: '',
			imageModifier,
			title,
			text,
			action
		};
	}
	const PRESET = Object.freeze({
		noRights: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.LOCK__WARNING, 'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_TITLE', 'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_TEXT'),
		folderGone: localPreset(ui_system_alert.AlertDesign.tintedAlert, '--folder-alert', 'DISK_DESTINATION_PICKER_ALERT_FOLDER_GONE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_FOLDER_GONE_TEXT'),
		noSpace: preset(ui_system_alert.AlertDesign.tintedAlert, ui_system_illustration_vue.IllustrationName.STORAGE__ALERT, 'DISK_DESTINATION_PICKER_ALERT_NO_SPACE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_NO_SPACE_TEXT'),
		alreadyHere: preset(ui_system_alert.AlertDesign.tinted, ui_system_illustration_vue.IllustrationName.FOLDER, 'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_TEXT'),
		sourceSubtree: localPreset(ui_system_alert.AlertDesign.tintedWarning, '--folder-warning', 'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_TEXT'),
		linkUnsupported: localPreset(ui_system_alert.AlertDesign.tintedWarning, '--folder-warning', 'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_TITLE', 'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_TEXT'),
		restricted: preset(ui_system_alert.AlertDesign.tintedWarning,
		ui_system_illustration_vue.IllustrationName.STORAGE__WARNING, 'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_TITLE', 'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_TEXT', 'tariff'),
		objectGone: preset(ui_system_alert.AlertDesign.tintedAlert, ui_system_illustration_vue.IllustrationName.DOCUMENT__ALERT, 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT'),
		featureDisabledMove: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.LOCK__WARNING, 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE', 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT'),
		featureDisabledCopy: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.LOCK__WARNING, 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_COPY_TITLE', 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT'),
		checkFailed: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.CONNECTION_ERROR, 'DISK_DESTINATION_PICKER_ALERT_CHECK_FAILED_TITLE', 'DISK_DESTINATION_PICKER_ALERT_CHECK_FAILED_TEXT', 'retry'),
		moveFailed: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.CONNECTION_ERROR, 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TITLE', 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT', 'retry'),
		copyFailed: preset(ui_system_alert.AlertDesign.tintedWarning, ui_system_illustration_vue.IllustrationName.CONNECTION_ERROR, 'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TITLE', 'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TEXT', 'retry')
	});
	const TYPED_PHRASE = Object.freeze({
		DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT: {
			file: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_FILE',
			folder: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_FOLDER'
		},
		DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE: {
			file: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FILE',
			folder: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FOLDER'
		}
	});
	const TYPED_IMAGE = Object.freeze({
		[ui_system_illustration_vue.IllustrationName.DOCUMENT__ALERT]: {
			file: {
				image: ui_system_illustration_vue.IllustrationName.DOCUMENT__ALERT,
				imageModifier: ''
			},
			folder: {
				image: '',
				imageModifier: '--folder-alert'
			}
		}
	});
	const SELECTION_TEXT = Object.freeze({
		[PRESET.alreadyHere.text]: 'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_SELECTION_TEXT',
		[PRESET.noRights.text]: 'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_SELECTION_TEXT',
		[PRESET.sourceSubtree.text]: 'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_SELECTION_TEXT',
		[PRESET.linkUnsupported.text]: 'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_SELECTION_TEXT'
	});
	const SELECTION_FAILED_TEXT = Object.freeze({
		move: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_SELECTION',
		copy: 'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TEXT_SELECTION'
	});
	const REFUSAL_PRESET = Object.freeze({
		[VerdictReason.NoRights]: PRESET.noRights,
		[VerdictReason.StorageRestricted]: PRESET.restricted,
		[VerdictReason.NoSpace]: PRESET.noSpace,
		[VerdictReason.FolderGone]: PRESET.folderGone,
		[VerdictReason.AlreadyHere]: PRESET.alreadyHere,
		[VerdictReason.SourceSubtree]: PRESET.sourceSubtree,
		[VerdictReason.LinkUnsupported]: PRESET.linkUnsupported,
		[DestinationErrorCode.AccessDenied]: PRESET.noRights,
		[DestinationErrorCode.ObjectGone]: PRESET.objectGone
	});
	const VerdictCard = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerVerdictCard',
		components: {
			Alert: ui_system_alert_vue.Alert,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			operationErrorCode: {
				type: String,
				default: null
			}
		},
		emits: ['retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ACTION_DATASET,
				IMAGE_SIZE
			};
		},
		computed: {
			operation() {
				return useSessionStore().operation;
			},
			operationFailure() {
				const code = this.operationErrorCode;
				if (code === null || code === '') {
					return null;
				}
				if (code === DestinationErrorCode.StorageGone) {
					return null;
				}
				return this.refusalPreset(code) ?? (this.operation === 'copy' ? PRESET.copyFailed : PRESET.moveFailed);
			},
			checkFailure() {
				const code = useSessionStore().verdictError;
				if (code === null) {
					return null;
				}
				if (code === DestinationErrorCode.StorageGone) {
					return null;
				}
				return this.refusalPreset(code) ?? PRESET.checkFailed;
			},
			verdictRefusal() {
				const verdict = useSessionStore().verdict;
				if (verdict === null || verdict.allowed || verdict.reason === null) {
					return null;
				}
				return this.refusalPreset(verdict.reason) ?? null;
			},
			state() {
				const refusal = this.operationFailure ?? this.checkFailure ?? this.verdictRefusal;
				if (refusal === null) {
					return null;
				}
				const state = {
					...refusal,
					...this.typedImage(refusal),
					title: this.typedPhrase(refusal.title),
					text: this.typedPhrase(refusal.text),
					textReplacements: {}
				};
				return useSessionStore().isGroup ? this.selectionState(refusal, state) : state;
			},
			helperId() {
				return useStorageStore().selectedStorage?.restriction?.helperId ?? null;
			},
			actionLabel() {
				const action = this.state?.action ?? 'none';
				if (action === 'retry') {
					return 'DISK_DESTINATION_PICKER_RETRY';
				}
				if (action === 'tariff' && this.helperId !== null) {
					return 'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_ACTION';
				}
				return null;
			}
		},
		methods: {
			selectionState(refusal, state) {
				const session = useSessionStore();
				if (refusal === PRESET.objectGone) {
					return {
						...state,
						title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_SELECTION'
					};
				}
				if (refusal === PRESET.moveFailed || refusal === PRESET.copyFailed) {
					const operation = session.operation === 'copy' ? 'copy' : 'move';
					return {
						...state,
						text: SELECTION_FAILED_TEXT[operation]
					};
				}
				const blockingObject = session.blockingObject;
				const selectionText = SELECTION_TEXT[refusal.text];
				if (blockingObject === null || selectionText === undefined) {
					return state;
				}
				return {
					...state,
					text: selectionText,
					textReplacements: {
						'#OBJECT#': blockingObject.name
					}
				};
			},
			typedImage(refusal) {
				const typed = TYPED_IMAGE[refusal.image];
				const isFolder = useSessionStore().objectIsFolder;
				if (typed === undefined || isFolder === null) {
					return {
						image: refusal.image,
						imageModifier: refusal.imageModifier
					};
				}
				return isFolder ? typed.folder : typed.file;
			},
			typedPhrase(code) {
				const typed = TYPED_PHRASE[code];
				const isFolder = useSessionStore().objectIsFolder;
				if (typed === undefined || isFolder === null) {
					return code;
				}
				return isFolder ? typed.folder : typed.file;
			},
			refusalPreset(code) {
				if (code === DestinationErrorCode.FeatureDisabled) {
					return this.operation === 'copy' ? PRESET.featureDisabledCopy : PRESET.featureDisabledMove;
				}
				return REFUSAL_PRESET[code] ?? null;
			},
			handleAction() {
				if (this.state?.action === 'tariff') {
					const helperId = this.helperId;
					if (helperId !== null) {
						void showTariffSlider(helperId);
					}
					return;
				}
				if (this.operationErrorCode !== null && this.operationErrorCode !== '') {
					this.$emit('retry');
					return;
				}
				const targetFolderId = useSessionStore().targetFolderId;
				if (targetFolderId !== null) {
					void selectFolder(targetFolderId);
				}
			}
		},
		template: `
		<Alert
			v-if="state"
			class="disk-destination-picker-verdict-card"
			:design="state.design"
			data-testid="disk-move-copy-alert-card"
		>
			<span class="disk-destination-picker-verdict-card__inner">
				<span
					v-if="state.imageModifier"
					class="disk-destination-picker-verdict-card__image"
					:class="state.imageModifier"
					data-testid="disk-move-copy-alert-image"
				></span>
				<UiIllustration
					v-else
					class="disk-destination-picker-verdict-card__image"
					data-testid="disk-move-copy-alert-image"
					:name="state.image"
					:size="IMAGE_SIZE"
				/>
				<span class="disk-destination-picker-verdict-card__body" data-testid="disk-move-copy-alert-body">
					<TextMd
						class="disk-destination-picker-verdict-card__title"
						data-testid="disk-move-copy-alert-title"
					>{{ loc(state.title) }}</TextMd>
					<TextXs
						class="disk-destination-picker-verdict-card__text"
						data-testid="disk-move-copy-alert-text"
					>{{ loc(state.text, state.textReplacements) }}</TextXs>
				</span>
				<UiButton
					v-if="actionLabel"
					class="disk-destination-picker-verdict-card__action"
					:dataset="ACTION_DATASET"
					:text="loc(actionLabel)"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.MEDIUM"
					@click="handleAction"
				/>
			</span>
		</Alert>
	`
	});

	const SCROLL_EDGE_THRESHOLD = 1;
	function isScrollContainer(element) {
		return element.dataset.scrollContainer !== undefined;
	}
	function resolveWheelTarget(target) {
		if (target instanceof HTMLElement) {
			return target;
		}
		if (target instanceof Node && target.parentElement instanceof HTMLElement) {
			return target.parentElement;
		}
		return null;
	}
	function hasRoomToScroll(element, deltaY) {
		const maxScrollTop = Math.max(0, element.scrollHeight - element.clientHeight);
		return deltaY < 0 ? element.scrollTop > SCROLL_EDGE_THRESHOLD : element.scrollTop < maxScrollTop - SCROLL_EDGE_THRESHOLD;
	}
	function preventWheelScrollChaining(event) {
		const boundary = event.currentTarget;
		if (!(boundary instanceof HTMLElement) || event.deltaY === 0 || event.ctrlKey) {
			return;
		}
		let current = resolveWheelTarget(event.target);
		while (current) {
			const scrollable = isScrollContainer(current) && current.scrollHeight > current.clientHeight;
			if (scrollable && hasRoomToScroll(current, event.deltaY)) {
				return;
			}
			if (current === boundary) {
				break;
			}
			current = current.parentElement;
		}
		event.preventDefault();
	}

	const DISKS_CHEVRON_SIZE = 16;
	const SPINNER_SELECTOR = '[data-testid="disk-move-copy-submit-spinner-area"]';
	const TABBABLE_ROW_SELECTOR = '[data-testid="disk-move-copy-folder-tree"] [role="treeitem"][tabindex="0"]';
	const SUBMIT_SELECTOR = '[data-testid="disk-move-copy-submit-btn"]';
	const CANCEL_SELECTOR = '[data-testid="disk-move-copy-cancel-btn"]';
	const CREATE_FOLDER_SELECTOR = '[data-testid="disk-move-copy-create-folder-btn"]';
	const NAV_SEARCH_SELECTOR = '[data-testid="disk-move-copy-nav-search-btn"]';
	const DISKS_SELECTOR = '[data-testid="disk-move-copy-picker-disks-btn"]';
	let appInstanceCount = 0;
	const App = ui_vue3.defineComponent({
		name: 'DiskDestinationPickerApp',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Breadcrumbs,
			CreateFolderButton,
			FolderTree,
			LoadingSkeleton,
			NameConflictDialog,
			ObjectGlyph,
			PickerFooter,
			PickerLayout,
			StorageSidebar,
			SubmitSpinner,
			TextLg: ui_system_typography_vue.TextLg,
			TextSm: ui_system_typography_vue.TextSm,
			VerdictCard
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				DISKS_CHEVRON_SIZE
			};
		},
		data() {
			appInstanceCount += 1;
			return {
				navExpanded: false,
				navId: `disk-destination-picker-nav-${appInstanceCount}`,
				treeView: null,
				focusState: {
					transitions: 0,
					draftCreatedFolderId: null,
					draftEpoch: null,
					pendingTreeFocus: false,
					pendingOpeningFocus: true
				}
			};
		},
		computed: {
			storageName() {
				return useStorageStore().selectedStorage?.name ?? '';
			},
			connectionErrorIllustrationClass() {
				return ['ui-illustration', `--${ui_system_illustration_vue.IllustrationName.CONNECTION_ERROR}`];
			},
			initialized() {
				return useSessionStore().initialized;
			},
			started() {
				return useSessionStore().isStarted;
			},
			objectName() {
				return useSessionStore().objectName;
			},
			objectIsFolder() {
				return useSessionStore().objectIsFolder;
			},
			selectionTitle() {
				const session = useSessionStore();
				if (!session.isGroup) {
					return '';
				}
				const count = session.objectIds.length;
				return main_core.Loc.getMessagePlural('DISK_DESTINATION_PICKER_HEADER_SELECTION', count, {
					'#COUNT#': String(count)
				}) ?? '';
			},
			creatingFolder() {
				return useFolderTreeStore().draft !== null;
			},
			submitting() {
				return useSessionStore().submitting;
			},
			operationErrorCode() {
				return useSessionStore().operationError;
			},
			conflictPending() {
				return useSessionStore().conflictPending;
			},
			selectedStorageId() {
				return useStorageStore().selectedStorageId;
			},
			treeOutOfTabOrder() {
				return !this.submitting && this.treeView === 'rootLoading';
			}
		},
		watch: {
			started(value) {
				if (value) {
					void loadStorages();
				}
			},
			creatingFolder(value) {
				const tree = useFolderTreeStore();
				if (value) {
					this.focusState.draftCreatedFolderId = tree.createdFolderId;
					this.focusState.draftEpoch = tree.epoch;
					this.runTransition(() => {});
					return;
				}
				const rememberedId = this.focusState.draftCreatedFolderId;
				const rememberedEpoch = this.focusState.draftEpoch;
				this.runTransition(() => {
					if (tree.epoch !== rememberedEpoch || !this.isFocusStranded()) {
						return;
					}
					const createdId = tree.createdFolderId;
					if (createdId !== null && createdId !== rememberedId) {
						const folderTree = this.$refs.folderTree;
						folderTree?.focusRow(createdId);
						return;
					}
					this.focusFirst([CREATE_FOLDER_SELECTOR]);
				});
			},
			submitting(value) {
				if (value) {
					this.focusState.pendingTreeFocus = false;
				}
				this.runTransition(() => {
					if (!this.isFocusStranded() || !value && this.conflictPending) {
						return;
					}
					if (value) {
						this.focusChain();
						return;
					}
					this.focusTree();
				});
			},
			conflictPending() {
				this.runTransition(() => {});
			},
			navExpanded(value) {
				this.runTransition(() => {
					if (value || !this.isFocusStranded()) {
						return;
					}
					const search = this.$el.querySelector(NAV_SEARCH_SELECTOR);
					if (search !== null && ui_a11y.InteractivityChecker.isFocusable(search)) {
						ui_a11y.FocusNavigator.focusTarget(search);
						return;
					}
					this.focusFirst([DISKS_SELECTOR]);
				});
			},
			selectedStorageId() {
				this.focusState.pendingTreeFocus = false;
			}
		},
		mounted() {
			main_core.Event.bind(this.$el, ui_a11y.RESTORE_FOCUS_EVENT, this.handleRestoreFocus);
		},
		beforeUnmount() {
			main_core.Event.unbind(this.$el, ui_a11y.RESTORE_FOCUS_EVENT, this.handleRestoreFocus);
		},
		methods: {
			getStoragePickerTitle() {
				const code = 'DISK_DESTINATION_PICKER_STORAGES';
				const settings = main_core.Extension.getSettings('disk.destination-picker.internal');
				const filesTitle = settings.get('filesTerminologyEnabled', false) ? main_core.Loc.getMessage(`${code}_FILES`) : null;
				return filesTitle ?? main_core.Loc.getMessage(code) ?? '';
			},
			isFocusStranded() {
				if (ui_a11y.FocusNavigator.isFocusLost()) {
					return true;
				}
				const active = document.activeElement;
				if (!ui_a11y.InteractivityChecker.isFocusable(active)) {
					return true;
				}
				return active.contains(this.$el);
			},
			focusChain() {
				const selectors = [TABBABLE_ROW_SELECTOR, SUBMIT_SELECTOR, CANCEL_SELECTOR];
				if (this.submitting) {
					selectors.unshift(SPINNER_SELECTOR);
				}
				return this.focusFirst(selectors);
			},
			focusRoot() {
				return ui_a11y.FocusNavigator.focusContainer(this.$el);
			},
			focusTree() {
				const folderTree = this.$refs.folderTree;
				if (folderTree?.view === 'rootLoading') {
					this.focusState.pendingTreeFocus = true;
					this.focusRoot();
					return;
				}
				this.focusChain();
			},
			handleTreeViewChange(view) {
				if (!this.focusState.pendingTreeFocus || view === 'rootLoading') {
					return;
				}
				this.focusState.pendingTreeFocus = false;
				void this.$nextTick(() => {
					if (!this.isFocusStranded()) {
						return;
					}
					if (view === 'rows') {
						this.focusChain();
						return;
					}
					this.focusFirst([SUBMIT_SELECTOR, CANCEL_SELECTOR]);
				});
			},
			handleTreeState(state) {
				this.treeView = state.view;
				if (!this.focusState.pendingOpeningFocus) {
					return;
				}
				if (state.tabbableFolderId !== null || state.view === 'rows') {
					void this.$nextTick(() => this.settleOpeningFocus());
				}
			},
			settleOpeningFocus() {
				if (!this.focusState.pendingOpeningFocus) {
					return;
				}
				const row = this.$el.querySelector(TABBABLE_ROW_SELECTOR);
				if (row === null) {
					return;
				}
				this.focusState.pendingOpeningFocus = false;
				if (this.isFocusStranded()) {
					ui_a11y.FocusNavigator.focusTarget(row);
				}
			},
			focusFirst(selectors) {
				for (const selector of selectors) {
					const target = this.$el.querySelector(selector);
					if (target !== null && !target.disabled) {
						return ui_a11y.FocusNavigator.focusTarget(target);
					}
				}
				return null;
			},
			openTransition() {
				this.focusState.transitions += 1;
			},
			closeTransition() {
				this.focusState.transitions = Math.max(0, this.focusState.transitions - 1);
			},
			runTransition(settle) {
				this.openTransition();
				void this.$nextTick(() => {
					this.closeTransition();
					settle();
				});
			},
			handleRestoreFocus(event) {
				if (this.focusState.transitions > 0) {
					event.preventDefault();
				}
			},
			handleCreateFolder() {
				void startFolderCreation();
			},
			handleBoundaryWheel(event) {
				preventWheelScrollChaining(event);
			},
			handleClose() {
				useSessionStore().callbacks?.requestCancel();
			},
			handleSubmit() {
				void submitOperation(NameConflictPolicy.Report);
			},
			handleKeepBoth() {
				useSessionStore().dismissNameConflict();
				void submitOperation(NameConflictPolicy.KeepBoth);
				void this.$nextTick(() => this.focusChain());
			},
			handleConflictCancel() {
				useSessionStore().dismissNameConflict();
				void this.$nextTick(() => this.focusChain());
			}
		},
		template: `
		<div class="disk-destination-picker__root" @wheel="handleBoundaryWheel">
			<div
				class="disk-destination-picker__illustration-preload"
				:class="connectionErrorIllustrationClass"
				aria-hidden="true"
			></div>
			<LoadingSkeleton v-if="!initialized" @cancel="handleClose"/>
			<PickerLayout
				v-else
				:nav-expanded="navExpanded"
				:nav-id="navId"
				:tree-out-of-tab-order="treeOutOfTabOrder"
			>
				<template #header>
					<div v-if="selectionTitle" class="disk-destination-picker__header-object">
						<TextLg
							accent
							wrap="truncate"
							data-testid="disk-move-copy-picker-header-selection"
						>{{ selectionTitle }}</TextLg>
					</div>
					<div v-else-if="objectName" class="disk-destination-picker__header-object">
						<ObjectGlyph
							v-if="objectIsFolder !== null"
							class="disk-destination-picker__header-glyph"
							data-testid="disk-move-copy-picker-header-item-glyph"
							:name="objectName"
							:is-folder="objectIsFolder"
						/>
						<TextLg
							accent
							wrap="truncate"
							data-testid="disk-move-copy-picker-header-item-name"
						>{{ objectName }}</TextLg>
					</div>
					<button
						type="button"
						class="disk-destination-picker__disks"
						data-testid="disk-move-copy-picker-disks-btn"
						:aria-expanded="navExpanded ? 'true' : 'false'"
						:aria-controls="navId"
						@click="navExpanded = !navExpanded"
					>
						<TextSm
							class="disk-destination-picker__disks-name"
							wrap="truncate"
						>{{ storageName || getStoragePickerTitle() }}</TextSm>
						<BIcon
							:name="Outline.CHEVRON_DOWN_M"
							:size="DISKS_CHEVRON_SIZE"
							color="var(--ui-color-base-4)"
						/>
					</button>
				</template>
				<template #sidebar>
					<StorageSidebar
						:expanded="navExpanded"
						:nav-id="navId"
						@expand="navExpanded = true"
						@collapse="navExpanded = false"
					/>
				</template>
				<template #breadcrumbs>
					<Breadcrumbs/>
				</template>
				<template #breadcrumbsActions>
					<CreateFolderButton @create-folder="handleCreateFolder"/>
				</template>
				<template #tree>
					<SubmitSpinner v-if="submitting"/>
					<FolderTree
							v-else
							ref="folderTree"
							@view-change="handleTreeViewChange"
							@tree-state="handleTreeState"
						/>
				</template>
				<template #alert>
					<div role="status" data-testid="disk-move-copy-alert-live-region">
						<VerdictCard
							v-if="!creatingFolder"
							:operation-error-code="operationErrorCode"
							@retry="handleSubmit"
						/>
					</div>
				</template>
				<template #footer>
					<PickerFooter @cancel="handleClose" @submit="handleSubmit"/>
				</template>
			</PickerLayout>
			<NameConflictDialog
				v-if="conflictPending"
				@keep-both="handleKeepBoth"
				@cancel="handleConflictCancel"
			/>
		</div>
	`
	});

	const locMixin = {
		methods: {
			loc(name, replacements) {
				return main_core.Loc.getMessage(name, replacements) ?? '';
			}
		}
	};
	function keepHostPinia(run) {
		const hostPinia = ui_vue3_pinia.getActivePinia();
		try {
			run();
		} finally {
			if (ui_vue3_pinia.getActivePinia() !== hostPinia) {
				ui_vue3_pinia.setActivePinia(hostPinia);
			}
		}
	}
	function mountDestinationPickerApp(container, props = {}) {
		const hostPinia = ui_vue3_pinia.getActivePinia();
		const app = ui_vue3.BitrixVue.createApp(App);
		const pinia = ui_vue3_pinia.createPinia();
		app.use(pinia);
		ui_vue3_pinia.setActivePinia(pinia);
		app.mixin(locMixin);
		const session = useSessionStore(pinia);
		if (props.initialized === true) {
			session.markInitialized();
		}
		app.mount(container);
		return {
			start(options) {
				keepHostPinia(() => session.start(options));
			},
			notifyClosing() {
				keepHostPinia(() => session.clearCallbacks());
			},
			unmount() {
				keepHostPinia(() => session.clearCallbacks());
				resetLevelPendingTimers();
				resetPrefetchState();
				app.unmount();
				ui_vue3_pinia.disposePinia(pinia);
				if (ui_vue3_pinia.getActivePinia() === pinia) {
					ui_vue3_pinia.setActivePinia(hostPinia);
				}
			}
		};
	}

	exports.mountDestinationPickerApp = mountDestinationPickerApp;

})(this.BX.Disk.DestinationPickerInternal = this.BX.Disk.DestinationPickerInternal || {}, window, window, window, BX, BX.Vue3, BX.Vue3.Pinia, BX.UI.Accessibility, BX.UI.IconSet, BX.UI.System.Illustration.Vue, BX.UI.System.Typography.Vue, BX.UI.System.Menu, BX.Vue3.Components, BX.UI.System.Skeleton.Vue, BX.UI.IconSet.Api.Disk, BX.UI.System.Input.Vue, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.UI.Vue3.Components, BX.UI.Vue3.Components, BX, BX.UI.System.Alert, BX.UI.System.Alert.Vue);
//# sourceMappingURL=internal.bundle.js.map
