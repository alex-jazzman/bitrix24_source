/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_system_dialog, ui_vue3, ui_vue3_pinia, ui_a11y, ui_iconSet_api_core, ui_notificationPanel, ui_iconSet_main, ui_entitySelector, ui_system_typography_vue, ui_vue3_components_button, disk_rightsAccessCodes, ui_system_menu_vue, ui_system_checkbox_vue) {
	'use strict';

	const RightsPopupMode = Object.freeze({
		Storage: 'storage',
		Object: 'object'
	});
	const TestId = Object.freeze({
		popup: 'disk-rights-popup',
		row: 'disk-rights-member-row',
		level: 'disk-rights-member-level',
		levelOption: 'disk-rights-level-option',
		remove: 'disk-rights-member-remove',
		add: 'disk-rights-recipient-add',
		showExtended: 'disk-rights-show-extended',
		systemFolders: 'disk-rights-system-folders'
	});

	function mapTasksToLevels(tasks) {
		return Object.values(tasks).map(task => ({
			id: String(task.ID),
			title: task.TITLE,
			isAssignable: true
		}));
	}
	function getLastRight(rightsOfCode) {
		const list = Object.values(rightsOfCode);
		return list[list.length - 1];
	}
	function mapGrantedLevels(rights, levels) {
		const known = new Set(levels.map(level => level.id));
		const granted = [];
		Object.values(rights).forEach(rightsOfCode => {
			const task = getLastRight(rightsOfCode)?.TASK;
			if (main_core.Type.isNil(task) || known.has(String(task.ID))) {
				return;
			}
			known.add(String(task.ID));
			granted.push({
				id: String(task.ID),
				title: task.TITLE,
				isAssignable: false
			});
		});
		return granted;
	}
	function getFullName(accessCode, accessCodeName) {
		if (main_core.Type.isNil(accessCodeName)) {
			return accessCode;
		}
		return main_core.Type.isStringFilled(accessCodeName.provider) ? `${accessCodeName.provider}: ${accessCodeName.name}` : accessCodeName.name;
	}
	function isHiddenAccessCode(accessCode, isBitrix24) {
		return isBitrix24 && accessCode.startsWith('G') && accessCode !== 'G2';
	}
	function mapRightsToMembers(rights, accessCodeNames, isBitrix24) {
		const members = [];
		Object.entries(rights).forEach(([accessCode, rightsOfCode]) => {
			const right = getLastRight(rightsOfCode);
			if (main_core.Type.isNil(right)) {
				return;
			}
			members.push({
				accessCode,
				name: getFullName(accessCode, accessCodeNames[accessCode]),
				taskId: String(right.TASK?.ID ?? right.TASK_ID),
				isReadOnly: Boolean(right.READ_ONLY),
				isHidden: isHiddenAccessCode(accessCode, isBitrix24)
			});
		});
		return members;
	}
	function mapMembersToRightsMap(members, levels) {
		const rightsMap = {};
		members.forEach(member => {
			rightsMap[member.accessCode] = {
				item: {
					id: member.accessCode,
					name: member.name,
					avatar: null
				},
				type: 'group',
				right: {
					id: member.taskId,
					title: levels.find(level => level.id === member.taskId)?.title ?? ''
				}
			};
		});
		return rightsMap;
	}

	const ajaxUrl = '/bitrix/components/bitrix/disk.folder.list/ajax.php';
	function getLastErrorMessage(errors) {
		const message = main_core.Type.isArrayFilled(errors) ? errors[errors.length - 1]?.message : '';
		return main_core.Type.isStringFilled(message) ? message : '';
	}
	function toResult(response) {
		if (!main_core.Type.isPlainObject(response)) {
			return {
				status: 'error',
				errorMessage: ''
			};
		}
		const raw = response;
		if (raw.status === 'success') {
			return {
				status: 'success',
				data: response
			};
		}
		if (raw.status === 'denied') {
			return {
				status: 'denied',
				errorMessage: main_core.Type.isStringFilled(raw.message) ? raw.message : ''
			};
		}
		return {
			status: 'error',
			errorMessage: getLastErrorMessage(raw.errors)
		};
	}
	class RightsService {
		loadStorage(storageId) {
			return this.#request('showRightsOnStorageDetail', {
				storageId
			});
		}
		loadObject(objectId, storageId) {
			return this.#request('showRightsOnObjectDetail', {
				objectId,
				storageId
			});
		}
		saveStorage(data) {
			return this.#request('saveRightsOnStorage', data);
		}
		saveObject(data) {
			return this.#request('saveRightsOnObject', data);
		}
		async #request(action, data) {
			try {
				const response = await main_core.ajax.promise({
					url: `${ajaxUrl}?action=${action}`,
					method: 'POST',
					dataType: 'json',
					data: {
						...data,
						sessid: main_core.Loc.getMessage('bitrix_sessid'),
						SITE_ID: main_core.Loc.getMessage('SITE_ID')
					}
				});
				return toResult(response);
			} catch {
				return {
					status: 'error',
					errorMessage: ''
				};
			}
		}
	}
	const rightsService = new RightsService();

	const FallbackPhrase$1 = Object.freeze({
		denied: 'JS_DISK_RIGHTS_POPUP_ERROR_ACCESS_DENIED',
		error: 'JS_DISK_RIGHTS_POPUP_ERROR_LOAD'
	});
	function getTitle(name) {
		return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_TITLE', {
			'#OBJECT#': name
		}) ?? '';
	}
	function toErrorMessage$1(status, errorMessage) {
		if (errorMessage !== '') {
			return errorMessage;
		}
		return main_core.Loc.getMessage(FallbackPhrase$1[status]) ?? '';
	}
	function getLevels(tasks, rights) {
		const assignable = mapTasksToLevels(tasks);
		return [...assignable, ...mapGrantedLevels(rights, assignable)];
	}
	function toStorageSnapshot(data, isBitrix24) {
		return {
			mode: RightsPopupMode.Storage,
			title: getTitle(data.storage.name),
			objectName: data.storage.name,
			isFolder: false,
			levels: getLevels(data.tasks, data.rights),
			members: mapRightsToMembers(data.rights, data.accessCodeNames, isBitrix24),
			showExtendedRights: Boolean(data.showExtendedRights),
			systemFolderNames: data.systemFolders?.show ? [...data.systemFolders.names] : []
		};
	}
	function toObjectSnapshot(data, params) {
		const members = mapRightsToMembers(data.rights, data.accessCodeNames, params.isBitrix24).map(member => ({
			...member,
			isReadOnly: false
		}));
		return {
			mode: RightsPopupMode.Object,
			title: getTitle(data.object.name),
			objectName: params.objectName,
			isFolder: params.isFolder,
			levels: getLevels(data.tasks, data.rights),
			members,
			showExtendedRights: false,
			systemFolderNames: []
		};
	}
	async function loadRights(params) {
		if (params.mode === RightsPopupMode.Storage) {
			const result = await rightsService.loadStorage(params.storageId);
			if (result.status === 'success') {
				return {
					isLoaded: true,
					snapshot: toStorageSnapshot(result.data, params.isBitrix24)
				};
			}
			return {
				isLoaded: false,
				errorMessage: toErrorMessage$1(result.status, result.errorMessage)
			};
		}
		const result = await rightsService.loadObject(params.objectId, params.storageId);
		if (result.status === 'success') {
			return {
				isLoaded: true,
				snapshot: toObjectSnapshot(result.data, params)
			};
		}
		return {
			isLoaded: false,
			errorMessage: toErrorMessage$1(result.status, result.errorMessage)
		};
	}

	const AutoHideDelay = 5000;
	let activePanel = null;
	let autoHideTimeout = null;
	function clearAutoHide() {
		if (autoHideTimeout !== null) {
			clearTimeout(autoHideTimeout);
			autoHideTimeout = null;
		}
	}
	function hideActivePanel() {
		clearAutoHide();
		if (activePanel !== null) {
			activePanel.hide();
			activePanel = null;
		}
	}
	function show(message, backgroundColor, icon, politeness) {
		hideActivePanel();
		ui_a11y.LiveAnnouncer.announce(message, politeness);
		const panel = new ui_notificationPanel.NotificationPanel({
			id: null,
			styleClass: '',
			content: main_core.Text.encode(message),
			backgroundColor,
			textColor: 'var(--ui-color-base-white-fixed)',
			crossColor: 'var(--ui-color-base-white-fixed)',
			leftIcon: new ui_iconSet_api_core.Icon({
				icon,
				color: 'var(--ui-color-base-white-fixed)'
			}),
			rightButtons: [],
			showCloseIcon: true,
			zIndex: null,
			events: {
				onShow: () => {},
				onHideByButton: () => {},
				onHide: () => {
					if (activePanel === panel) {
						activePanel = null;
						clearAutoHide();
					}
				}
			}
		});
		activePanel = panel;
		panel.show();
		autoHideTimeout = setTimeout(() => {
			if (activePanel === panel) {
				panel.hide();
			}
		}, AutoHideDelay);
	}
	function notifyError(message) {
		show(message, 'var(--ui-color-accent-main-alert)', ui_iconSet_api_core.Main.WARNING_ALARM, 'assertive');
	}

	const FallbackPhrase = Object.freeze({
		denied: 'JS_DISK_RIGHTS_POPUP_ERROR_ACCESS_DENIED',
		error: 'JS_DISK_RIGHTS_POPUP_ERROR_SAVE'
	});
	function toErrorMessage(status, errorMessage) {
		if (errorMessage !== '') {
			return errorMessage;
		}
		return main_core.Loc.getMessage(FallbackPhrase[status]) ?? '';
	}
	function toParams(store, objectId) {
		if (objectId === null) {
			return {
				mode: RightsPopupMode.Storage,
				storageId: store.storageId,
				isBitrix24: store.isBitrix24
			};
		}
		return {
			mode: RightsPopupMode.Object,
			storageId: store.storageId,
			objectId,
			objectName: store.objectName,
			isFolder: store.isFolder,
			isBitrix24: store.isBitrix24
		};
	}
	function send(store, objectId) {
		if (objectId === null) {
			return rightsService.saveStorage({
				storageId: store.storageId,
				isChangedRights: store.isChanged ? 1 : 0,
				showExtendedRights: store.showExtendedRights ? 1 : 0,
				setRightsOnPseudoSystemFolders: store.applyToSystemFolders && store.systemFolderNames.length > 0 ? 1 : 0,
				storageNewRights: mapMembersToRightsMap(store.members, store.levels)
			});
		}
		return rightsService.saveObject({
			objectId,
			objectNewRights: mapMembersToRightsMap(store.members, store.levels),
			detachedRights: mapMembersToRightsMap(Object.values(store.detached), store.levels)
		});
	}
	async function saveRound(store, objectId) {
		store.setPendingChanges(false);
		const sent = store.getSavedRights();
		const sentDetached = Object.keys(store.detached);
		const result = await send(store, objectId);
		if (result.status !== 'success') {
			store.restoreSaved();
			store.setPendingChanges(false);
			const errorMessage = toErrorMessage(result.status, result.errorMessage);
			notifyError(errorMessage);
			return {
				status: 'error',
				errorMessage
			};
		}
		store.commitSaved(sent, sentDetached);
		if (store.hasPendingChanges) {
			return saveRound(store, objectId);
		}
		const reading = await loadRights(toParams(store, objectId));
		if (store.hasPendingChanges) {
			return saveRound(store, objectId);
		}
		if (reading.isLoaded) {
			store.refill(reading.snapshot);
		}
		return {
			status: 'saved'
		};
	}
	const runningSaves = new WeakMap();
	function whenSaved(store) {
		return runningSaves.get(store)?.then(() => {}) ?? null;
	}
	function isExtendedRightsChanged(store) {
		return store.mode === RightsPopupMode.Storage && store.saved.showExtendedRights !== store.openedShowExtendedRights;
	}
	async function saveRights(store) {
		const objectId = store.mode === RightsPopupMode.Object ? store.objectId : null;
		if (store.mode === RightsPopupMode.Object && objectId === null) {
			return {
				status: 'ignored'
			};
		}
		if (store.isSaving) {
			store.setPendingChanges(true);
			return {
				status: 'queued'
			};
		}
		store.setSaving(true);
		const saving = saveRound(store, objectId).finally(() => {
			store.setSaving(false);
			runningSaves.delete(store);
		});
		runningSaves.set(store, saving);
		return saving;
	}

	function copyMembers(members) {
		return members.map(member => ({
			...member
		}));
	}
	const useRightsStore = ui_vue3_pinia.defineStore('diskRightsPopup', {
		state: () => ({
			mode: RightsPopupMode.Storage,
			title: '',
			objectName: '',
			isFolder: false,
			levels: [],
			members: [],
			showExtendedRights: false,
			systemFolderNames: [],
			storageId: 0,
			objectId: null,
			isBitrix24: false,
			detached: {},
			isChanged: false,
			applyToSystemFolders: false,
			saved: {
				members: [],
				showExtendedRights: false,
				applyToSystemFolders: false
			},
			openedShowExtendedRights: false,
			isSaving: false,
			hasPendingChanges: false,
			isSelectorOpen: false,
			isLevelMenuOpen: false
		}),
		getters: {
			visibleMembers(state) {
				return state.members.filter(member => !member.isHidden);
			},
			assignableLevels(state) {
				return state.levels.filter(level => level.isAssignable);
			},
			firstLevelId(state) {
				return state.levels.find(level => level.isAssignable)?.id ?? null;
			},
			getLevelTitle(state) {
				return taskId => state.levels.find(level => level.id === taskId)?.title ?? '';
			},
			hasMember(state) {
				return accessCode => state.members.some(member => member.accessCode === accessCode);
			}
		},
		actions: {
			fill(snapshot, target) {
				this.mode = snapshot.mode;
				this.objectName = snapshot.objectName;
				this.isFolder = snapshot.isFolder;
				this.storageId = target.storageId;
				this.objectId = target.objectId;
				this.isBitrix24 = target.isBitrix24;
				this.applyToSystemFolders = false;
				this.isSaving = false;
				this.hasPendingChanges = false;
				this.isSelectorOpen = false;
				this.isLevelMenuOpen = false;
				this.refill(snapshot);
				this.openedShowExtendedRights = snapshot.showExtendedRights;
			},
			refill(snapshot) {
				this.title = snapshot.title;
				this.levels = [...snapshot.levels];
				this.members = copyMembers(snapshot.members);
				this.showExtendedRights = snapshot.showExtendedRights;
				this.systemFolderNames = [...snapshot.systemFolderNames];
				this.saved = this.getSavedRights();
				this.detached = {};
				this.isChanged = false;
			},
			getSavedRights() {
				return {
					members: copyMembers(this.members),
					showExtendedRights: this.showExtendedRights,
					applyToSystemFolders: this.applyToSystemFolders
				};
			},
			commitSaved(sent, sentDetached) {
				this.saved = sent;
				sentDetached.forEach(accessCode => {
					delete this.detached[accessCode];
				});
				if (!this.hasPendingChanges) {
					this.isChanged = false;
				}
			},
			restoreSaved() {
				const saved = this.saved;
				this.members = copyMembers(saved.members);
				this.showExtendedRights = saved.showExtendedRights;
				this.applyToSystemFolders = saved.applyToSystemFolders;
				this.detached = {};
				this.isChanged = false;
			},
			putMember(member) {
				this.members.push(member);
			},
			dropMember(accessCode) {
				this.members = this.members.filter(member => member.accessCode !== accessCode);
			},
			setMemberTask(accessCode, taskId) {
				const member = this.members.find(item => item.accessCode === accessCode);
				if (member) {
					member.taskId = taskId;
				}
			},
			putDetached(member) {
				this.detached[member.accessCode] = member;
			},
			takeDetached(accessCode) {
				const member = this.detached[accessCode] ?? null;
				if (member) {
					delete this.detached[accessCode];
				}
				return member;
			},
			markChanged() {
				this.isChanged = true;
			},
			setSaving(isSaving) {
				this.isSaving = isSaving;
			},
			setPendingChanges(hasPendingChanges) {
				this.hasPendingChanges = hasPendingChanges;
			},
			setSelectorOpen(isSelectorOpen) {
				this.isSelectorOpen = isSelectorOpen;
			},
			setLevelMenuOpen(isLevelMenuOpen) {
				this.isLevelMenuOpen = isLevelMenuOpen;
			},
			setShowExtendedRights(showExtendedRights) {
				this.showExtendedRights = showExtendedRights;
			},
			setApplyToSystemFolders(applyToSystemFolders) {
				this.applyToSystemFolders = applyToSystemFolders;
			}
		}
	});

	function announce(phraseCode, name) {
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(phraseCode, {
			'#NAME#': name
		}) ?? '', 'polite');
	}
	function addMember(store, entry) {
		if (store.hasMember(entry.accessCode)) {
			return false;
		}
		const member = store.takeDetached(entry.accessCode) ?? {
			accessCode: entry.accessCode,
			name: entry.title,
			taskId: store.firstLevelId ?? '',
			isReadOnly: false,
			isHidden: false
		};
		store.putMember(member);
		store.markChanged();
		announce('JS_DISK_RIGHTS_POPUP_ANNOUNCE_ADDED', entry.title);
		return true;
	}
	function removeMember(store, accessCode) {
		const member = store.members.find(item => item.accessCode === accessCode);
		if (!member || member.isReadOnly) {
			return false;
		}
		store.putDetached({
			...member
		});
		store.dropMember(accessCode);
		store.markChanged();
		announce('JS_DISK_RIGHTS_POPUP_ANNOUNCE_REMOVED', member.name);
		return true;
	}

	const DialogId = 'disk-folder-list-rights-selector';
	const DialogContext = 'DISK_RIGHTS';
	const ButtonDataset = Object.freeze({
		testid: TestId.add
	});
	const DialogWidth = 420;
	const DialogHeight = 360;
	function loadSelectorExtensions() {
		return main_core.Runtime.loadExtension('socialnetwork.entity-selector').then(() => {}).catch(() => {});
	}
	function toItemIds(members) {
		return members.map(member => disk_rightsAccessCodes.getItemIdByAccessCode(member.accessCode)).filter(itemId => itemId !== null);
	}
	const MemberAdd = ui_vue3.defineComponent({
		name: 'DiskRightsMemberAdd',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		setup() {
			return {
				store: useRightsStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonDataset
			};
		},
		data() {
			return {
				dialog: null,
				isUnmounting: false,
				isLoading: false,
				hasChanges: false
			};
		},
		computed: {
			buttonText() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_ADD') ?? '';
			},
			descriptionText() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_ADD_DESCRIPTION') ?? '';
			},
			isDisabled() {
				return this.store.isSaving;
			}
		},
		beforeUnmount() {
			this.isUnmounting = true;
			this.destroyDialog();
		},
		methods: {
			getTargetNode() {
				const button = this.$refs.selectButton;
				return button?.button?.getContainer() ?? null;
			},
			createDialog(targetNode) {
				const visibleMembers = this.store.visibleMembers;
				return ui_vue3.markRaw(new ui_entitySelector.Dialog({
					id: DialogId,
					context: DialogContext,
					targetNode,
					width: DialogWidth,
					height: DialogHeight,
					multiple: true,
					enableSearch: true,
					compactView: true,
					entities: disk_rightsAccessCodes.getDialogEntities(this.store.isBitrix24),
					preselectedItems: toItemIds(visibleMembers),
					undeselectedItems: toItemIds(visibleMembers.filter(member => member.isReadOnly)),
					events: {
						onShow: () => this.store.setSelectorOpen(true),
						onHide: () => this.handleHide(),
						'Item:onSelect': event => this.handleSelect(event.getData().item),
						'Item:onDeselect': event => this.handleDeselect(event.getData().item)
					}
				}));
			},
			destroyDialog() {
				if (this.dialog === null) {
					return;
				}
				this.dialog.destroy();
				this.dialog = null;
				this.store.setSelectorOpen(false);
			},
			handleSelect(item) {
				const accessCode = disk_rightsAccessCodes.getAccessCodeByItem(item);
				if (accessCode !== null && addMember(this.store, {
					accessCode,
					title: item.getTitle()
				})) {
					this.hasChanges = true;
				}
			},
			handleDeselect(item) {
				const accessCode = disk_rightsAccessCodes.getAccessCodeByItem(item);
				if (accessCode !== null && removeMember(this.store, accessCode)) {
					this.hasChanges = true;
				}
			},
			handleHide() {
				this.store.setSelectorOpen(false);
				if (this.hasChanges && !this.isUnmounting) {
					this.hasChanges = false;
					void saveRights(this.store);
				}
			},
			async handleClick() {
				if (this.isLoading || this.isDisabled) {
					return;
				}
				this.isLoading = true;
				await loadSelectorExtensions();
				this.isLoading = false;
				const targetNode = this.getTargetNode();
				if (this.isUnmounting || this.isDisabled || targetNode === null) {
					return;
				}
				this.destroyDialog();
				this.hasChanges = false;
				this.dialog = this.createDialog(targetNode);
				this.dialog.show();
			}
		},
		template: `
		<div class="disk-rights-popup-add">
			<TextSm tag="div" class="disk-rights-popup-add__description">{{ descriptionText }}</TextSm>
			<div class="disk-rights-popup-add__actions">
				<UiButton
					ref="selectButton"
					:text="buttonText"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE_ACCENT_2"
					:dataset="ButtonDataset"
					:disabled="isDisabled"
					@click="handleClick"
				/>
			</div>
		</div>
	`
	});

	function changeMemberRight(store, accessCode, taskId) {
		const member = store.members.find(item => item.accessCode === accessCode);
		if (!member || member.isReadOnly || member.taskId === taskId) {
			return false;
		}
		store.setMemberTask(accessCode, taskId);
		store.markChanged();
		return true;
	}

	const RemoveSectionCode = 'remove';
	const RightSelect = ui_vue3.defineComponent({
		name: 'DiskRightsRightSelect',
		components: {
			BMenu: ui_system_menu_vue.BMenu,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			modelValue: {
				type: String,
				required: true
			},
			memberName: {
				type: String,
				required: true
			}
		},
		emits: ['update:modelValue', 'remove'],
		setup() {
			return {
				store: useRightsStore(),
				TestId
			};
		},
		data() {
			return {
				isMenuShown: false
			};
		},
		computed: {
			selectedTitle() {
				return this.store.getLevelTitle(this.modelValue);
			},
			levels() {
				return this.store.assignableLevels;
			},
			accessibleName() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_LEVEL_LABEL', {
					'#LEVEL#': this.selectedTitle,
					'#NAME#': this.memberName
				}) ?? '';
			}
		},
		watch: {
			isMenuShown(isMenuShown) {
				this.store.setLevelMenuOpen(isMenuShown);
			}
		},
		beforeUnmount() {
			if (this.isMenuShown) {
				this.store.setLevelMenuOpen(false);
			}
		},
		methods: {
			getTriggerElement() {
				return this.$refs.trigger?.$el ?? null;
			},
			getMenuOptions() {
				return {
					bindElement: this.getTriggerElement(),
					closeOnItemClick: true,
					sections: [{
						code: RemoveSectionCode
					}],
					items: [...this.levels.map(level => {
						return {
							title: level.title,
							isSelected: level.id === this.modelValue,
							dataset: {
								testid: TestId.levelOption
							},
							onClick: () => this.handleSelect(level.id)
						};
					}), {
						title: main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_MENU_REMOVE') ?? '',
						design: ui_system_menu_vue.MenuItemDesign.Alert,
						sectionCode: RemoveSectionCode,
						dataset: {
							testid: TestId.remove
						},
						onClick: () => this.handleRemove()
					}]
				};
			},
			handleClick() {
				this.isMenuShown = !this.isMenuShown;
			},
			handleSelect(taskId) {
				this.isMenuShown = false;
				this.$emit('update:modelValue', taskId);
			},
			handleRemove() {
				this.isMenuShown = false;
				this.$emit('remove');
			}
		},
		template: `
		<div class="disk-rights-popup-level">
			<TextSm
				ref="trigger"
				tag="button"
				type="button"
				class="disk-rights-popup-level__trigger"
				aria-haspopup="menu"
				aria-expanded="false"
				:data-testid="TestId.level"
				:aria-label="accessibleName"
				@click="handleClick"
			>{{ selectedTitle }}</TextSm>
			<BMenu
				v-if="isMenuShown"
				:options="getMenuOptions()"
				@close="isMenuShown = false"
			/>
		</div>
	`
	});

	const MemberIcon = Object.freeze({
		Employee: 'employee',
		Department: 'department',
		Group: 'group',
		Unknown: 'unknown'
	});
	const IconByEntity = Object.freeze({
		user: MemberIcon.Employee,
		department: MemberIcon.Department,
		'project-access-codes': MemberIcon.Group
	});
	function getMemberIcon(accessCode) {
		const itemId = disk_rightsAccessCodes.getItemIdByAccessCode(accessCode);
		return (itemId === null ? null : IconByEntity[itemId[0]]) ?? MemberIcon.Unknown;
	}
	const MemberItem = ui_vue3.defineComponent({
		name: 'DiskRightsMemberItem',
		components: {
			RightSelect,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			member: {
				type: Object,
				required: true
			}
		},
		emits: ['remove'],
		setup() {
			return {
				store: useRightsStore(),
				TestId
			};
		},
		computed: {
			iconClass() {
				return `--${getMemberIcon(this.member.accessCode)}`;
			},
			levelTitle() {
				return this.store.getLevelTitle(this.member.taskId);
			},
			taskId: {
				get() {
					return this.member.taskId;
				},
				set(taskId) {
					if (changeMemberRight(this.store, this.member.accessCode, taskId)) {
						void saveRights(this.store);
					}
				}
			}
		},
		methods: {
			handleRemove() {
				this.$emit('remove', this.member.accessCode);
			}
		},
		template: `
		<li class="disk-rights-popup-member" :data-testid="TestId.row" :data-dest-id="member.accessCode">
			<span class="disk-rights-popup-member__icon" :class="iconClass"></span>
			<TextSm class="disk-rights-popup-member__name" wrap="break-words">{{ member.name }}</TextSm>
			<TextSm
				v-if="member.isReadOnly"
				class="disk-rights-popup-member__level"
				:data-testid="TestId.level"
			>{{ levelTitle }}</TextSm>
			<RightSelect v-else v-model="taskId" :memberName="member.name" @remove="handleRemove"/>
		</li>
	`
	});

	const MemberList = ui_vue3.defineComponent({
		name: 'DiskRightsMemberList',
		components: {
			MemberItem,
			TextSm: ui_system_typography_vue.TextSm
		},
		setup() {
			return {
				store: useRightsStore()
			};
		},
		computed: {
			members() {
				return this.store.visibleMembers;
			},
			listLabel() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_LIST_LABEL') ?? '';
			},
			userColumnTitle() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_COLUMN_USER') ?? '';
			},
			levelColumnTitle() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_COLUMN_LEVEL') ?? '';
			}
		},
		methods: {
			handleRemove(accessCode) {
				if (removeMember(this.store, accessCode)) {
					void saveRights(this.store);
				}
			}
		},
		template: `
		<div v-if="members.length > 0" class="disk-rights-popup-members">
			<div class="disk-rights-popup-members__head" aria-hidden="true">
				<TextSm class="disk-rights-popup-members__column">{{ userColumnTitle }}</TextSm>
				<TextSm class="disk-rights-popup-members__column">{{ levelColumnTitle }}</TextSm>
			</div>
			<ul class="disk-rights-popup-members__list" :aria-label="listLabel">
				<MemberItem
					v-for="member in members"
					:key="member.accessCode"
					:member="member"
					@remove="handleRemove"
				/>
			</ul>
		</div>
	`
	});

	function changeShowExtendedRights(store, showExtendedRights) {
		if (store.showExtendedRights === showExtendedRights) {
			return false;
		}
		store.setShowExtendedRights(showExtendedRights);
		return true;
	}
	function changeApplyToSystemFolders(store, applyToSystemFolders) {
		if (store.applyToSystemFolders === applyToSystemFolders) {
			return false;
		}
		store.setApplyToSystemFolders(applyToSystemFolders);
		store.markChanged();
		return true;
	}

	const SystemFoldersSeparator = ', ';
	const StorageOptions = ui_vue3.defineComponent({
		name: 'DiskRightsStorageOptions',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox,
			TextSm: ui_system_typography_vue.TextSm
		},
		setup() {
			return {
				store: useRightsStore(),
				TestId
			};
		},
		data() {
			return {
				extendedRightsId: `disk-rights-popup-extended-${main_core.Text.getRandom(8)}`,
				systemFoldersId: `disk-rights-popup-system-folders-${main_core.Text.getRandom(8)}`
			};
		},
		computed: {
			isVisible() {
				return this.store.mode === RightsPopupMode.Storage;
			},
			hasSystemFolders() {
				return this.store.systemFolderNames.length > 0;
			},
			showExtendedRights: {
				get() {
					return this.store.showExtendedRights;
				},
				set(showExtendedRights) {
					if (changeShowExtendedRights(this.store, showExtendedRights)) {
						void saveRights(this.store);
					}
				}
			},
			applyToSystemFolders: {
				get() {
					return this.store.applyToSystemFolders;
				},
				set(applyToSystemFolders) {
					if (changeApplyToSystemFolders(this.store, applyToSystemFolders)) {
						void saveRights(this.store);
					}
				}
			},
			extendedRightsCaption() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_SHOW_EXTENDED_RIGHTS') ?? '';
			},
			systemFoldersCaption() {
				return main_core.Loc.getMessage('JS_DISK_RIGHTS_POPUP_CHANGE_SYSTEM_FOLDERS', {
					'#FOLDERS#': this.store.systemFolderNames.join(SystemFoldersSeparator)
				}) ?? '';
			}
		},
		template: `
		<div v-if="isVisible" class="disk-rights-popup-options">
			<div class="disk-rights-popup-options__item" :data-testid="TestId.showExtended">
				<Checkbox
					v-model="showExtendedRights"
					:id="extendedRightsId"
				/>
				<TextSm
					tag="label"
					class="disk-rights-popup-options__caption"
					:for="extendedRightsId"
				>{{ extendedRightsCaption }}</TextSm>
			</div>
			<div v-if="hasSystemFolders" class="disk-rights-popup-options__item" :data-testid="TestId.systemFolders">
				<Checkbox
					v-model="applyToSystemFolders"
					:id="systemFoldersId"
				/>
				<TextSm
					tag="label"
					class="disk-rights-popup-options__caption"
					:for="systemFoldersId"
				>{{ systemFoldersCaption }}</TextSm>
			</div>
		</div>
	`
	});

	const App = ui_vue3.defineComponent({
		name: 'DiskRightsPopupApp',
		components: {
			MemberAdd,
			MemberList,
			StorageOptions
		},
		setup() {
			return {
				TestId
			};
		},
		template: `
		<div class="disk-rights-popup__body" :data-testid="TestId.popup">
			<div class="disk-rights-popup__card">
				<MemberAdd/>
				<MemberList/>
				<StorageOptions/>
			</div>
		</div>
	`
	});

	const ScopeClass = 'disk-rights-popup';
	const disposedPinias = new WeakSet();
	const previousPinias = new WeakMap();
	function findLivingPrevious(pinia) {
		let previous = previousPinias.get(pinia);
		while (previous !== undefined && disposedPinias.has(previous)) {
			previous = previousPinias.get(previous);
		}
		return previous;
	}
	function toTarget(params) {
		return {
			storageId: params.storageId,
			objectId: params.mode === RightsPopupMode.Object ? params.objectId : null,
			isBitrix24: params.isBitrix24
		};
	}
	class RightsPopup {
		#dialog = null;
		#app = null;
		#pinia = null;
		#container = null;
		#title = '';
		#openGeneration = 0;
		#stopSelectorTracking = null;
		#store = null;
		#onClosed = null;
		#savesOfClosed = new Set();
		async open(params) {
			const openGeneration = ++this.#openGeneration;
			const previousSaves = this.#getPreviousSaves();
			if (previousSaves.length > 0) {
				await Promise.all(previousSaves);
				if (!this.#isCurrentOpen(openGeneration)) {
					return;
				}
			}
			const result = await loadRights(params);
			if (!this.#isCurrentOpen(openGeneration)) {
				return;
			}
			if (!result.isLoaded) {
				notifyError(result.errorMessage);
				return;
			}
			const previousDialog = this.#dialog;
			this.#reset();
			previousDialog?.hide();
			const pinia = this.#ensurePinia();
			const store = useRightsStore(pinia);
			store.fill(result.snapshot, toTarget(params));
			this.#store = store;
			this.#onClosed = params.mode === RightsPopupMode.Storage ? params.onClosed ?? null : null;
			this.#title = result.snapshot.title;
			this.#trackSelector(store);
			const container = this.#createDialog();
			this.#mount(container, pinia);
			this.#dialog?.show();
		}
		close() {
			this.#openGeneration += 1;
			if (this.#dialog !== null) {
				this.#dialog.hide();
				return;
			}
			this.#reset();
		}
		#createDialog() {
			const container = main_core.Tag.render`<div class="${ScopeClass}__content"></div>`;
			const dialog = new ui_system_dialog.Dialog({
				title: this.#title,
				content: container,
				hasOverlay: true,
				background: ui_system_dialog.DialogBackground.vibrant,
				closeByClickOutside: true,
				closeByEsc: true,
				events: {
					onShow: () => {},
					onHide: () => {},
					onAfterShow: () => this.#markPopup(),
					onAfterHide: () => {
						if (this.#dialog === dialog) {
							this.#reset();
						}
					}
				}
			});
			this.#dialog = dialog;
			this.#container = container;
			return container;
		}
		#markPopup() {
			const popup = this.#container?.closest('.popup-window');
			if (!popup) {
				return;
			}
			main_core.Dom.addClass(popup, ScopeClass);
			main_core.Dom.attr(popup, 'aria-label', this.#title);
			if (!popup.contains(document.activeElement)) {
				popup.focus();
			}
		}
		#getPopupWindow() {
			const popupNode = this.#container?.closest('.popup-window');
			return popupNode ? main_popup.PopupManager.getPopupById(popupNode.id) : null;
		}
		#trackSelector(store) {
			this.#stopSelectorTracking?.();
			this.#stopSelectorTracking = store.$subscribe(() => this.#getPopupWindow()?.setAutoHide(!store.isSelectorOpen && !store.isLevelMenuOpen), {
				flush: 'sync'
			});
		}
		#ensurePinia() {
			if (this.#pinia === null) {
				const previous = ui_vue3_pinia.getActivePinia();
				this.#pinia = ui_vue3_pinia.createPinia();
				if (previous !== undefined) {
					previousPinias.set(this.#pinia, previous);
				}
			}
			return this.#pinia;
		}
		#mount(container, pinia) {
			const app = ui_vue3.BitrixVue.createApp(App);
			app.use(pinia);
			app.mount(container);
			this.#app = app;
		}
		#unmount() {
			if (this.#app !== null) {
				this.#app.unmount();
				this.#app = null;
			}
			if (this.#pinia !== null) {
				const pinia = this.#pinia;
				this.#pinia = null;
				ui_vue3_pinia.disposePinia(pinia);
				disposedPinias.add(pinia);
				if (ui_vue3_pinia.getActivePinia() === pinia) {
					ui_vue3_pinia.setActivePinia(findLivingPrevious(pinia));
				}
			}
		}
		#getPreviousSaves() {
			const saving = this.#store === null ? null : whenSaved(this.#store);
			return saving === null ? [...this.#savesOfClosed] : [...this.#savesOfClosed, saving];
		}
		#releaseStore() {
			const store = this.#store;
			const onClosed = this.#onClosed;
			this.#store = null;
			this.#onClosed = null;
			if (store === null) {
				return;
			}
			const notify = () => onClosed?.({
				isExtendedRightsChanged: isExtendedRightsChanged(store)
			});
			const saving = whenSaved(store);
			if (saving === null) {
				notify();
				return;
			}
			this.#savesOfClosed.add(saving);
			void saving.then(() => {
				this.#savesOfClosed.delete(saving);
				notify();
			});
		}
		#reset() {
			this.#releaseStore();
			this.#stopSelectorTracking?.();
			this.#stopSelectorTracking = null;
			this.#dialog = null;
			this.#unmount();
			this.#container = null;
			this.#title = '';
		}
		#isCurrentOpen(openGeneration) {
			return this.#openGeneration === openGeneration;
		}
	}

	exports.RightsPopup = RightsPopup;
	exports.RightsPopupMode = RightsPopupMode;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX.Main, BX.UI.System, BX.Vue3, BX.Vue3.Pinia, BX.UI.Accessibility, BX.UI.IconSet, BX.UI, window, BX.UI.EntitySelector, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.Disk.Rights, BX.UI.System.Menu, BX.UI.System.Checkbox.Vue);
//# sourceMappingURL=rights-popup.bundle.js.map
