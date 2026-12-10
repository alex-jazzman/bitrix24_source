/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, main_sidepanel, ui_designTokens, ui_designTokens_air, ui_iconSet_outline, note_ui_themeContext, main_popup, ui_buttons, ui_hint, ui_notification, ui_system_dialog, ui_vue3, ui_vue3_mixins_locMixin, ui_vue3_pinia, note_ui_notify, main_core_events, note_analytics, note_client, ui_system_typography_vue, ui_vue3_components_button, ui_a11y, ui_system_checkbox, ui_entitySelector, ui_system_input_vue, ui_iconSet_api_vue) {
	'use strict';

	const GrantLevel = Object.freeze({
		View: 'view',
		Edit: 'edit',
		Manage: 'manage',
		Moderate: 'moderate'
	});
	const POLICY_LEVEL_NONE = 'none';
	const GrantScope = Object.freeze({
		Document: 'document',
		Subtree: 'subtree'
	});
	const SUBTREE_CAPABLE_LEVELS = [GrantLevel.View, GrantLevel.Edit];
	const EntityType = Object.freeze({
		User: 'user',
		Department: 'department',
		Project: 'project',
		MetaUser: 'meta-user'
	});
	const META_USER_ALL_USERS = 'all-users';
	const ALL_USERS_SUBJECT_CODE = '*';
	const PermissionsKind = Object.freeze({
		Collection: 'collection',
		Document: 'document'
	});
	const PermissionsMode = Object.freeze({
		Create: 'create',
		Edit: 'edit'
	});
	const GRANT_LEVELS = [GrantLevel.Moderate, GrantLevel.Manage, GrantLevel.Edit, GrantLevel.View];
	const SECTION_LAYOUT = Object.freeze({
		[PermissionsKind.Collection]: Object.freeze([Object.freeze({
			level: GrantLevel.Moderate,
			required: true
		}), Object.freeze({
			level: GrantLevel.Manage,
			required: false
		}), Object.freeze({
			level: GrantLevel.View,
			required: false
		})]),
		[PermissionsKind.Document]: Object.freeze([Object.freeze({
			level: GrantLevel.Edit,
			required: false
		}), Object.freeze({
			level: GrantLevel.View,
			required: false
		})])
	});
	Object.freeze({
		[EntityType.User]: 'o-person',
		[EntityType.Department]: 'o-department',
		[EntityType.Project]: 'o-group',
		[EntityType.MetaUser]: 'o-globe-extranet'
	});
	const PermissionsTab = Object.freeze({
		Members: 'members',
		Public: 'public'
	});
	const PERMISSIONS_TAB_ID = Object.freeze({
		[PermissionsTab.Members]: 'note-permissions-tab-members',
		[PermissionsTab.Public]: 'note-permissions-tab-public'
	});
	const PERMISSIONS_PANEL_ID = Object.freeze({
		[PermissionsTab.Members]: 'note-permissions-panel-members',
		[PermissionsTab.Public]: 'note-permissions-panel-public'
	});

	function createDeferredWrite(delay, write) {
		let timer = null;
		function stop() {
			if (timer === null) {
				return false;
			}
			clearTimeout(timer);
			timer = null;
			return true;
		}
		return {
			schedule(ownDelay) {
				stop();
				timer = setTimeout(() => {
					timer = null;
					void write();
				}, ownDelay ?? delay);
			},
			async flush() {
				if (!stop()) {
					return;
				}
				await write();
			},
			cancel() {
				stop();
			}
		};
	}

	const pending = new WeakMap();
	function inTurn(holder, operation) {
		const previous = pending.get(holder);
		const result = previous === undefined ? operation() : previous.then(operation, operation);
		const settled = result.then(() => null, () => null);
		pending.set(holder, settled);
		void settled.then(() => {
			if (pending.get(holder) === settled) {
				pending.delete(holder);
			}
		});
		return result;
	}

	const WriteState = Object.freeze({
		Idle: 'idle',
		Writing: 'writing',
		Saved: 'saved',
		Failed: 'failed'
	});

	function createEmptyGrants$1() {
		return Object.fromEntries(GRANT_LEVELS.map(level => [level, {}]));
	}
	function signGrants(byLevel) {
		return GRANT_LEVELS.flatMap(level => Object.values(byLevel?.[level] ?? {}).map(member => `${level}:${member.subjectCode}:${member.scope}`).sort()).join('|');
	}
	function cloneGrants(byLevel) {
		return Object.fromEntries(GRANT_LEVELS.map(level => [level, Object.fromEntries(Object.entries(byLevel?.[level] ?? {}).map(([code, member]) => [code, {
			...member
		}]))]));
	}
	function hasSubtreeGrant(byLevel) {
		return GRANT_LEVELS.some(level => Object.values(byLevel?.[level] ?? {}).some(member => member.scope === GrantScope.Subtree));
	}
	function getMessage$2(code) {
		return main_core.Loc.getMessage(code) || '';
	}
	function getLevelTitle(level) {
		if (level === GrantLevel.Moderate) {
			return getMessage$2('NOTE_PERMISSIONS_POPUP_LEVEL_MODERATE');
		}
		if (level === GrantLevel.View) {
			return getMessage$2('NOTE_PERMISSIONS_POPUP_LEVEL_VIEW');
		}
		return getMessage$2('NOTE_PERMISSIONS_POPUP_LEVEL_EDIT');
	}
	function getLevelHint(level, kind) {
		const suffix = kind === PermissionsKind.Document ? '_DOCUMENT' : '';
		return getMessage$2(`NOTE_PERMISSIONS_POPUP_HINT_${level.toUpperCase()}${suffix}`);
	}
	const useNotePermissionsStore = ui_vue3_pinia.defineStore('notePermissions', {
		state: () => ({
			kind: PermissionsKind.Collection,
			mode: PermissionsMode.Edit,
			targetId: null,
			name: '',
			initialName: '',
			byLevel: createEmptyGrants$1(),
			inheritedByLevel: createEmptyGrants$1(),
			subtreeScopeEnabled: false,
			initialSignature: signGrants(createEmptyGrants$1()),
			confirmed: {
				byLevel: createEmptyGrants$1(),
				name: '',
				subtreeScopeEnabled: false
			},
			isLoading: false,
			error: null,
			writeState: WriteState.Idle,
			writeError: null
		}),
		getters: {
			sections: state => SECTION_LAYOUT[state.kind].map(section => ({
				level: section.level,
				title: getLevelTitle(section.level),
				hintText: getLevelHint(section.level, state.kind),
				required: section.required
			})),
			isValid: state => {
				if (state.kind === PermissionsKind.Collection && state.name.trim() === '') {
					return false;
				}
				return SECTION_LAYOUT[state.kind].every(section => !section.required || Object.keys(state.byLevel[section.level] ?? {}).length > 0);
			},
			isDirty: state => state.name.trim() !== state.initialName.trim() || signGrants(state.byLevel) !== state.initialSignature,
			hasExplicitMember: state => (level, subjectCode) => state.byLevel[level]?.[subjectCode] !== undefined,
			inheritedMembers: state => level => Object.values(state.inheritedByLevel[level] ?? {})
		},
		actions: {
			hydrate(model) {
				this.byLevel = model.byLevel;
				this.inheritedByLevel = model.inheritedByLevel;
				this.subtreeScopeEnabled = hasSubtreeGrant(model.byLevel);
				this.initialName = this.name;
				this.initialSignature = signGrants(model.byLevel);
				this.confirmed = {
					byLevel: cloneGrants(this.byLevel),
					name: this.name,
					subtreeScopeEnabled: this.subtreeScopeEnabled
				};
				this.error = null;
			},
			confirmGrants(byLevel) {
				this.confirmed.byLevel = cloneGrants(byLevel);
				this.confirmed.subtreeScopeEnabled = hasSubtreeGrant(byLevel);
				this.initialSignature = signGrants(byLevel);
			},
			confirmName(name) {
				this.confirmed.name = name;
				this.initialName = name;
			},
			beginWrite() {
				this.writeState = WriteState.Writing;
				this.writeError = null;
			},
			commitWrite() {
				this.writeState = WriteState.Saved;
				this.writeError = null;
			},
			rollbackWrite(snapshot, message) {
				if (snapshot !== null) {
					this.byLevel = cloneGrants(snapshot.byLevel);
					this.name = snapshot.name;
					this.subtreeScopeEnabled = snapshot.subtreeScopeEnabled;
				}
				this.writeState = WriteState.Failed;
				this.writeError = message;
			},
			setName(name) {
				this.name = String(name ?? '');
			},
			moveMemberToLevel(level, member) {
				for (const other of GRANT_LEVELS) {
					if (other !== level) {
						delete this.byLevel[other][member.subjectCode];
					}
				}
				this.byLevel[level][member.subjectCode] = member;
			},
			removeMember(level, subjectCode) {
				delete this.byLevel[level][subjectCode];
			},
			setSubtreeScope(enabled) {
				this.subtreeScopeEnabled = enabled === true;
				const scope = this.subtreeScopeEnabled ? GrantScope.Subtree : GrantScope.Document;
				for (const level of GRANT_LEVELS) {
					for (const member of Object.values(this.byLevel[level] ?? {})) {
						member.scope = scope;
					}
				}
			}
		}
	});

	const USER_CODE = /^U(\d+)$/;
	const DEPARTMENT_CODE = /^DR(\d+)$/;
	const PROJECT_CODE = /^SG(\d+)(?:_[AEK])?$/;
	const STRUCTURE_NODE_ENTITY = 'structure-node';
	function decodeSubjectCode(subjectCode) {
		const normalized = String(subjectCode ?? '').trim();
		if (normalized === ALL_USERS_SUBJECT_CODE) {
			return {
				entityId: EntityType.MetaUser,
				entityItemId: META_USER_ALL_USERS
			};
		}
		const user = USER_CODE.exec(normalized);
		if (user) {
			return {
				entityId: EntityType.User,
				entityItemId: user[1]
			};
		}
		const department = DEPARTMENT_CODE.exec(normalized);
		if (department) {
			return {
				entityId: EntityType.Department,
				entityItemId: department[1]
			};
		}
		const project = PROJECT_CODE.exec(normalized);
		if (project) {
			return {
				entityId: EntityType.Project,
				entityItemId: project[1]
			};
		}
		return null;
	}
	function encodeSubjectCode(entityId, entityItemId) {
		const id = String(entityItemId ?? '').trim();
		if (id === '') {
			return '';
		}
		const type = String(entityId ?? '');
		if (type === EntityType.MetaUser && id === META_USER_ALL_USERS) {
			return ALL_USERS_SUBJECT_CODE;
		}
		switch (type) {
			case EntityType.User:
				return `U${id}`;
			case EntityType.Department:
			case STRUCTURE_NODE_ENTITY:
				return `DR${id}`;
			case EntityType.Project:
				return `SG${id}_K`;
			default:
				return '';
		}
	}
	function normalizeSubjectCode(subjectCode) {
		const trimmed = String(subjectCode ?? '').trim();
		const decoded = decodeSubjectCode(trimmed);
		if (!decoded) {
			return trimmed;
		}
		return encodeSubjectCode(decoded.entityId, decoded.entityItemId) || trimmed;
	}

	function createEmptyGrants() {
		return Object.fromEntries(GRANT_LEVELS.map(level => [level, {}]));
	}
	function normalizeLevel(level) {
		const value = String(level ?? '').toLowerCase().trim();
		return GRANT_LEVELS.includes(value) ? value : null;
	}
	function normalizeScope(scope) {
		return String(scope ?? '').toLowerCase().trim() === GrantScope.Subtree ? GrantScope.Subtree : GrantScope.Document;
	}
	function buildMember(row, subjectCode, wireCode, scope) {
		const decoded = decodeSubjectCode(subjectCode);
		const inherited = row.inherited === true;
		return {
			subjectCode,
			wireCodes: [wireCode],
			title: String(row.name ?? '') || subjectCode,
			entityId: decoded?.entityId ?? '',
			entityItemId: decoded?.entityItemId ?? '',
			scope,
			inherited,
			sourceDocumentId: inherited ? Number(row.sourceDocumentId) || null : null,
			sourceDocumentTitle: inherited ? String(row.sourceDocumentTitle ?? '') : ''
		};
	}
	function buildAllUsersMember() {
		return {
			subjectCode: ALL_USERS_SUBJECT_CODE,
			wireCodes: [ALL_USERS_SUBJECT_CODE],
			title: main_core.Loc.getMessage('NOTE_PERMISSIONS_POPUP_ALL_EMPLOYEES') || '',
			entityId: EntityType.MetaUser,
			entityItemId: META_USER_ALL_USERS,
			scope: GrantScope.Document,
			inherited: false,
			sourceDocumentId: null,
			sourceDocumentTitle: ''
		};
	}
	function mapDtoToModel(dto) {
		const byLevel = createEmptyGrants();
		const inheritedByLevel = createEmptyGrants();
		const rows = Array.isArray(dto?.permissions) ? dto.permissions : [];
		for (const row of rows) {
			const wireCode = String(row?.subjectCode ?? '').trim();
			const subjectCode = normalizeSubjectCode(wireCode);
			if (subjectCode === '' || subjectCode === ALL_USERS_SUBJECT_CODE) {
				continue;
			}
			const level = normalizeLevel(row?.level);
			if (!level) {
				continue;
			}
			const target = row?.inherited === true ? inheritedByLevel : byLevel;
			const known = target[level][subjectCode];
			if (known) {
				if (!known.wireCodes.includes(wireCode)) {
					known.wireCodes.push(wireCode);
				}
				continue;
			}
			const scope = row?.inherited === true ? GrantScope.Document : normalizeScope(row?.scope);
			target[level][subjectCode] = buildMember(row, subjectCode, wireCode, scope);
		}
		const policyLevel = normalizeLevel(dto?.policyLevel);
		if (policyLevel) {
			byLevel[policyLevel][ALL_USERS_SUBJECT_CODE] = buildAllUsersMember();
		}
		return {
			byLevel,
			inheritedByLevel
		};
	}
	function wireCodesOf(member) {
		return (member.wireCodes?.length ?? 0) > 0 ? member.wireCodes : [member.subjectCode];
	}
	function mapCollectionModelToDto(byLevel) {
		const permissions = [];
		let policyLevel = POLICY_LEVEL_NONE;
		for (const level of GRANT_LEVELS) {
			for (const member of Object.values(byLevel?.[level] ?? {})) {
				if (member.subjectCode === ALL_USERS_SUBJECT_CODE) {
					policyLevel = level;
					continue;
				}
				for (const subjectCode of wireCodesOf(member)) {
					permissions.push({
						subjectCode,
						level
					});
				}
			}
		}
		return {
			policyLevel,
			permissions
		};
	}
	function mapDocumentModelToDto(byLevel) {
		const permissions = [];
		for (const level of GRANT_LEVELS) {
			for (const member of Object.values(byLevel?.[level] ?? {})) {
				if (member.subjectCode === ALL_USERS_SUBJECT_CODE) {
					continue;
				}
				const scope = member.scope === GrantScope.Subtree && SUBTREE_CAPABLE_LEVELS.includes(level) ? GrantScope.Subtree : GrantScope.Document;
				for (const subjectCode of wireCodesOf(member)) {
					permissions.push({
						subjectCode,
						level,
						scope
					});
				}
			}
		}
		return {
			permissions
		};
	}
	function mapModelToDto(kind, byLevel) {
		return kind === PermissionsKind.Collection ? mapCollectionModelToDto(byLevel) : mapDocumentModelToDto(byLevel);
	}
	function mapCollectionDtoToModel(dto, fallbackName) {
		const id = Number(dto?.id ?? 0);
		if (!id) {
			return null;
		}
		return {
			id,
			name: String(dto?.name ?? '') || fallbackName,
			position: Number(dto?.position ?? 0)
		};
	}

	const ACTION = Object.freeze({
		CollectionLoad: 'note.infrastructure.CollectionController.getPermissions',
		CollectionSave: 'note.infrastructure.CollectionController.savePermissions',
		CollectionCreate: 'note.infrastructure.CollectionController.create',
		CollectionUpdate: 'note.infrastructure.CollectionController.update',
		CollectionDelete: 'note.infrastructure.CollectionController.delete',
		DocumentLoad: 'note.infrastructure.DocumentController.getPermissions',
		DocumentSave: 'note.infrastructure.DocumentController.savePermissions'
	});
	function toError(error) {
		return error instanceof Error ? error : new Error(String(error));
	}
	class PermissionsService {
		static async load(kind, targetId) {
			const action = kind === PermissionsKind.Collection ? ACTION.CollectionLoad : ACTION.DocumentLoad;
			try {
				const dto = await note_client.getNoteClient().run(action, {
					id: targetId
				});
				return [null, mapDtoToModel(dto ?? {})];
			} catch (error) {
				return [toError(error), null];
			}
		}
		static async save(kind, targetId, byLevel) {
			const action = kind === PermissionsKind.Collection ? ACTION.CollectionSave : ACTION.DocumentSave;
			try {
				await note_client.getNoteClient().run(action, {
					id: targetId,
					...mapModelToDto(kind, byLevel)
				});
				return [null, true];
			} catch (error) {
				return [toError(error), null];
			}
		}
		static async create(name, position = 0) {
			try {
				const dto = await note_client.getNoteClient().run(ACTION.CollectionCreate, {
					name,
					position
				});
				const collection = mapCollectionDtoToModel(dto, name);
				if (!collection) {
					return [new Error('note.permissions: collection create returned no id'), null];
				}
				return [null, collection];
			} catch (error) {
				return [toError(error), null];
			}
		}
		static async update(collectionId, name) {
			try {
				await note_client.getNoteClient().run(ACTION.CollectionUpdate, {
					id: collectionId,
					name
				});
				return [null, true];
			} catch (error) {
				return [toError(error), null];
			}
		}
		static async delete(collectionId) {
			try {
				await note_client.getNoteClient().run(ACTION.CollectionDelete, {
					id: collectionId
				});
				return [null, true];
			} catch (error) {
				return [toError(error), null];
			}
		}
	}

	const EVENT_COLLECTION_RENAMED = 'Note:collectionRenamed';
	function reportOutcome(kind, success) {
		if (kind === PermissionsKind.Document) {
			note_analytics.NoteAnalytics.documentAccessChanged(success);
			return;
		}
		note_analytics.NoteAnalytics.collectionAccessChanged(success);
	}
	class SavePermissions {
		static async execute() {
			const store = useNotePermissionsStore();
			const targetId = Number(store.targetId);
			if (!targetId) {
				return [new Error('note.permissions: nothing to save without a target'), null];
			}
			const byLevel = store.byLevel;
			const [saveError] = await PermissionsService.save(store.kind, targetId, byLevel);
			if (saveError) {
				reportOutcome(store.kind, false);
				return [saveError, null];
			}
			store.confirmGrants(byLevel);
			const name = store.name.trim();
			const renamed = store.kind === PermissionsKind.Collection && name !== '' && name !== store.initialName.trim();
			if (renamed) {
				const [renameError] = await PermissionsService.update(targetId, name);
				if (renameError) {
					reportOutcome(store.kind, false);
					return [renameError, null];
				}
				store.confirmName(name);
				main_core_events.EventEmitter.emit(EVENT_COLLECTION_RENAMED, new main_core_events.BaseEvent({
					data: {
						id: targetId,
						name
					}
				}));
			}
			reportOutcome(store.kind, true);
			return [null, true];
		}
	}

	const NOTIFICATION_HIDE_DELAY$1 = 3000;
	const PERMISSIONS_WRITE_DELAY = 800;
	const FIELD_WRITE_DELAY = 400;
	let deferred = null;
	let holder = null;
	function getMessage$1(code) {
		return main_core.Loc.getMessage(code) || '';
	}
	function refuse(store, snapshot, message) {
		store.rollbackWrite(snapshot, message);
		note_ui_notify.notifyError({
			content: message,
			position: ui_notification.Position.TOP_RIGHT,
			autoHideDelay: NOTIFICATION_HIDE_DELAY$1
		});
	}
	function requirementOf(store) {
		if (store.kind === PermissionsKind.Collection && store.name.trim() === '') {
			return getMessage$1('NOTE_PERMISSIONS_POPUP_WRITE_NEEDS_NAME');
		}
		return getMessage$1('NOTE_PERMISSIONS_POPUP_WRITE_NEEDS_MODERATOR');
	}
	function writeBatch(store) {
		return inTurn(store, async () => {
			if (!store.isValid) {
				refuse(store, null, requirementOf(store));
				return;
			}
			store.beginWrite();
			const [error] = await SavePermissions.execute();
			if (error) {
				console.error('note.permissions: failed to write permissions', error);
				refuse(store, store.confirmed, getMessage$1('NOTE_PERMISSIONS_POPUP_WRITE_FAILED'));
				return;
			}
			store.commitWrite();
		});
	}
	class AutosavePermissions {
		static schedule(delay = PERMISSIONS_WRITE_DELAY) {
			const store = useNotePermissionsStore();
			if (store.mode === PermissionsMode.Create || !Number(store.targetId)) {
				return;
			}
			if (holder !== store) {
				deferred?.cancel();
				holder = store;
				deferred = createDeferredWrite(PERMISSIONS_WRITE_DELAY, () => writeBatch(store));
			}
			deferred?.schedule(delay);
		}
		static async flush() {
			await deferred?.flush();
		}
		static cancel() {
			deferred?.cancel();
			deferred = null;
			holder = null;
		}
	}

	function buildCreateStats(byLevel) {
		const countAt = level => Object.keys(byLevel?.[level] ?? {}).length;
		return {
			admin: countAt(GrantLevel.Moderate),
			reductorsCount: countAt(GrantLevel.Manage) + countAt(GrantLevel.Edit),
			viewersCount: countAt(GrantLevel.View),
			customCount: 0
		};
	}
	class CreateCollection {
		static async execute(options = {}) {
			const store = useNotePermissionsStore();
			const stats = buildCreateStats(store.byLevel);
			const [createError, collection] = await PermissionsService.create(store.name.trim());
			if (createError) {
				note_analytics.NoteAnalytics.collectionCreated(stats, false);
				return [createError, null];
			}
			const [saveError] = await PermissionsService.save(PermissionsKind.Collection, collection.id, store.byLevel);
			if (saveError) {
				const [rollbackError] = await PermissionsService.delete(collection.id);
				note_analytics.NoteAnalytics.collectionCreated(stats, false);
				if (rollbackError) {
					rollbackError.noteRollbackFailed = true;
					return [rollbackError, null];
				}
				return [saveError, null];
			}
			note_analytics.NoteAnalytics.collectionCreated(stats, true);
			options.onCreated?.(collection);
			return [null, collection];
		}
	}

	function buildNewCollectionModel() {
		const userId = Number(main_core.Loc.getMessage('USER_ID'));
		const permissions = Number.isInteger(userId) && userId > 0 ? [{
			subjectCode: `U${userId}`,
			level: GrantLevel.Moderate,
			name: ''
		}] : [];
		return mapDtoToModel({
			permissions,
			policyLevel: POLICY_LEVEL_NONE
		});
	}
	function getLoadErrorMessage(kind) {
		const code = kind === PermissionsKind.Document ? 'NOTE_PERMISSIONS_POPUP_LOAD_ERROR_DOCUMENT' : 'NOTE_PERMISSIONS_POPUP_LOAD_ERROR';
		return main_core.Loc.getMessage(code) || '';
	}
	class LoadPermissions {
		static async execute(kind, targetId, isAborted = () => false) {
			const store = useNotePermissionsStore();
			store.kind = kind;
			store.targetId = targetId;
			store.error = null;
			if (targetId === null) {
				const model = buildNewCollectionModel();
				store.hydrate(model);
				return [null, model];
			}
			store.isLoading = true;
			const [error, model] = await PermissionsService.load(kind, targetId);
			if (isAborted()) {
				return error ? [error, null] : [null, model];
			}
			store.isLoading = false;
			if (error) {
				store.error = getLoadErrorMessage(kind);
				return [error, null];
			}
			store.hydrate(model);
			return [null, model];
		}
	}

	function isMobileLayout() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile');
	}
	const MOBILE_DIALOG_HEIGHT = 280;
	const DESKTOP_DIALOG_HEIGHT = 420;
	const NotePermissionsLevelSection = ui_vue3.defineComponent({
		name: 'NotePermissionsLevelSection',
		components: {
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			level: {
				type: String,
				required: true
			},
			title: {
				type: String,
				default: ''
			},
			hintText: {
				type: String,
				default: ''
			},
			required: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				selector: null,
				scrollSyncHandler: null,
				syncing: false
			};
		},
		computed: {
			titleId() {
				return `note-permissions-section-title-${this.level}`;
			},
			requiredId() {
				return `note-permissions-section-required-${this.level}`;
			},
			hintId() {
				return `note-permissions-section-hint-${this.level}`;
			},
			groupLabelledBy() {
				return this.required ? `${this.titleId} ${this.requiredId}` : this.titleId;
			},
			...ui_vue3_pinia.mapState(useNotePermissionsStore, ['kind', 'targetId', 'byLevel', 'subtreeScopeEnabled', 'hasExplicitMember', 'inheritedMembers']),
			memberCodes() {
				return Object.keys(this.byLevel[this.level] ?? {});
			},
			selectorContext() {
				const base = this.kind === PermissionsKind.Document ? `NOTE_DOCUMENT_PERMISSIONS_${this.targetId}` : `NOTE_COLLECTION_PERMISSIONS_${this.targetId ?? 'NEW'}`;
				return `${base}_${this.level.toUpperCase()}`;
			}
		},
		watch: {
			memberCodes(next, previous) {
				for (const subjectCode of previous) {
					if (!next.includes(subjectCode)) {
						this.dropTag(subjectCode);
					}
				}
			}
		},
		mounted() {
			const selector = ui_vue3.markRaw(this.createSelector());
			this.selector = selector;
			note_ui_themeContext.NoteThemeContext.applyToTagSelectorOnce(selector);
			selector.renderTo(this.$refs.selector);
			for (const tag of selector.getTags() ?? []) {
				this.decorateInheritedTag(tag);
			}
			this.renderHint();
		},
		beforeUnmount() {
			this.unsubscribeScrollSync();
			this.selector?.getDialog()?.destroy();
			this.selector = null;
		},
		methods: {
			...ui_vue3_pinia.mapActions(useNotePermissionsStore, ['moveMemberToLevel', 'removeMember']),
			renderHint() {
				const hintText = this.hintText.trim();
				if (hintText === '') {
					return;
				}
				const hintNode = ui_hint.Hint.createNode(hintText);
				if (hintNode) {
					main_core.Dom.addClass(hintNode, 'note-permissions-popup__section-title-hint');
					main_core.Dom.attr(hintNode, 'aria-hidden', 'true');
					main_core.Dom.append(hintNode, this.$refs.title);
				}
			},
			createSelector() {
				const undeselectedItems = this.buildInheritedItems();
				const isMobile = isMobileLayout();
				const dialogOptions = {
					context: this.selectorContext,
					entities: this.buildEntities(),
					preselectedItems: [...this.buildExplicitItems(), ...undeselectedItems],
					undeselectedItems,
					height: isMobile ? MOBILE_DIALOG_HEIGHT : DESKTOP_DIALOG_HEIGHT,
					focusOnFirst: isMobile ? false : undefined,
					popupOptions: {
						className: `${note_ui_themeContext.NoteThemeContext.getDesignSystemContext()} note-permissions-tag-selector-popup`
					},
					autoHideHandler: isMobile ? this.keepOpenInsideSelector : undefined,
					events: {
						'Item:onSelect': event => this.handleItemSelect(event),
						'Item:onDeselect': event => this.handleItemDeselect(event),
						onShow: event => this.subscribeScrollSync(event?.getTarget?.()),
						onHide: () => this.unsubscribeScrollSync()
					}
				};
				const tagSelector = new ui_entitySelector.TagSelector({
					multiple: true,
					addButtonCaption: this.loc('NOTE_PERMISSIONS_POPUP_ADD'),
					dialogOptions: dialogOptions,
					events: {
						onAfterTagAdd: event => this.decorateInheritedTag(event?.getData?.()?.tag)
					}
				});
				if (isMobile) {
					tagSelector.focusTextBox = () => {};
				}
				return tagSelector;
			},
			keepOpenInsideSelector(event, dialog) {
				const container = dialog?.getTagSelector()?.getContainer();
				return !(container && event?.target instanceof Node && container.contains(event.target));
			},
			subscribeScrollSync(dialog) {
				this.unsubscribeScrollSync();
				this.scrollSyncHandler = scrollEvent => {
					const popup = dialog?.getPopup();
					const popupEl = popup?.getPopupContainer();
					if (popupEl && scrollEvent.target instanceof Node && popupEl.contains(scrollEvent.target)) {
						return;
					}
					popup?.adjustPosition({
						forceBindPosition: true
					});
				};
				main_core.Event.bind(document, 'scroll', this.scrollSyncHandler, {
					capture: true,
					passive: true
				});
			},
			unsubscribeScrollSync() {
				if (this.scrollSyncHandler) {
					main_core.Event.unbind(document, 'scroll', this.scrollSyncHandler, true);
					this.scrollSyncHandler = null;
				}
			},
			buildExplicitItems() {
				return Object.values(this.byLevel[this.level] ?? {}).filter(member => member.entityId !== '' && member.entityItemId !== '').map(member => [member.entityId, member.entityItemId]);
			},
			buildInheritedItems() {
				return this.inheritedMembers(this.level).filter(member => member.entityId !== '' && member.entityItemId !== '' && !this.hasExplicitMember(this.level, member.subjectCode)).map(member => [member.entityId, member.entityItemId]);
			},
			buildEntities() {
				const entities = [{
					id: 'user',
					options: {
						showInvitationFooter: false
					}
				}, {
					id: 'project',
					options: {
						createProjectLink: false
					}
				}, {
					id: 'department',
					options: {
						selectMode: 'usersAndDepartments',
						allowSelectRootDepartment: true
					}
				}];
				if (this.kind === PermissionsKind.Collection) {
					entities.push({
						id: EntityType.MetaUser,
						options: {
							[META_USER_ALL_USERS]: true
						}
					});
				}
				return entities;
			},
			handleItemSelect(event) {
				if (this.syncing) {
					return;
				}
				const item = event?.getData?.()?.item;
				const member = item ? this.itemToMember(item) : null;
				if (member?.subjectCode) {
					this.moveMemberToLevel(this.level, member);
					AutosavePermissions.schedule();
				}
			},
			handleItemDeselect(event) {
				if (this.syncing) {
					return;
				}
				const item = event?.getData?.()?.item;
				const subjectCode = item ? this.subjectCodeOf(item) : '';
				if (subjectCode === '') {
					return;
				}
				if (!this.hasExplicitMember(this.level, subjectCode)) {
					return;
				}
				this.removeMember(this.level, subjectCode);
				AutosavePermissions.schedule();
			},
			dropTag(subjectCode) {
				const selector = this.selector;
				const tag = selector?.getTags()?.find(candidate => this.subjectCodeOf(candidate) === subjectCode);
				if (!selector || !tag) {
					return;
				}
				this.syncing = true;
				try {
					selector.removeTag(tag, false);
				} finally {
					this.syncing = false;
				}
			},
			subjectCodeOf(item) {
				return encodeSubjectCode(String(item?.getEntityId?.() ?? ''), String(item?.getId?.() ?? ''));
			},
			itemToMember(item) {
				const entityId = String(item?.getEntityId?.() ?? '');
				const entityItemId = String(item?.getId?.() ?? '');
				const subjectCode = encodeSubjectCode(entityId, entityItemId);
				return {
					subjectCode,
					wireCodes: [subjectCode],
					title: String(item?.getTitle?.() ?? '') || subjectCode,
					entityId,
					entityItemId,
					scope: this.subtreeScopeEnabled ? GrantScope.Subtree : GrantScope.Document,
					inherited: false,
					sourceDocumentId: null,
					sourceDocumentTitle: ''
				};
			},
			inheritedHintText(member) {
				const sourceTitle = member.sourceDocumentTitle.trim();
				if (sourceTitle === '') {
					return this.loc('NOTE_PERMISSIONS_POPUP_INHERITED_HINT');
				}
				return this.loc('NOTE_PERMISSIONS_POPUP_INHERITED_HINT_FROM').replace('#DOCUMENT#', sourceTitle);
			},
			buildInheritedHint(member) {
				return main_core.Text.encode(this.inheritedHintText(member));
			},
			decorateInheritedTag(tag) {
				const container = tag?.getContainer?.();
				if (!container) {
					return;
				}
				const subjectCode = this.subjectCodeOf(tag);
				const member = this.inheritedMembers(this.level).find(candidate => candidate.subjectCode === subjectCode);
				if (!member || this.hasExplicitMember(this.level, subjectCode)) {
					return;
				}
				main_core.Dom.addClass(container, 'note-permissions-popup__inherited-tag');
				container.setAttribute('data-hint', this.buildInheritedHint(member));
				container.setAttribute('data-hint-no-icon', 'Y');
				ui_hint.Hint.initNode(container);
				this.explainInheritedTag(container, this.inheritedHintText(member));
			},
			explainInheritedTag(container, text) {
				if (container.querySelector('.note-permissions-visually-hidden')) {
					return;
				}
				const note = document.createElement('span');
				note.className = 'note-permissions-visually-hidden';
				note.textContent = text;
				main_core.Dom.append(note, container);
			}
		},
		template: `
		<div class="note-permissions-popup__section" :data-level="level">
			<div ref="title" class="note-permissions-popup__section-title">
				<TextSm :id="titleId" accent tag="span" className="note-permissions-popup__section-title-text">
					{{ title }}<span
						v-if="required"
						class="note-permissions-popup__section-title-required"
						aria-hidden="true"
					>*</span>
				</TextSm>
				<span
					v-if="required"
					:id="requiredId"
					class="note-permissions-visually-hidden"
				>{{ loc('NOTE_PERMISSIONS_POPUP_SECTION_REQUIRED') }}</span>
				<span
					v-if="hintText !== ''"
					:id="hintId"
					class="note-permissions-visually-hidden"
				>{{ hintText }}</span>
			</div>
			<div
				ref="selector"
				class="note-permissions-popup__selector"
				role="group"
				:aria-labelledby="groupLabelledBy"
				:aria-describedby="hintText !== '' ? hintId : null"
			></div>
		</div>
	`
	});

	const NotePermissionsMemberTab = ui_vue3.defineComponent({
		name: 'NotePermissionsMemberTab',
		components: {
			Checkbox: ui_system_checkbox.Vue.Checkbox,
			NotePermissionsLevelSection,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		setup() {
			return {
				CheckboxSize: ui_system_checkbox.CheckboxSize
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useNotePermissionsStore, ['kind', 'targetId', 'sections', 'subtreeScopeEnabled', 'isLoading', 'error']),
			hasScopeField() {
				return this.kind === PermissionsKind.Document;
			},
			scopeInputId() {
				return `note-permissions-scope-${this.targetId ?? 0}`;
			}
		},
		watch: {
			isLoading(value, previous) {
				if (previous && !value && this.error === null) {
					ui_a11y.LiveAnnouncer.announce(this.loc('NOTE_PERMISSIONS_POPUP_LOADED'));
				}
			}
		},
		methods: {
			...ui_vue3_pinia.mapActions(useNotePermissionsStore, ['setSubtreeScope']),
			changeScope(enabled) {
				this.setSubtreeScope(enabled);
				AutosavePermissions.schedule();
			}
		},
		template: `
		<div class="note-permissions-popup" :aria-busy="isLoading ? 'true' : null">
			<div v-if="hasScopeField" class="note-permissions-popup__scope">
				<Checkbox
					:id="scopeInputId"
					:modelValue="subtreeScopeEnabled"
					:size="CheckboxSize.Md"
					@update:modelValue="changeScope"
				/>
				<label class="note-permissions-popup__scope-text" :for="scopeInputId">
					<TextSm accent className="note-permissions-popup__scope-title">
						{{ loc('NOTE_PERMISSIONS_POPUP_SCOPE_TITLE') }}
					</TextSm>
					<TextXs className="note-permissions-popup__scope-hint">
						{{ loc('NOTE_PERMISSIONS_POPUP_SCOPE_HINT') }}
					</TextXs>
				</label>
			</div>

			<div
				v-if="isLoading || error"
				class="note-permissions-popup-loader"
				:class="{ '--error': error !== null }"
				role="status"
			>
				<div class="note-permissions-popup-loader__spinner"></div>
				<span v-if="isLoading" class="note-permissions-visually-hidden">
					{{ loc('NOTE_PERMISSIONS_POPUP_LOADING') }}
				</span>
			</div>
			<div v-else class="note-permissions-popup__sections">
				<NotePermissionsLevelSection
					v-for="section in sections"
					:key="section.level"
					:level="section.level"
					:title="section.title"
					:hintText="section.hintText"
					:required="section.required"
				/>
			</div>
		</div>
	`
	});

	const NAME_MAX_LENGTH = 255;
	const NotePermissionsNameField = ui_vue3.defineComponent({
		name: 'NotePermissionsNameField',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useNotePermissionsStore, ['name'])
		},
		mounted() {
			this.markNameInput();
		},
		methods: {
			...ui_vue3_pinia.mapActions(useNotePermissionsStore, ['setName']),
			changeName(name) {
				this.setName(name);
				AutosavePermissions.schedule(FIELD_WRITE_DELAY);
			},
			markNameInput() {
				const input = this.$refs.nameField?.querySelector('input');
				if (!input) {
					return;
				}
				main_core.Dom.addClass(input, 'note-permissions-popup__name-input');
				main_core.Dom.attr(input, 'aria-label', this.loc('NOTE_PERMISSIONS_POPUP_NAME_PLACEHOLDER'));
				input.maxLength = NAME_MAX_LENGTH;
				input.focus();
			}
		},
		template: `
		<div ref="nameField" class="note-permissions-popup__name">
			<BInput
				:modelValue="name"
				:design="InputDesign.Naked"
				:size="InputSize.Lg"
				:placeholder="loc('NOTE_PERMISSIONS_POPUP_NAME_PLACEHOLDER')"
				stretched
				@update:modelValue="changeName"
			/>
		</div>
	`
	});

	const TAB_ORDER = [PermissionsTab.Members, PermissionsTab.Public];
	const ARROW_STEP = Object.freeze({
		ArrowRight: 1,
		ArrowLeft: -1
	});
	const NotePermissionsTabBar = ui_vue3.defineComponent({
		name: 'NotePermissionsTabBar',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			activeTab: {
				type: String,
				required: true
			}
		},
		emits: ['update:activeTab'],
		setup() {
			return {
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline,
				PermissionsTab
			};
		},
		mounted() {
			this.applyTabSemantics();
		},
		updated() {
			this.applyTabSemantics();
		},
		methods: {
			styleOf(tab) {
				return this.activeTab === tab ? ui_vue3_components_button.AirButtonStyle.SELECTION : ui_vue3_components_button.AirButtonStyle.OUTLINE;
			},
			handleSelect(tab) {
				if (tab !== this.activeTab) {
					this.$emit('update:activeTab', tab);
				}
			},
			buttonOf(tab) {
				const bar = this.$el;
				return bar?.querySelector(`[data-testid="${PERMISSIONS_TAB_ID[tab]}"]`) ?? null;
			},
			applyTabSemantics() {
				for (const tab of TAB_ORDER) {
					const button = this.buttonOf(tab);
					if (!button) {
						continue;
					}
					const isActive = tab === this.activeTab;
					main_core.Dom.attr(button, {
						role: 'tab',
						id: PERMISSIONS_TAB_ID[tab],
						'aria-selected': isActive ? 'true' : 'false',
						'aria-controls': PERMISSIONS_PANEL_ID[tab],
						tabindex: isActive ? '0' : '-1'
					});
				}
			},
			handleKeydown(event) {
				const next = this.tabByKey(event.key);
				if (next === null) {
					return;
				}
				event.preventDefault();
				this.handleSelect(next);
				void this.$nextTick(() => this.buttonOf(next)?.focus());
			},
			tabByKey(key) {
				const step = ARROW_STEP[key];
				if (step !== undefined) {
					const index = TAB_ORDER.indexOf(this.activeTab);
					return TAB_ORDER[(index + step + TAB_ORDER.length) % TAB_ORDER.length];
				}
				if (key === 'Home') {
					return TAB_ORDER[0];
				}
				if (key === 'End') {
					return TAB_ORDER[TAB_ORDER.length - 1];
				}
				return null;
			}
		},
		template: `
		<div class="note-permissions-tab-bar" role="tablist" @keydown="handleKeydown">
			<div class="note-permissions-tab-bar__item" role="none">
				<UiButton
					:text="loc('NOTE_PERMISSIONS_POPUP_TAB_MEMBERS')"
					:size="ButtonSize.MEDIUM"
					:style="styleOf(PermissionsTab.Members)"
					:leftIcon="Outline.GROUP"
					:dataset="{ testid: 'note-permissions-tab-members' }"
					removeRightCorners
					wide
					@click="handleSelect(PermissionsTab.Members)"
				/>
			</div>
			<div class="note-permissions-tab-bar__item" role="none">
				<UiButton
					:text="loc('NOTE_PERMISSIONS_POPUP_TAB_PUBLIC')"
					:size="ButtonSize.MEDIUM"
					:style="styleOf(PermissionsTab.Public)"
					:leftIcon="Outline.EARTH"
					:dataset="{ testid: 'note-permissions-tab-public' }"
					removeLeftCorners
					wide
					@click="handleSelect(PermissionsTab.Public)"
				/>
			</div>
		</div>
	`
	});

	const EXTENSION = 'note.permissions.internal.public-tab';
	let tabPromise = null;
	function ensurePublicTab() {
		if (tabPromise === null) {
			tabPromise = main_core.Runtime.loadExtension(EXTENSION)
			.then(exports => {
				const component = exports?.NotePublicTab;
				if (!main_core.Type.isObject(component)) {
					throw new TypeError(`${EXTENSION} extension API is not available`);
				}
				return component;
			}).catch(error => {
				tabPromise = null;
				throw error;
			});
		}
		return tabPromise;
	}

	const App$1 = ui_vue3.defineComponent({
		name: 'NotePermissionsApp',
		components: {
			NotePermissionsMemberTab,
			NotePermissionsNameField,
			NotePermissionsTabBar,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			publicTabAvailable: {
				type: Boolean,
				default: false
			},
			collectionId: {
				type: Number,
				default: 0
			},
			headerSlot: {
				type: HTMLElement,
				default: null
			}
		},
		emits: ['close'],
		expose: ['getPublicTab'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				PermissionsTab
			};
		},
		data() {
			return {
				activeTab: PermissionsTab.Members,
				publicTab: null,
				isPublicTabLoading: false,
				isPublicTabReading: false,
				isPublicTabBusy: false,
				hasPublicTabLoadFailed: false
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useNotePermissionsStore, ['kind']),
			hasNameField() {
				return this.kind === PermissionsKind.Collection;
			},
			isPublicTabActive() {
				return this.activeTab === PermissionsTab.Public;
			},
			isPublicTabWaiting() {
				if (this.hasPublicTabLoadFailed) {
					return false;
				}
				return this.publicTab === null ? this.isPublicTabLoading : this.isPublicTabReading;
			},
			isPublicPanelBusy() {
				if (this.hasPublicTabLoadFailed) {
					return false;
				}
				return this.isPublicTabWaiting || this.isPublicTabBusy;
			},
			membersPanelAttrs() {
				return this.panelAttrs(PermissionsTab.Members);
			},
			publicPanelAttrs() {
				return this.panelAttrs(PermissionsTab.Public);
			}
		},
		watch: {
			activeTab(tab) {
				if (tab === PermissionsTab.Public) {
					void this.loadPublicTab();
				}
			}
		},
		methods: {
			panelAttrs(tab) {
				if (!this.publicTabAvailable) {
					return {};
				}
				return {
					id: PERMISSIONS_PANEL_ID[tab],
					role: 'tabpanel',
					'aria-labelledby': PERMISSIONS_TAB_ID[tab]
				};
			},
			getPublicTab() {
				return this.$refs.publicTab ?? null;
			},
			async loadPublicTab() {
				if (this.publicTab !== null || this.isPublicTabLoading) {
					return;
				}
				this.isPublicTabLoading = true;
				this.isPublicTabReading = true;
				this.isPublicTabBusy = true;
				this.hasPublicTabLoadFailed = false;
				try {
					this.publicTab = ui_vue3.markRaw(await ensurePublicTab());
				} catch (error) {
					console.error('note.permissions: failed to load the public tab', error);
					this.hasPublicTabLoadFailed = true;
				} finally {
					this.isPublicTabLoading = false;
				}
			},
			handlePublicTabLoading(value) {
				this.isPublicTabReading = value === true;
			},
			handlePublicTabBusy(value) {
				this.isPublicTabBusy = value === true;
			}
		},
		template: `
		<div class="note-permissions-popup-shell">
			<Teleport v-if="hasNameField && headerSlot !== null" :to="headerSlot">
				<NotePermissionsNameField/>
			</Teleport>
			<!-- Without the heading row of the window the field falls back into its body: a window
					 that cannot be named at all would be worse than one named in the wrong place. -->
			<NotePermissionsNameField v-else-if="hasNameField"/>

			<NotePermissionsTabBar v-if="publicTabAvailable" v-model:activeTab="activeTab"/>

			<div v-show="!isPublicTabActive" v-bind="membersPanelAttrs">
				<NotePermissionsMemberTab/>
			</div>

			<!-- The tab is hidden while the window waits for it to arrive, so the panel is what says
					 the wait is on: the busy state of the tab itself would be out of reach behind
					 display: none. Later waits of the tab hide nothing and are said here all the same. -->
			<div
				v-if="publicTabAvailable"
				v-show="isPublicTabActive"
				v-bind="publicPanelAttrs"
				:aria-busy="isPublicPanelBusy ? 'true' : null"
			>
				<component
					:is="publicTab"
					v-if="publicTab !== null"
					v-show="!isPublicTabWaiting"
					ref="publicTab"
					:collectionId="collectionId"
					@update:loading="handlePublicTabLoading"
					@update:busy="handlePublicTabBusy"
					@close="$emit('close')"
				/>
				<div v-if="hasPublicTabLoadFailed" class="note-permissions-tab-error">
					<TextSm className="note-permissions-tab-error__text">
						{{ loc('NOTE_PERMISSIONS_POPUP_TAB_LOAD_FAILED') }}
					</TextSm>
					<UiButton
						:text="loc('NOTE_PERMISSIONS_POPUP_TAB_RETRY')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE"
						:dataset="{ testid: 'note-permissions-tab-retry' }"
						@click="loadPublicTab"
					/>
				</div>
				<div
					v-if="isPublicTabWaiting"
					class="note-permissions-popup-loader"
					role="status"
					data-testid="note-public-tab-loader"
				>
					<div class="note-permissions-popup-loader__spinner"></div>
					<span class="note-permissions-visually-hidden">
						{{ loc('NOTE_PERMISSIONS_POPUP_LOADING') }}
					</span>
				</div>
			</div>
		</div>
	`
	});

	const NOTIFICATION_HIDE_DELAY = 3000;
	function onClick(handler) {
		return () => {
			handler();
			return {};
		};
	}
	function createButton(options) {
		return new ui_buttons.Button(options);
	}
	function getMessage(code) {
		return main_core.Loc.getMessage(code) || '';
	}
	function notify(content) {
		show(content, note_ui_notify.notify);
	}
	function notifyError(content) {
		show(content, note_ui_notify.notifyError);
	}
	function show(content, notifier) {
		if (content === '') {
			return;
		}
		notifier({
			content,
			position: ui_notification.Position.TOP_RIGHT,
			autoHideDelay: NOTIFICATION_HIDE_DELAY
		});
	}
	class NotePermissionsWindow {
		#options;
		#pinia = null;
		#app = null;
		#root = null;
		#dialog = null;
		#createButton = null;
		#unsubscribeStore = null;
		#isCreating = false;
		#loadToken = 0;
		constructor(options) {
			this.#options = options;
		}
		async open() {
			this.#pinia = ui_vue3_pinia.createPinia();
			ui_vue3_pinia.setActivePinia(this.#pinia);
			const store = this.#store();
			store.kind = this.#options.kind;
			store.mode = this.#options.mode;
			store.targetId = this.#options.targetId;
			store.setName(this.#options.name ?? '');
			store.isLoading = true;
			this.#render();
			const token = ++this.#loadToken;
			const [error] = await LoadPermissions.execute(this.#options.kind, this.#options.targetId, () => token !== this.#loadToken);
			if (token !== this.#loadToken) {
				return;
			}
			store.isLoading = false;
			if (error) {
				console.error('note.permissions: failed to load permissions', error);
				notifyError(this.#store().error ?? '');
			}
		}
		close() {
			if (this.#dialog) {
				this.#dialog.hide();
				return;
			}
			this.#dispose();
		}
		#store() {
			return useNotePermissionsStore(this.#pinia);
		}
		#render() {
			const container = main_core.Tag.render`<div></div>`;
			const title = getMessage('NOTE_PERMISSIONS_POPUP_TITLE');
			const footerButtons = this.#createFooterButtons();
			const events = {
				onHide: () => {
					ui_hint.Hint.hide();
					this.#loadToken += 1;
					void this.#flushAndDispose();
				}
			};
			this.#dialog = new ui_system_dialog.Dialog({
				title: this.#hasNameInHeading() ? '' : title,
				content: container,
				hasOverlay: true,
				hasCloseButton: true,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				leftButtons: [],
				rightButtons: footerButtons,
				events: events
			});
			this.#dialog.show();
			const popupEl = container.closest('.popup-window');
			this.#mountApp(container, popupEl?.querySelector('.ui-system-dialog__header-left') ?? null);
			if (popupEl) {
				main_core.Dom.addClass(popupEl, 'note-permissions-dialog');
				if (footerButtons.length === 0) {
					main_core.Dom.addClass(popupEl, '--no-footer');
				}
				main_core.Dom.addClass(popupEl, note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(this.#options.theme ?? ''));
				main_core.Dom.attr(popupEl, 'aria-label', title);
				main_popup.PopupManager.getPopupById(popupEl.id)?.adjustPosition({
					forceBindPosition: true
				});
			}
			if (this.#createButton) {
				this.#unsubscribeStore = this.#store().$subscribe(() => this.#syncCreateButton(), {
					flush: 'sync'
				});
				this.#syncCreateButton();
			}
		}
		#syncCreateButton() {
			const button = this.#createButton;
			if (!button || this.#isCreating) {
				return;
			}
			const store = this.#store();
			button.setDisabled(!store.isValid || store.isLoading);
		}
		#createFooterButtons() {
			if (this.#options.mode !== PermissionsMode.Create) {
				return [];
			}
			const cancel = createButton({
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				text: getMessage('NOTE_PERMISSIONS_POPUP_CANCEL'),
				dataset: {
					testid: 'note-permissions-cancel'
				},
				onclick: onClick(() => this.#dialog?.hide())
			});
			const create = createButton({
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				text: getMessage('NOTE_PERMISSIONS_POPUP_CREATE_BUTTON'),
				dataset: {
					testid: 'note-permissions-save'
				},
				onclick: onClick(() => {
					void this.#handleCreate();
				})
			});
			this.#createButton = create;
			return [cancel, create];
		}
		#hasNameInHeading() {
			return this.#options.kind === PermissionsKind.Collection;
		}
		#isPublicTabAvailable() {
			return this.#options.externalAccessEnabled === true && this.#options.kind === PermissionsKind.Collection && this.#options.mode === PermissionsMode.Edit && Number(this.#options.targetId) > 0;
		}
		#mountApp(container, headerSlot) {
			const pinia = this.#pinia;
			if (!pinia) {
				return;
			}
			const app = ui_vue3.BitrixVue.createApp(App$1, {
				publicTabAvailable: this.#isPublicTabAvailable(),
				collectionId: Number(this.#options.targetId ?? 0),
				headerSlot,
				onClose: () => this.close()
			});
			app.use(pinia);
			app.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#root = app.mount(container);
			this.#app = app;
		}
		async #handleCreate() {
			if (this.#isCreating) {
				return;
			}
			if (this.#pinia) {
				ui_vue3_pinia.setActivePinia(this.#pinia);
			}
			const store = this.#store();
			if (!store.isValid || store.isLoading) {
				return;
			}
			this.#isCreating = true;
			this.#createButton?.setWaiting(true);
			try {
				const [error] = await CreateCollection.execute({
					onCreated: this.#options.onCreated
				});
				if (error) {
					console.error('note.permissions: failed to create the knowledge base', error);
					notifyError(error.noteRollbackFailed ? getMessage('NOTE_PERMISSIONS_POPUP_ROLLBACK_FAILED') : getMessage('NOTE_PERMISSIONS_POPUP_CREATE_ERROR'));
					return;
				}
			} finally {
				this.#isCreating = false;
				this.#createButton?.setWaiting(false);
				this.#syncCreateButton();
			}
			notify(getMessage('NOTE_PERMISSIONS_POPUP_CREATE_SUCCESS'));
			this.#dialog?.hide();
		}
		async #flushAndDispose() {
			try {
				await Promise.all([AutosavePermissions.flush(), this.#root?.getPublicTab()?.flush() ?? Promise.resolve()]);
			} catch (error) {
				console.error('note.permissions: failed to flush a pending write', error);
			} finally {
				this.#dispose();
			}
		}
		#dispose() {
			this.#loadToken += 1;
			AutosavePermissions.cancel();
			this.#unsubscribeStore?.();
			this.#unsubscribeStore = null;
			this.#app?.unmount();
			this.#app = null;
			this.#root = null;
			this.#createButton = null;
			this.#dialog = null;
			if (this.#pinia) {
				const pinia = this.#pinia;
				this.#pinia = null;
				ui_vue3_pinia.disposePinia(pinia);
				if (ui_vue3_pinia.getActivePinia() === pinia) {
					ui_vue3_pinia.setActivePinia(undefined);
				}
			}
		}
	}

	const GLOBAL_SETTINGS_PATH = '/note/settings/permissions/';
	const GLOBAL_SETTINGS_WIDTH = 1200;
	function toTargetId(value) {
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : null;
	}
	class NotePermissionsApp {
		#window = null;
		openGlobalSettings(options = {}) {
			const sidePanel = main_sidepanel.SidePanel?.Instance ?? null;
			if (!sidePanel || !main_core.Type.isFunction(sidePanel.open)) {
				return;
			}
			sidePanel.open(GLOBAL_SETTINGS_PATH, {
				cacheable: false,
				width: GLOBAL_SETTINGS_WIDTH,
				designSystemContext: note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(this.#resolveTheme(options?.theme))
			});
		}
		async openCollectionPopup(collectionId, options = {}) {
			const targetId = toTargetId(collectionId);
			if (targetId === null) {
				return;
			}
			await this.#open({
				kind: PermissionsKind.Collection,
				mode: PermissionsMode.Edit,
				targetId,
				name: String(options?.collectionName ?? ''),
				externalAccessEnabled: options?.externalAccessEnabled === true,
				theme: this.#resolveTheme(options?.theme)
			});
		}
		async openCollectionCreatePopup(options = {}) {
			await this.#open({
				kind: PermissionsKind.Collection,
				mode: PermissionsMode.Create,
				targetId: null,
				theme: this.#resolveTheme(options?.theme),
				onCreated: options?.onCreated
			});
		}
		async openDocumentPopup(documentId, options = {}) {
			const targetId = toTargetId(documentId);
			if (targetId === null) {
				return;
			}
			await this.#open({
				kind: PermissionsKind.Document,
				mode: PermissionsMode.Edit,
				targetId,
				theme: this.#resolveTheme(options?.theme)
			});
		}
		destroy() {
			this.#window?.close();
			this.#window = null;
		}
		async #open(options) {
			this.destroy();
			const window = new NotePermissionsWindow(options);
			this.#window = window;
			await window.open();
		}
		#resolveTheme(theme) {
			if (theme === note_ui_themeContext.NoteTheme.DARK || theme === note_ui_themeContext.NoteTheme.LIGHT) {
				return theme;
			}
			return note_ui_themeContext.NoteThemeContext.get();
		}
	}
	const App = new NotePermissionsApp();

	exports.App = App;
	exports.NotePermissionsApp = NotePermissionsApp;

})(this.BX.Note.Permissions = this.BX.Note.Permissions || {}, BX, BX.SidePanel, window, window, window, BX.Note.Ui, BX.Main, BX.UI, BX.UI, BX.UI.Notification, BX.UI.System, BX.Vue3, BX.Vue3.Mixins, BX.Vue3.Pinia, BX.Note.Ui, BX.Event, BX.Note, BX.Note, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.UI.Accessibility, BX.UI.System.Checkbox, BX.UI.EntitySelector, BX.UI.System.Input.Vue, BX.UI.IconSet);
//# sourceMappingURL=permissions.bundle.js.map
