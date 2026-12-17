/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {};
(function (exports, main_core, main_core_events, main_loader, ui_entitySelector, ui_sidepanel_layout, ui_notification, ui_dialogs_messagebox, ui_a11y, tasks_scrum_dod) {
	'use strict';

	let settingsInstanceSequence = 0;
	const CHECKLIST_SAVE_UNCHANGED = Symbol('checklistSaveUnchanged');
	const UNCHANGED_SAVE_REQUEST = Promise.resolve(null);
	class Settings {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.groupId = parseInt(params.groupId, 10);
			this.taskId = parseInt(params.taskId, 10);
			this.initiator = params.initiator;
			this.resolveChecklistInstance = params.resolveChecklistInstance;
			this.scheduleChecklistRender = params.scheduleChecklistRender;
			this.sidePanelManager = BX.SidePanel.Instance;
			this.typeStorage = new tasks_scrum_dod.TypeStorage();
			this.typeItemNodes = new Map();
			this.typeListNode = null;
			settingsInstanceSequence++;
			this.typeListLabelId = `tasks-scrum-dod-settings-type-list-label-${settingsInstanceSequence}`;
			this.typeNameInputId = `tasks-scrum-dod-settings-type-name-input-${settingsInstanceSequence}`;
			this.typeNameErrorId = `tasks-scrum-dod-settings-type-name-error-${settingsInstanceSequence}`;
			this.nameInput = null;
			this.isTypeFormSubmitting = false;
			this.changed = false;
			this.changedOnClose = false;
			this.slider = null;
			this.directInitiator = null;
			this.externalInitiator = null;
			this.fallbackInitiator = null;
			this.createTypeButton = null;
			this.liveAnnouncer = null;
			this.checklistAccessibilityAdapter = null;
			this.checklistFocusDispatcher = null;
			this.checklistInstance = null;
			this.checklistRoot = null;
			this.checklistContext = null;
			this.checklistGeneration = 0;
			this.checklistLoader = null;
			this.checklistLoadingHost = null;
			this.checklistLoadingForm = null;
			this.checklistReadiness = null;
			this.checklistSaveGeneration = 0;
			this.checklistSaveRequest = null;
			this.checklistSaveBaseline = null;
			this.typeSwitchGeneration = 0;
			this.openingGeneration = 0;
			this.typeMutationSequence = 0;
			this.typeMutationContext = null;
			this.pendingTypeMutations = new Set();
			this.typeMutationJournal = [];
			this.typeMutationBase = null;
			this.typeDataRevision = 0;
			this.typeFetchSequence = 0;
			this.parentListRefreshRequired = false;
			this.typeFormNode = null;
			this.typeForm = null;
			this.removeTypeDialog = null;
			this.onChecklistChanged = this.handleChecklistChanged.bind(this);
		}
		show(directInitiator, fallbackInitiator) {
			this.startOpeningCycle(directInitiator, fallbackInitiator);
			const opened = this.sidePanelManager.open('tasks-scrum-dod-settings-side-panel', {
				cacheable: false,
				width: 1000,
				title: main_core.Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
				focusTrap: {
					initialFocus: [() => this.getActiveTypeFocusTarget(), () => this.createTypeButton?.getContainer(), 'container'],
					restoreFocus: () => {
						return this.getRestoreFocusTarget(this.slider ? this.slider.getContainer() : null, [this.directInitiator, this.externalInitiator, this.fallbackInitiator]);
					}
				},
				contentCallback: slider => {
					this.slider = slider;
					return ui_sidepanel_layout.Layout.createLayout({
						extensions: ['tasks.scrum.dod', 'ui.entity-selector', 'tasks'],
						title: main_core.Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
						content: this.renderContent.bind(this),
						design: {
							section: false
						},
						toolbar: ({
							Button
						}) => {
							this.createTypeButton = new Button({
								color: Button.Color.LIGHT_BORDER,
								text: main_core.Loc.getMessage('TASKS_SCRUM_DOD_BTN_CREATE_TYPE'),
								onclick: button => {
									this.showTypeForm(undefined, button.getContainer());
								}
							});
							const createTypeContainer = this.createTypeButton.getContainer();
							createTypeContainer.setAttribute('data-testid', 'tasks-scrum-dod-type-create');
							this.applyCreateTypeLabel(createTypeContainer, 'TASKS_SCRUM_DOD_TYPE_CREATE_LABEL');
							return [this.createTypeButton];
						},
						buttons: []
					}).then(layout => layout.render());
				},
				events: {
					onLoad: this.onLoadSettings.bind(this),
					onClosing: this.onCloseSettings.bind(this),
					onCloseComplete: this.onCloseSettingsComplete.bind(this),
					onDestroy: this.destroyOpeningCycle.bind(this)
				}
			});
			if (opened === false) {
				this.unsubscribeFromChecklistChanges();
				this.destroyOpeningCycle();
			}
		}
		startOpeningCycle(directInitiator, fallbackInitiator) {
			this.displacePendingTypeMutationUi();
			this.invalidateTypeMutation();
			this.invalidateChecklistLoading();
			this.invalidateChecklistSave();
			this.typeSwitchGeneration++;
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			this.destroyParticipantsSelector();
			this.openingGeneration++;
			this.unsubscribeFromChecklistChanges();
			this.liveAnnouncer?.destroy();
			this.liveAnnouncer = new ui_a11y.LiveAnnouncer();
			this.directInitiator = directInitiator;
			this.externalInitiator = this.isFocusTarget(this.initiator) ? this.initiator : null;
			this.fallbackInitiator = fallbackInitiator;
			this.changed = false;
			this.changedOnClose = false;
			this.slider = null;
			this.node = null;
			this.typeItemNodes = new Map();
			this.typeListNode = null;
			this.createTypeButton = null;
			this.nameInput = null;
			this.isTypeFormSubmitting = false;
			this.typeFormNode = null;
			this.typeForm = null;
			this.removeTypeDialog = null;
			this.subscribeToChecklistChanges();
		}
		destroyOpeningCycle() {
			this.invalidateTypeMutation();
			this.invalidateChecklistLoading();
			this.invalidateChecklistSave();
			this.typeSwitchGeneration++;
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			this.destroyParticipantsSelector();
			this.openingGeneration++;
			this.unsubscribeFromChecklistChanges();
			this.liveAnnouncer?.destroy();
			this.liveAnnouncer = null;
			this.directInitiator = null;
			this.externalInitiator = null;
			this.fallbackInitiator = null;
			this.slider = null;
			this.node = null;
			this.typeItemNodes = new Map();
			this.typeListNode = null;
			this.createTypeButton = null;
			this.nameInput = null;
			this.isTypeFormSubmitting = false;
			this.typeFormNode = null;
			this.typeForm = null;
			this.removeTypeDialog = null;
		}
		subscribeToChecklistChanges() {
			main_core_events.EventEmitter.subscribe('BX.Tasks.CheckListItem:CheckListChanged', this.onChecklistChanged);
		}
		unsubscribeFromChecklistChanges() {
			main_core_events.EventEmitter.unsubscribe('BX.Tasks.CheckListItem:CheckListChanged', this.onChecklistChanged);
		}
		onLoadSettings() {
			if (!main_core.Type.isElementNode(this.node) || this.isEmpty()) {
				return;
			}
			this.buildEditingForm(this.typeStorage.getActiveType(), {
				announceLoaded: false
			});
		}
		onCloseSettings() {
			this.invalidateTypeMutation();
			this.typeSwitchGeneration++;
			this.changedOnClose = this.isChanged();
			if (this.changedOnClose) {
				this.parentListRefreshRequired = true;
			}
			const checklistInProgress = this.isChecklistWorkInProgress();
			const saveRequest = this.changedOnClose ? this.saveSettings(undefined, undefined, {
				skipUnchanged: true
			}) : null;
			const saveUnchanged = saveRequest === UNCHANGED_SAVE_REQUEST;
			const saveState = this.checklistSaveRequest;
			const saveStarted = Boolean(saveRequest && saveState?.promise === saveRequest);
			if (saveStarted) {
				this.acceptChecklistCloseAutosave(saveState, saveRequest);
			}
			this.invalidateChecklistLoading();
			if (!saveStarted) {
				this.releaseOwnedChecklist();
				if (this.changedOnClose && checklistInProgress && !saveUnchanged) {
					this.reportCloseAutosaveSkipped();
				}
			}
			this.unsubscribeFromChecklistChanges();
			if (saveRequest && saveStarted) {
				saveRequest.then(response => {
					if (response) {
						ui_notification.UI.Notification.Center.notify({
							autoHideDelay: 1000,
							content: main_core.Loc.getMessage('TASKS_SCRUM_DOD_SAVE_SETTINGS_NOTIFY')
						});
					}
				}).catch(() => {});
			}
		}
		onCloseSettingsComplete() {
			this.refreshParentList();
		}
		isChecklistWorkInProgress() {
			return Boolean(this.checklistLoadingHost) || Boolean(this.checklistReadiness) || main_core.Type.isElementNode(this.checklistRoot) && main_core.Type.isElementNode(this.node) && this.node.contains(this.checklistRoot);
		}
		reportCloseAutosaveSkipped() {
			console.error('tasks.scrum.dod: settings changes are dropped on close, the checklist is not ready to save');
			this.requestSender.showErrorAlert({
				errors: [{
					message: main_core.Loc.getMessage('TASKS_SCRUM_DOD_SETTINGS_CLOSE_NOT_SAVED') || ''
				}]
			}, undefined, {
				...this.getAlertOptions(),
				targetContainer: document.body
			});
		}
		isEmpty() {
			return this.typeStorage.isEmpty();
		}
		isChanged() {
			return this.changed;
		}
		setChanged() {
			this.changed = true;
		}
		refreshParentList() {
			if (!this.parentListRefreshRequired) {
				return false;
			}
			const currentSlider = this.sidePanelManager.getTopSlider();
			if (!currentSlider || currentSlider.getUrl() !== 'tasks-scrum-dod-list-side-panel') {
				return false;
			}
			this.parentListRefreshRequired = false;
			currentSlider.reload();
			return true;
		}
		commitTypeMutation(record) {
			this.ensureTypeMutationBase();
			const previousActiveTypeId = this.typeStorage.getActiveType()?.getId();
			const revision = ++this.typeDataRevision;
			this.typeMutationJournal.push(Object.freeze({
				...record,
				revision
			}));
			this.applyTypeMutationState(previousActiveTypeId);
			this.setChanged();
			this.changedOnClose = true;
			this.parentListRefreshRequired = true;
		}
		ensureTypeMutationBase() {
			if (this.typeMutationBase === null) {
				this.typeMutationBase = this.snapshotTypeStorage();
			}
		}
		snapshotTypeStorage() {
			const snapshot = new Map();
			this.typeStorage.getTypes().forEach(type => {
				snapshot.set(type.getId(), this.getTypeData(type));
			});
			return snapshot;
		}
		getTypeData(type) {
			return {
				id: type.getId(),
				name: type.getName(),
				sort: type.getSort(),
				dodRequired: type.isDodRequired() ? 'Y' : 'N',
				participants: type.getParticipants().map(([entityId, id]) => ({
					entityId,
					id
				})),
				active: type.isActive() ? 'Y' : 'N'
			};
		}
		cloneTypeDataMap(source) {
			const clone = new Map();
			source.forEach((typeData, id) => {
				clone.set(id, {
					...typeData,
					participants: main_core.Type.isArray(typeData.participants) ? typeData.participants.map(participant => ({
						...participant
					})) : []
				});
			});
			return clone;
		}
		getStableMapKey(map, typeId) {
			return [...map.keys()].find(id => String(id) === String(typeId));
		}
		applyTypeMutationJournal(base, preferredActiveTypeId = null) {
			const result = this.cloneTypeDataMap(base);
			let activeTypeId = main_core.Type.isUndefined(this.getStableMapKey(result, preferredActiveTypeId)) ? [...result.values()].find(typeData => typeData.active === 'Y')?.id : preferredActiveTypeId;
			const records = [...this.typeMutationJournal].sort((first, second) => first.sequence - second.sequence);
			records.forEach(record => {
				const key = this.getStableMapKey(result, record.typeId);
				if (record.kind === 'remove') {
					if (!main_core.Type.isUndefined(key)) {
						result.delete(key);
					}
					if (String(activeTypeId) === String(record.typeId)) {
						activeTypeId = record.fallbackTypeId;
					}
					return;
				}
				if (record.kind === 'change' && main_core.Type.isUndefined(key)) {
					return;
				}
				const previous = main_core.Type.isUndefined(key) ? {} : result.get(key);
				const next = {
					...previous,
					...record.typeData,
					id: record.typeId
				};
				if (!main_core.Type.isUndefined(key) && key !== record.typeId) {
					result.delete(key);
				}
				result.set(record.typeId, next);
				if (next.active === 'Y') {
					activeTypeId = record.typeId;
				}
			});
			if (main_core.Type.isUndefined(this.getStableMapKey(result, activeTypeId))) {
				activeTypeId = result.keys().next().value;
			}
			result.forEach(typeData => {
				typeData.active = String(typeData.id) === String(activeTypeId) ? 'Y' : 'N';
			});
			return this.sortTypeDataMap(result);
		}
		sortTypeDataMap(source) {
			const entries = [...source.entries()].map(([id, typeData], index) => ({
				id,
				typeData,
				index
			}));
			entries.sort((first, second) => {
				const sortDifference = (first.typeData.sort || 0) - (second.typeData.sort || 0);
				return sortDifference === 0 ? first.index - second.index : sortDifference;
			});
			return new Map(entries.map(({
				id,
				typeData
			}) => [id, typeData]));
		}
		getOldestPendingTypeMutationSequence() {
			let oldestSequence = null;
			this.pendingTypeMutations.forEach(context => {
				if (!context.settled && (oldestSequence === null || context.sequence < oldestSequence)) {
					oldestSequence = context.sequence;
				}
			});
			return oldestSequence;
		}
		compactTypeMutationJournal(revisionAtFetchStart, oldestPendingSequenceAtFetchStart) {
			this.typeMutationJournal = this.typeMutationJournal.filter(record => record.revision > revisionAtFetchStart || oldestPendingSequenceAtFetchStart !== null && record.sequence > oldestPendingSequenceAtFetchStart);
		}
		applyCanonicalTypeData(types, revisionAtFetchStart, oldestPendingSequenceAtFetchStart) {
			let canonical = new Map();
			types.forEach(typeData => {
				const type = new tasks_scrum_dod.ItemType(typeData);
				canonical.set(type.getId(), this.getTypeData(type));
			});
			const activeTypeId = [...canonical.values()].find(typeData => typeData.active === 'Y')?.id ?? canonical.keys().next().value;
			canonical.forEach(typeData => {
				typeData.active = String(typeData.id) === String(activeTypeId) ? 'Y' : 'N';
			});
			canonical = this.sortTypeDataMap(canonical);
			this.typeMutationBase = canonical;
			this.compactTypeMutationJournal(revisionAtFetchStart, oldestPendingSequenceAtFetchStart);
			const reconciled = this.applyTypeMutationJournal(canonical);
			this.applyTypeDataMapToStorage(reconciled);
		}
		applyTypeMutationState(previousActiveTypeId) {
			const reconciled = this.applyTypeMutationJournal(this.typeMutationBase, previousActiveTypeId);
			this.applyTypeDataMapToStorage(reconciled);
			this.reconcileCurrentTypeView(previousActiveTypeId);
		}
		applyTypeDataMapToStorage(typeDataMap) {
			const currentTypes = this.typeStorage.getTypes();
			const nextTypes = new Map();
			typeDataMap.forEach((typeData, id) => {
				const currentKey = this.getStableMapKey(currentTypes, id);
				let type = main_core.Type.isUndefined(currentKey) ? null : currentTypes.get(currentKey);
				if (!type) {
					type = new tasks_scrum_dod.ItemType(typeData);
				} else {
					type.setId(typeData.id);
					type.setName(typeData.name);
					type.setSort(typeData.sort);
					type.setDodRequired(typeData.dodRequired);
					type.setParticipants(typeData.participants);
					type.setActive(typeData.active === 'Y');
				}
				nextTypes.set(id, type);
			});
			currentTypes.clear();
			nextTypes.forEach((type, id) => currentTypes.set(id, type));
		}
		reconcileCurrentTypeView(previousActiveTypeId) {
			if (!this.isCurrentTypeViewConnected()) {
				return false;
			}
			this.syncCurrentTypeList();
			const activeType = this.typeStorage.getActiveType();
			const activeTypeChanged = String(activeType?.getId()) !== String(previousActiveTypeId);
			if (this.typeStorage.isEmpty()) {
				if (activeTypeChanged) {
					this.buildEmptyForm();
				}
				return true;
			}
			this.setActiveTypeItem(activeType);
			if (activeTypeChanged) {
				this.buildEditingForm(activeType);
			}
			return true;
		}
		isCurrentTypeViewConnected() {
			return main_core.Type.isElementNode(this.node) && main_core.Type.isElementNode(this.typeListNode) && this.node.isConnected && this.typeListNode.isConnected && this.node.contains(this.typeListNode);
		}
		syncCurrentTypeList() {
			const nextItems = new Map();
			this.typeStorage.getTypes().forEach(type => {
				const existingKey = this.getStableMapKey(this.typeItemNodes, type.getId());
				let item = main_core.Type.isUndefined(existingKey) ? null : this.typeItemNodes.get(existingKey);
				if (!main_core.Type.isElementNode(item) || item.parentElement !== this.typeListNode) {
					item = this.renderTypeItem(type);
				} else {
					this.updateTypeItemNode(type, item);
				}
				this.typeListNode.append(item);
				nextItems.set(type.getId(), item);
			});
			this.typeItemNodes.forEach((item, id) => {
				if (main_core.Type.isUndefined(this.getStableMapKey(nextItems, id))) {
					main_core.Dom.remove(item);
				}
			});
			this.typeItemNodes = nextItems;
		}
		updateTypeItemNode(type, item) {
			const selectButton = item.querySelector('.tasks-scrum-dod-settings-type-name');
			const renameButton = item.querySelector('.tasks-scrum-dod-settings-type-edit');
			const removeButton = item.querySelector('.tasks-scrum-dod-settings-type-remove');
			selectButton.textContent = type.getName();
			selectButton.setAttribute('aria-current', type.isActive() ? 'true' : 'false');
			renameButton.setAttribute('aria-label', this.getTypeActionLabel('TASKS_SCRUM_DOD_TYPE_RENAME_LABEL', type));
			removeButton.setAttribute('aria-label', this.getTypeActionLabel('TASKS_SCRUM_DOD_TYPE_REMOVE_LABEL', type));
			if (type.isActive()) {
				main_core.Dom.addClass(item, 'sidebar-tab-active');
			} else {
				main_core.Dom.removeClass(item, 'sidebar-tab-active');
			}
		}
		handleChecklistChanged(event) {
			const data = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			const instance = this.checklistInstance;
			const root = this.checklistRoot;
			const renderTo = main_core.Type.isFunction(instance?.getRenderTo) ? instance.getRenderTo() : instance?.renderTo;
			if (!data || data.instance !== instance || data.renderTo !== renderTo || this.checklistContext && !this.isChecklistContextCurrent(this.checklistContext) || !main_core.Type.isElementNode(root) || !main_core.Type.isElementNode(renderTo) || !root.contains(renderTo)) {
				return;
			}
			this.setChanged();
		}
		renderContent() {
			const openingGeneration = this.openingGeneration;
			const fetchSequence = ++this.typeFetchSequence;
			const revisionAtFetchStart = this.typeDataRevision;
			const oldestPendingSequenceAtFetchStart = this.getOldestPendingTypeMutationSequence();
			return this.requestSender.getSettings({
				groupId: this.groupId
			}).then(response => {
				if (openingGeneration !== this.openingGeneration || fetchSequence !== this.typeFetchSequence) {
					return document.createElement('div');
				}
				const types = main_core.Type.isArray(response.data.types) ? response.data.types : [];
				this.applyCanonicalTypeData(types, revisionAtFetchStart, oldestPendingSequenceAtFetchStart);
				return this.render(this.typeStorage.getActiveType());
			}).catch(response => {
				if (openingGeneration !== this.openingGeneration || fetchSequence !== this.typeFetchSequence) {
					return document.createElement('div');
				}
				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions());
			});
		}
		render(type) {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum-dod-settings" data-testid="tasks-scrum-dod-settings">
				<div class="tasks-scrum-dod-settings-container">
					<div class="tasks-scrum-dod-settings-container-wrap">
						<div class="tasks-scrum-dod-settings-container-shell">
							${this.renderTypeList()}
							<div class="tasks-scrum-dod-settings-container-sidebar-wrapper">
								${this.renderContainer(type)}
							</div>
						</div>
					</div>
				</div>
			</div>
		`;
			return this.node;
		}
		renderTypeList() {
			this.typeItemNodes = new Map();
			this.typeListNode = main_core.Tag.render`
			<ul
				class="tasks-scrum-dod-settings-type-list"
				aria-labelledby="${this.typeListLabelId}"
				data-testid="tasks-scrum-dod-type-list"
			>
				${[...this.typeStorage.getTypes().values()].map(type => this.renderTypeItem(type))}
			</ul>
		`;
			return main_core.Tag.render`
			<div
				class="tasks-scrum-dod-settings-container-sidebar tasks-scrum-dod-settings-container-sidebar-settings"
			>
				<div class="tasks-scrum-dod-settings-type-list-label" id="${this.typeListLabelId}">
					${main_core.Loc.getMessage('TASKS_SCRUM_DOD_LABEL_TYPES')}
				</div>
				${this.typeListNode}
			</div>
		`;
		}
		renderTypeItem(type) {
			const itemClass = type.isActive() ? 'sidebar-tab sidebar-tab-active' : 'sidebar-tab';
			const selectTestId = this.getTypeTestId('select', type);
			const renameTestId = this.getTypeTestId('rename', type);
			const removeTestId = this.getTypeTestId('remove', type);
			const item = main_core.Tag.render`
			<li
				class="${itemClass}"
				data-testid="${this.getTypeTestId('item', type)}"
			>
				<button
					type="button"
					class="tasks-scrum-dod-settings-type-name"
					aria-current="${type.isActive() ? 'true' : 'false'}"
					data-testid="${selectTestId}"
				>
					${main_core.Text.encode(type.getName())}
				</button>
				<button
					type="button"
					class="tasks-scrum-dod-settings-type-edit"
					data-testid="${renameTestId}"
				></button>
				<button
					type="button"
					class="tasks-scrum-dod-settings-type-remove"
					data-testid="${removeTestId}"
				></button>
			</li>
		`;
			const selectButton = item.querySelector(`[data-testid="${selectTestId}"]`);
			const renameButton = item.querySelector(`[data-testid="${renameTestId}"]`);
			const removeButton = item.querySelector(`[data-testid="${removeTestId}"]`);
			renameButton.setAttribute('aria-label', this.getTypeActionLabel('TASKS_SCRUM_DOD_TYPE_RENAME_LABEL', type));
			removeButton.setAttribute('aria-label', this.getTypeActionLabel('TASKS_SCRUM_DOD_TYPE_REMOVE_LABEL', type));
			this.typeItemNodes.set(type.getId(), item);
			main_core.Event.bind(selectButton, 'click', event => {
				this.switchType(type, false, event.currentTarget);
			});
			main_core.Event.bind(renameButton, 'click', event => {
				this.showTypeForm(type, event.currentTarget);
			});
			main_core.Event.bind(removeButton, 'click', event => {
				this.showRemoveTypeConfirmation(type, event.currentTarget);
			});
			return item;
		}
		getTypeTestId(action, type) {
			return `tasks-scrum-dod-type-${action}-${type.getId()}`;
		}
		getTypeActionLabel(messageId, type) {
			return main_core.Loc.getMessage(messageId, {
				'#NAME#': type.getName()
			}) || '';
		}
		applyCreateTypeLabel(button, messageId) {
			const label = main_core.Loc.getMessage(messageId) || '';
			if (main_core.Type.isElementNode(button) && label) {
				button.setAttribute('aria-label', label);
			}
		}
		renderContainer(type) {
			if (this.typeStorage.isEmpty()) {
				return this.renderEmptyForm();
			} else {
				return this.renderEditingForm(type);
			}
		}
		renderEditingForm(type) {
			return main_core.Tag.render`
			<div class="ui-form">
				<div class="ui-form-row">
					<div class="ui-form-content">
						${this.renderRequiredOption(type)}
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-content">
						${this.renderParticipantsSelector()}
					</div>
				</div>
				<div class="ui-form-row">
					<div
						class="ui-form-content ui-form-content-dod-list"
						data-testid="tasks-scrum-dod-settings-checklist"
					></div>
				</div>
			</div>
		`;
		}
		renderEmptyForm() {
			const node = main_core.Tag.render`
			<div class="ui-form">
				<div class="ui-form-row">
					<div class="ui-form-content">
						<div class="ui-form-row">
							<div class="ui-ctl-label-text">
								${main_core.Loc.getMessage('TASKS_SCRUM_CREATE_TYPE_PROMPT')}
							</div>
							<button
								type="button"
								class="tasks-scrum-dod-settings-empty-add"
								data-testid="tasks-scrum-dod-type-add"
							>
								${main_core.Loc.getMessage('TASKS_SCRUM_DOD_BTN_CREATE_TYPE')}
							</button>
						</div>
					</div>
				</div>
			</div>
		`;
			const addButton = node.querySelector('[data-testid="tasks-scrum-dod-type-add"]');
			this.applyCreateTypeLabel(addButton, 'TASKS_SCRUM_DOD_TYPE_CREATE_FIRST_LABEL');
			main_core.Event.bind(addButton, 'click', event => {
				this.showTypeForm(undefined, event.currentTarget);
			});
			return node;
		}
		renderRequiredOption(type) {
			const node = main_core.Tag.render`
			<div class="ui-form-row">
				<label class="ui-ctl ui-ctl-checkbox">
					<input
						type="checkbox"
						class="ui-ctl-element ui-form-content-required-option"
						data-testid="tasks-scrum-dod-required-option"
					>
					<div class="ui-ctl-label-text">
						${main_core.Loc.getMessage('TASKS_SCRUM_DOD_OPTIONS_REQUIRED_LABEL')}
					</div>
				</label>
			</div>
		`;
			const checkbox = node.querySelector('.ui-form-content-required-option');
			checkbox.checked = type.isDodRequired();
			main_core.Event.bind(checkbox, 'click', () => {
				this.setChanged();
				this.updateActiveType();
			});
			return node;
		}
		renderParticipantsSelector() {
			return ''; //todo tmp
		}
		renderTypeForm(type) {
			const name = type ? type.getName() : '';
			this.isTypeFormSubmitting = false;
			this.typeFormNode = main_core.Tag.render`
			<div class="tasks-scrum-dod-settings-type-form" data-testid="tasks-scrum-dod-type-form">
				<label
					class="ui-ctl-label-text tasks-scrum-dod-settings-type-name-label"
					for="${this.typeNameInputId}"
				>
					${main_core.Loc.getMessage('TASKS_SCRUM_DOD_TYPE_NAME_LABEL')}
				</label>
				<div
					class="ui-alert ui-alert-danger tasks-scrum-dod-settings-type-error --hidden"
					id="${this.typeNameErrorId}"
					data-testid="tasks-scrum-dod-type-name-error"
				>
					<span class="ui-alert-message"></span>
				</div>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<input
						type="text"
						class="ui-ctl-element"
						id="${this.typeNameInputId}"
						placeholder="${main_core.Loc.getMessage('TASKS_SCRUM_DOD_POPUP_INPUT_PLACEHOLDER')}"
						value="${main_core.Text.encode(name)}"
						aria-describedby="${this.typeNameErrorId}"
						aria-invalid="false"
						data-testid="tasks-scrum-dod-type-name-input"
					>
				</div>
			</div>
		`;
			this.nameInput = this.typeFormNode.querySelector('input');
			const formNode = this.typeFormNode;
			const nameInput = this.nameInput;
			main_core.Event.bind(nameInput, 'input', () => {
				this.hideTypeFormError(formNode, nameInput);
			});
			main_core.Event.bind(nameInput, 'keydown', event => {
				if (event.key !== 'Enter' || event.isComposing) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.hideTypeFormError(formNode, nameInput);
				this.onOkTypeForm(type, event.currentTarget, {
					formNode,
					nameInput
				});
			});
			return this.typeFormNode;
		}
		initParticipantsSelector(type) {
			const participantsSelectorContainer = this.node.querySelector('.tasks-scrum-dod-settings-user-selector');
			if (main_core.Type.isNil(participantsSelectorContainer)) {
				return;
			}
			const selectorId = 'tasks-scrum-dod-settings-participants-selector-' + type.getId();

			// todo change to scrum-user provider
			this.participantsSelector = new ui_entitySelector.TagSelector({
				id: selectorId,
				dialogOptions: {
					id: selectorId,
					context: 'TASKS',
					preselectedItems: this.typeStorage.getActiveType().getParticipants(),
					entities: [{
						id: 'user',
						options: {
							inviteEmployeeLink: false,
							analyticsSource: 'tasks'
						}
					}, {
						id: 'project-roles',
						options: {
							projectId: this.groupId
						},
						dynamicLoad: true
					}]
				}
			});
			this.participantsSelector.renderTo(participantsSelectorContainer);
		}
		destroyParticipantsSelector() {
			this.participantsSelector?.getDialog()?.destroy();
			this.participantsSelector = null;
		}
		buildEditingForm(type, options = {}) {
			this.invalidateChecklistSave();
			this.invalidateChecklistLoading();
			const announceLoaded = options.announceLoaded !== false;
			const container = this.node.querySelector('.tasks-scrum-dod-settings-container-sidebar-wrapper');
			const previousListContainer = container.querySelector('.ui-form-content-dod-list');
			const editingForm = this.renderEditingForm(type);
			const listContainer = editingForm.querySelector('.ui-form-content-dod-list');
			const checklistContext = this.createChecklistContext(type.getId());
			const previousRoot = this.checklistRoot;
			const previousInstance = this.checklistInstance;
			if (main_core.Type.isElementNode(previousListContainer) && main_core.Type.isElementNode(previousRoot) && previousInstance && previousListContainer.contains(previousRoot) && this.isExactChecklistOwnership(previousRoot, previousInstance)) {
				listContainer.append(previousRoot);
			} else if (previousRoot || previousInstance) {
				this.releaseOwnedChecklist();
				this.destroyChecklistAccessibilityAdapter();
			}
			container.replaceChildren(editingForm);
			this.initParticipantsSelector(type);
			const generation = this.startChecklistLoading(listContainer);
			this.restoreFocusIfLost(this.getTypeSelectButton(type));
			this.requestSender.getChecklist({
				groupId: this.groupId,
				typeId: type.getId()
			}).then(response => {
				if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
					return null;
				}
				return this.runChecklistRender(async () => {
					if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
						return;
					}
					const isReady = await this.waitForChecklistReadiness(listContainer);
					if (!isReady) {
						this.finishFailedChecklistMount(generation, listContainer, checklistContext, 'readiness');
						return;
					}
					if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
						return;
					}
					const root = this.createChecklistStagingRoot(listContainer);
					try {
						await this.executeChecklistHtml(root, response.data.html);
						if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							return;
						}
						const instance = await this.resolveRenderedChecklist(root, 'SCRUM_ENTITY');
						if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							return;
						}
						if (!instance || !this.replaceOwnedChecklist(root, instance, listContainer, checklistContext)) {
							const reason = instance ? 'ownership' : 'instance';
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							this.finishFailedChecklistMount(generation, listContainer, checklistContext, reason);
							return;
						}
						this.captureChecklistSaveBaseline(checklistContext, instance);
						this.finishChecklistLoading(generation, listContainer);
						this.restoreFocusIfLost(this.getTypeSelectButton(type));
						if (announceLoaded) {
							this.liveAnnouncer?.announce(main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOADED_ANNOUNCEMENT') || '', 'polite');
						}
					} catch (error) {
						this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
						main_core.Dom.remove(root);
						throw error;
					}
				});
			}).catch(response => {
				if (!this.isChecklistGenerationCurrent(generation, listContainer)) {
					return;
				}
				this.finishChecklistLoading(generation, listContainer);
				this.restoreLastGoodChecklistForm(checklistContext);
				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions());
			});
		}
		finishFailedChecklistMount(generation, host, failedContext, reason) {
			const isCurrent = this.isChecklistGenerationCurrent(generation, host);
			this.finishChecklistLoading(generation, host);
			this.restoreLastGoodChecklistForm(failedContext);
			if (isCurrent) {
				this.reportChecklistMountFailure(reason);
			}
		}
		reportChecklistMountFailure(reason) {
			console.error(`tasks.scrum.dod: settings checklist is not mounted (${reason})`);
			const message = main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOAD_FAILED') || '';
			this.liveAnnouncer?.announce(message, 'assertive');
			this.requestSender.showErrorAlert({
				errors: [{
					message
				}]
			}, undefined, this.getAlertOptions());
		}
		destroyChecklistAccessibilityAdapter() {
			this.checklistAccessibilityAdapter?.destroy();
			this.checklistAccessibilityAdapter = null;
		}
		runChecklistRender(render) {
			return main_core.Type.isFunction(this.scheduleChecklistRender) ? this.scheduleChecklistRender(render) : Promise.resolve().then(render);
		}
		createChecklistStagingRoot(host) {
			const root = host.ownerDocument.createElement('div');
			root.hidden = true;
			root.setAttribute('inert', '');
			root.setAttribute('aria-hidden', 'true');
			root.dataset.checklistGeneration = String(this.checklistGeneration);
			host.ownerDocument.body.insertBefore(root, host.ownerDocument.body.firstChild);
			return root;
		}
		executeChecklistHtml(root, html) {
			const ownerRuntime = root?.ownerDocument?.defaultView?.BX?.Runtime;
			const runtime = main_core.Type.isFunction(ownerRuntime?.html) ? ownerRuntime : main_core.Runtime;
			return runtime.html(root, html);
		}
		resolveRenderedChecklist(root, entityType) {
			if (!main_core.Type.isFunction(this.resolveChecklistInstance)) {
				return Promise.resolve(null);
			}
			return this.waitForChecklistReadiness(root).then(isReady => isReady ? this.resolveChecklistInstance(root, entityType) : null);
		}
		waitForChecklistReadiness(node) {
			const ownerWindow = node?.ownerDocument?.defaultView;
			const ready = ownerWindow?.BX?.ready;
			if (!main_core.Type.isFunction(ready)) {
				return Promise.resolve(false);
			}
			this.cancelChecklistReadiness();
			return new Promise((resolve, reject) => {
				const readiness = {
					node,
					settled: false,
					cancel: () => {
						if (readiness.settled) {
							return;
						}
						readiness.settled = true;
						if (this.checklistReadiness === readiness) {
							this.checklistReadiness = null;
						}
						resolve(false);
					}
				};
				this.checklistReadiness = readiness;
				const settle = callback => {
					if (readiness.settled) {
						return;
					}
					readiness.settled = true;
					if (this.checklistReadiness === readiness) {
						this.checklistReadiness = null;
					}
					try {
						callback();
					} catch (error) {
						reject(error);
					}
				};
				try {
					ready.call(ownerWindow.BX, () => {
						if (readiness.settled) {
							return;
						}
						settle(() => resolve(true));
					});
				} catch (error) {
					settle(() => reject(error));
				}
			});
		}
		cancelChecklistReadiness() {
			this.checklistReadiness?.cancel();
			this.checklistReadiness = null;
		}
		getChecklistCandidate(root) {
			const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
			if (!main_core.Type.isElementNode(root) || !checklistClass || !main_core.Type.isFunction(checklistClass.getInstanceByNode)) {
				return null;
			}
			const renderTargets = root.querySelectorAll('[id^="checklistArea_"]');
			return renderTargets.length === 1 ? checklistClass.getInstanceByNode(renderTargets[0]) : null;
		}
		startChecklistLoading(host) {
			this.cancelChecklistReadiness();
			this.clearChecklistLoader();
			const generation = ++this.checklistGeneration;
			this.checklistLoadingHost = host;
			this.checklistLoader = this.showLoader(host);
			host.setAttribute('aria-busy', 'true');
			this.lockChecklistLoadingForm(host);
			return generation;
		}
		finishChecklistLoading(generation, host) {
			if (this.isChecklistGenerationCurrent(generation, host)) {
				this.clearChecklistLoader();
			}
		}
		restoreLastGoodChecklistForm(failedContext) {
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			const context = this.checklistContext;
			if (!main_core.Type.isElementNode(root) || !instance || !context || this.isChecklistContextEqual(context, failedContext) || !this.isExactChecklistOwnership(root, instance)) {
				return false;
			}
			const types = this.typeStorage.getTypes();
			const typeKey = this.getStableMapKey(types, context.typeId);
			const type = main_core.Type.isUndefined(typeKey) ? null : types.get(typeKey);
			const container = this.node?.querySelector('.tasks-scrum-dod-settings-container-sidebar-wrapper');
			if (!type || !main_core.Type.isElementNode(container)) {
				return false;
			}
			const editingForm = this.renderEditingForm(type);
			const listContainer = editingForm.querySelector('.ui-form-content-dod-list');
			listContainer.append(root);
			container.replaceChildren(editingForm);
			this.typeStorage.setActiveType(type);
			this.setActiveTypeItem(type);
			this.initParticipantsSelector(type);
			this.restoreFocusIfLost(this.getTypeSelectButton(type));
			return true;
		}
		invalidateChecklistLoading() {
			this.checklistGeneration++;
			this.cancelChecklistReadiness();
			this.clearChecklistLoader();
		}
		clearChecklistLoader() {
			this.checklistLoader?.hide();
			this.checklistLoadingHost?.removeAttribute('aria-busy');
			this.unlockChecklistLoadingForm();
			this.checklistLoader = null;
			this.checklistLoadingHost = null;
		}
		lockChecklistLoadingForm(host) {
			const editingForm = main_core.Type.isElementNode(host) ? host.closest('.ui-form') : null;
			if (!main_core.Type.isElementNode(editingForm) || editingForm.hasAttribute('inert')) {
				return;
			}
			this.checklistLoadingForm = editingForm;
			editingForm.setAttribute('inert', '');
			editingForm.setAttribute('aria-busy', 'true');
		}
		unlockChecklistLoadingForm() {
			const editingForm = this.checklistLoadingForm;
			this.checklistLoadingForm = null;
			if (!main_core.Type.isElementNode(editingForm)) {
				return;
			}
			editingForm.removeAttribute('inert');
			editingForm.removeAttribute('aria-busy');
		}
		isChecklistGenerationCurrent(generation, host) {
			return generation === this.checklistGeneration && this.checklistLoadingHost === host && main_core.Type.isElementNode(this.node) && this.node.contains(host);
		}
		replaceOwnedChecklist(root, instance, host, checklistContext) {
			if (!this.isChecklistCandidateOwned(root, instance) || !this.isChecklistContextCurrent(checklistContext) || !main_core.Type.isElementNode(this.node) || !this.node.contains(host)) {
				return false;
			}
			const adapter = new tasks_scrum_dod.ChecklistAccessibilityAdapter();
			if (!adapter.mount(root, instance, this.getChecklistFocusDispatcher())) {
				adapter.destroy();
				return false;
			}
			const previousRoot = this.checklistRoot;
			const previousInstance = this.checklistInstance;
			if ((previousRoot || previousInstance) && (!main_core.Type.isElementNode(previousRoot) || !previousInstance || !this.isExactChecklistOwnership(previousRoot, previousInstance))) {
				adapter.destroy();
				return false;
			}
			const focusContext = this.captureChecklistFocusContext(previousRoot, previousInstance);
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			main_core.Dom.append(root, host);
			root.hidden = false;
			root.removeAttribute('inert');
			root.removeAttribute('aria-hidden');
			this.checklistRoot = root;
			this.checklistInstance = instance;
			this.checklistContext = checklistContext;
			this.checklistAccessibilityAdapter = adapter;
			if (main_core.Type.isElementNode(previousRoot) && previousRoot !== root) {
				main_core.Dom.remove(previousRoot);
			}
			this.restoreChecklistFocus(focusContext, root, instance);
			return true;
		}
		isChecklistCandidateOwned(root, instance) {
			return main_core.Type.isFunction(this.resolveChecklistInstance) && this.resolveChecklistInstance(root, 'SCRUM_ENTITY') === instance;
		}
		isChecklistOwnershipForSave(root, instance) {
			return main_core.Type.isFunction(this.resolveChecklistInstance) && this.resolveChecklistInstance(root, 'SCRUM_ENTITY', {
				ignorePendingRemoval: true
			}) === instance;
		}
		isChecklistInstanceAttached(root, instance) {
			const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
			if (!main_core.Type.isElementNode(root) || !instance || !main_core.Type.isFunction(instance.getRenderTo) || !checklistClass || !main_core.Type.isFunction(checklistClass.getInstanceByNode)) {
				return false;
			}
			const renderTo = instance.getRenderTo();
			return main_core.Type.isElementNode(renderTo) && root.contains(renderTo) && checklistClass.getInstanceByNode(renderTo) === instance;
		}
		releaseChecklistCandidate(root, instance) {
			if (!this.isChecklistInstanceAttached(root, instance)) {
				return false;
			}
			this.finishChecklistEditing(instance);
			if (main_core.Type.isFunction(instance.destroy)) {
				instance.destroy();
			}
			return true;
		}
		releaseOwnedChecklist(options = {}) {
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			const adapter = this.checklistAccessibilityAdapter;
			this.checklistRoot = null;
			this.checklistInstance = null;
			this.checklistContext = null;
			this.checklistSaveBaseline = null;
			if (adapter?.root === root && adapter.instance === instance) {
				adapter.destroy();
				this.checklistAccessibilityAdapter = null;
			}
			if (!this.isChecklistInstanceAttached(root, instance)) {
				return false;
			}
			if (options.finishEditing !== false) {
				this.finishChecklistEditing(instance);
			}
			if (main_core.Type.isFunction(instance.destroy)) {
				instance.destroy();
			}
			return true;
		}
		isExactChecklistOwnership(root, instance) {
			return this.isChecklistCandidateOwned(root, instance);
		}
		createChecklistContext(typeId) {
			if (!main_core.Type.isInteger(typeId) && !main_core.Type.isStringFilled(typeId)) {
				return null;
			}
			return Object.freeze({
				openingGeneration: this.openingGeneration,
				groupId: this.groupId,
				typeId
			});
		}
		isChecklistContextEqual(first, second) {
			return Boolean(first && second) && first.openingGeneration === second.openingGeneration && first.groupId === second.groupId && String(first.typeId) === String(second.typeId);
		}
		isChecklistContextCurrent(context) {
			const activeTypeId = this.typeStorage.getActiveType()?.getId();
			return this.isChecklistContextEqual(context, this.createChecklistContext(activeTypeId));
		}
		finishChecklistEditing(instance) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			if (main_core.Type.isFunction(tree?.disableAllUpdateModes)) {
				tree.disableAllUpdateModes();
			}
		}
		getChecklistFocusDispatcher() {
			if (!this.checklistFocusDispatcher) {
				this.checklistFocusDispatcher = new tasks_scrum_dod.ChecklistFocusDispatcher({
					getActiveElement: () => this.getActiveElement(),
					isFocusTarget: element => this.isFocusTarget(element),
					getFallbackTarget: () => this.getTypeSelectButton(this.typeStorage.getActiveType())
				});
			}
			return this.checklistFocusDispatcher;
		}
		captureChecklistFocusContext(root, instance) {
			return this.getChecklistFocusDispatcher().captureFocusContext(root, instance);
		}
		getChecklistFocusDescriptor(element, root) {
			return this.getChecklistFocusDispatcher().getFocusDescriptor(element, root);
		}
		restoreChecklistFocus(context, root, instance) {
			this.getChecklistFocusDispatcher().restoreFocus(context, root, instance);
		}
		buildEmptyForm() {
			const container = this.cleanTypeForm();
			main_core.Dom.append(this.renderEmptyForm(), container);
		}
		showTypeForm(type, initiator) {
			this.displacePendingTypeMutationUi();
			this.invalidateTypeMutation();
			const title = main_core.Type.isUndefined(type) ? main_core.Loc.getMessage('TASKS_SCRUM_DOD_POPUP_TITLE_CREATE') : main_core.Loc.getMessage('TASKS_SCRUM_DOD_POPUP_TITLE_EDIT');
			const formNode = this.renderTypeForm(type);
			const nameInput = this.nameInput;
			let typeForm = null;
			typeForm = new ui_dialogs_messagebox.MessageBox({
				popupOptions: this.getDefaultPopupOptions(initiator, title, () => typeForm.getPopupWindow().getPopupContainer(), () => nameInput),
				title,
				message: formNode,
				modal: true,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Type.isUndefined(type) ? main_core.Loc.getMessage('TASKS_SCRUM_DOD_BTN_CREATE_TYPE') : main_core.Loc.getMessage('TASKS_SCRUM_DOD_BTN_SAVE'),
				onOk: (messageBox, button) => this.onOkTypeForm(type, button.getContainer(), {
					dialog: messageBox,
					formNode,
					nameInput
				})
			});
			this.typeForm = typeForm;
			this.typeFormNode = formNode;
			this.nameInput = nameInput;
			typeForm.getOkButton().getContainer().setAttribute('data-testid', 'tasks-scrum-dod-type-form-save');
			typeForm.getCancelButton().getContainer().setAttribute('data-testid', 'tasks-scrum-dod-type-form-cancel');
			const popup = typeForm.getPopupWindow();
			popup.subscribe('onAfterShow', () => {
				if (!this.isTypeFormIdentityCurrent(typeForm, formNode, nameInput)) {
					return;
				}
				const length = nameInput.value.length;
				nameInput.setSelectionRange(length, length);
			});
			popup.subscribe('onClose', () => this.releaseTypeForm(typeForm, formNode, nameInput));
			typeForm.show();
		}
		onOkTypeForm(type, initiator, source = {}) {
			const dialog = source.dialog || this.typeForm;
			const formNode = source.formNode || this.typeFormNode;
			const nameInput = source.nameInput || this.nameInput;
			if (!this.isTypeFormIdentityCurrent(dialog, formNode, nameInput)) {
				return;
			}
			if (this.isTypeFormSubmitting) {
				return;
			}
			if (!nameInput.value.trim()) {
				this.showTypeFormError(main_core.Loc.getMessage('TASKS_SCRUM_DOD_POPUP_EMPTY_NAME'), formNode, nameInput);
				dialog.getOkButton().setDisabled(false);
				nameInput.focus();
				return;
			}
			this.isTypeFormSubmitting = true;
			const mutationContext = this.startTypeMutation(main_core.Type.isUndefined(type) ? 'create' : 'change', {
				dialogOwner: 'form',
				dialog,
				formNode,
				nameInput,
				type,
				initiator
			});
			const candidateName = nameInput.value;
			mutationContext.candidateName = candidateName;
			if (main_core.Type.isUndefined(type)) {
				const skipPrevious = mutationContext.typeStorage.isEmpty();
				this.createType(candidateName, initiator, mutationContext).then(createdType => {
					if (!this.isTypeMutationContextCurrent(mutationContext)) {
						return;
					}
					if (!createdType) {
						this.restoreTypeFormAfterError(mutationContext);
						return;
					}
					this.addTypeItem(createdType);
					this.switchType(createdType, skipPrevious);
					this.closeTypeForm(mutationContext);
					this.focusTypeSelectButton(createdType);
				});
			} else {
				this.changeType(type, candidateName, initiator, mutationContext).then(changedType => {
					if (!this.isTypeMutationContextCurrent(mutationContext)) {
						return;
					}
					if (!changedType) {
						this.restoreTypeFormAfterError(mutationContext);
						return;
					}
					this.changeTypeItem(changedType);
					this.switchType(changedType);
					this.closeTypeForm(mutationContext);
					this.focusTypeSelectButton(changedType);
				});
			}
		}
		closeTypeForm(mutationContext) {
			const dialog = mutationContext?.dialog || this.typeForm;
			if (mutationContext && !this.isTypeMutationContextCurrent(mutationContext)) {
				return;
			}
			dialog?.close();
		}
		restoreTypeFormAfterError(mutationContext) {
			if (mutationContext && !this.isTypeMutationContextCurrent(mutationContext)) {
				return;
			}
			const dialog = mutationContext?.dialog || this.typeForm;
			this.isTypeFormSubmitting = false;
			dialog?.getOkButton().setDisabled(false);
		}
		showTypeFormError(message, formNode, nameInput) {
			const exactFormNode = formNode || this.typeFormNode;
			const exactNameInput = nameInput || this.nameInput;
			if (formNode && (this.typeFormNode !== formNode || this.nameInput !== nameInput)) {
				return;
			}
			const alertNode = exactFormNode.querySelector('.ui-alert');
			alertNode.querySelector('.ui-alert-message').textContent = message;
			main_core.Dom.removeClass(alertNode, '--hidden');
			exactNameInput.setAttribute('aria-invalid', 'true');
			this.liveAnnouncer?.announce(message, 'assertive');
		}
		hideTypeFormError(formNode, nameInput) {
			const exactFormNode = formNode || this.typeFormNode;
			const exactNameInput = nameInput || this.nameInput;
			if (formNode && (this.typeFormNode !== formNode || this.nameInput !== nameInput)) {
				return;
			}
			const alertNode = exactFormNode.querySelector('.ui-alert');
			main_core.Dom.addClass(alertNode, '--hidden');
			exactNameInput.setAttribute('aria-invalid', 'false');
		}
		isTypeFormIdentityCurrent(dialog, formNode, nameInput) {
			return this.typeForm === dialog && this.typeFormNode === formNode && this.nameInput === nameInput;
		}
		releaseTypeForm(dialog, formNode, nameInput) {
			if (this.typeMutationContext?.dialog === dialog) {
				this.invalidateTypeMutation(this.typeMutationContext);
			}
			if (!this.isTypeFormIdentityCurrent(dialog, formNode, nameInput)) {
				return;
			}
			this.typeForm = null;
			this.typeFormNode = null;
			this.nameInput = null;
			this.isTypeFormSubmitting = false;
		}
		startTypeMutation(kind, options = {}) {
			this.displacePendingTypeMutationUi();
			this.invalidateTypeMutation();
			this.ensureTypeMutationBase();
			const type = options.type;
			const types = this.typeStorage.getTypes();
			const typeItem = type ? this.getTypeItem(type) : null;
			const context = {
				sequence: ++this.typeMutationSequence,
				kind,
				openingGeneration: this.openingGeneration,
				groupId: this.groupId,
				requestSender: this.requestSender,
				typeStorage: this.typeStorage,
				types,
				typeEntries: [...types.entries()],
				activeType: this.typeStorage.getActiveType(),
				node: this.node,
				typeListNode: this.typeListNode,
				contentContainer: this.node?.querySelector('.tasks-scrum-dod-settings-container-sidebar-wrapper') || null,
				liveAnnouncer: this.liveAnnouncer,
				dialogOwner: options.dialogOwner || null,
				dialog: options.dialog || null,
				formNode: options.formNode || null,
				nameInput: options.nameInput || null,
				type: type || null,
				typeId: type?.getId(),
				typeName: type?.getName(),
				typeItem,
				typeWasStored: Boolean(type && types.get(type.getId()) === type),
				initiator: options.initiator || null,
				alertOptions: this.getAlertOptions(options.initiator),
				loader: null,
				settled: false,
				uiDisplaced: false
			};
			this.typeMutationContext = context;
			this.pendingTypeMutations.add(context);
			return context;
		}
		displacePendingTypeMutationUi() {
			this.pendingTypeMutations.forEach(context => {
				if (!context.settled) {
					context.uiDisplaced = true;
				}
			});
		}
		isTypeMutationContextCurrent(context) {
			if (!context || this.typeMutationContext !== context || context.sequence !== this.typeMutationSequence || context.openingGeneration !== this.openingGeneration || context.groupId !== this.groupId || context.requestSender !== this.requestSender || context.typeStorage !== this.typeStorage || context.types !== this.typeStorage.getTypes() || context.node !== this.node || context.typeListNode !== this.typeListNode || context.liveAnnouncer !== this.liveAnnouncer) {
				return false;
			}
			if (context.contentContainer && context.contentContainer !== this.node?.querySelector('.tasks-scrum-dod-settings-container-sidebar-wrapper')) {
				return false;
			}
			if (context.dialogOwner === 'form') {
				return this.isTypeFormIdentityCurrent(context.dialog, context.formNode, context.nameInput);
			}
			if (context.dialogOwner === 'remove') {
				return this.removeTypeDialog === context.dialog;
			}
			return true;
		}
		isTypeMutationTargetCurrent(context) {
			if (!this.isTypeMutationContextCurrent(context) || this.typeStorage.getActiveType() !== context.activeType || context.types.size !== context.typeEntries.length || context.typeEntries.some(([id, type]) => context.types.get(id) !== type)) {
				return false;
			}
			if (!context.type) {
				return context.dialogOwner !== 'form' || context.nameInput.value === context.candidateName;
			}
			if (context.dialogOwner === 'form' && context.nameInput.value !== context.candidateName) {
				return false;
			}
			if (context.type.getId() !== context.typeId || context.type.getName() !== context.typeName) {
				return false;
			}
			if (context.typeWasStored && context.types.get(context.type.getId()) !== context.type) {
				return false;
			}
			if (context.typeItem && this.getTypeItem(context.type) !== context.typeItem) {
				return false;
			}
			return true;
		}
		invalidateTypeMutation(context = this.typeMutationContext) {
			if (!context || this.typeMutationContext !== context) {
				return false;
			}
			this.typeMutationContext = null;
			context.loader?.hide();
			context.loader = null;
			return true;
		}
		finishTypeMutationLoader(context) {
			context.loader?.hide();
			context.loader = null;
		}
		finishTypeMutation(context) {
			context.settled = true;
			this.pendingTypeMutations.delete(context);
			if (this.pendingTypeMutations.size === 0) {
				this.refreshParentList();
			}
		}
		getTypeMutationErrorOptions(context) {
			if (this.isTypeMutationContextCurrent(context)) {
				return context.alertOptions;
			}
			if (context.uiDisplaced) {
				return null;
			}
			return {
				...context.alertOptions,
				targetContainer: document.body
			};
		}
		reportTypeMutationError(context, response) {
			const alertOptions = this.getTypeMutationErrorOptions(context);
			if (!alertOptions) {
				console.error(`tasks.scrum.dod: type ${context.kind} failed on a displaced surface`, response);
				return;
			}
			context.requestSender.showErrorAlert(response, undefined, alertOptions);
		}
		getMutationTypeData(typeData, typeId, fallbackName) {
			const result = {
				id: typeId
			};
			if (main_core.Type.isString(typeData?.name)) {
				result.name = typeData.name;
			} else if (main_core.Type.isString(fallbackName)) {
				result.name = fallbackName;
			}
			if (main_core.Type.isInteger(typeData?.sort)) {
				result.sort = typeData.sort;
			}
			if (main_core.Type.isString(typeData?.dodRequired)) {
				result.dodRequired = typeData.dodRequired;
			}
			if (main_core.Type.isArray(typeData?.participants)) {
				result.participants = typeData.participants;
			}
			if (main_core.Type.isString(typeData?.active)) {
				result.active = typeData.active;
			}
			return result;
		}
		reconcileType(typeData, stableTypeId, fallbackName, context) {
			const responseTypeId = main_core.Type.isPlainObject(typeData) ? typeData.id : null;
			const typeId = main_core.Type.isNil(stableTypeId) ? responseTypeId : stableTypeId;
			if (main_core.Type.isNil(typeId)) {
				return null;
			}
			this.commitTypeMutation({
				sequence: context.sequence,
				kind: context.kind,
				typeId,
				typeData: this.getMutationTypeData(typeData, typeId, fallbackName)
			});
			const currentKey = this.getStableMapKey(this.typeStorage.getTypes(), typeId);
			return main_core.Type.isUndefined(currentKey) ? null : this.typeStorage.getTypes().get(currentKey);
		}
		createType(name, initiator, inputContext) {
			const context = inputContext || this.startTypeMutation('create', {
				initiator
			});
			if (!this.isTypeMutationTargetCurrent(context) || !main_core.Type.isElementNode(context.contentContainer)) {
				this.finishTypeMutation(context);
				return Promise.resolve(null);
			}
			context.loader = this.showLoader(context.contentContainer);
			return context.requestSender.createType({
				groupId: context.groupId,
				name,
				sort: context.types.size + 1
			}).then(response => {
				this.finishTypeMutationLoader(context);
				const createdType = this.reconcileType(response?.data, null, name, context);
				if (createdType && this.isTypeMutationContextCurrent(context)) {
					this.announceTypeResult('TASKS_SCRUM_DOD_TYPE_CREATED_ANNOUNCEMENT', createdType.getName(), context.liveAnnouncer);
				}
				this.finishTypeMutation(context);
				return createdType;
			}).catch(response => {
				this.finishTypeMutationLoader(context);
				this.reportTypeMutationError(context, response);
				this.finishTypeMutation(context);
				return null;
			});
		}
		switchType(type, skipPrevious = false, initiator) {
			if (initiator) {
				this.invalidateTypeMutation();
			}
			const switchGeneration = ++this.typeSwitchGeneration;
			const openingGeneration = this.openingGeneration;
			let previousType = null;
			if (!skipPrevious) {
				previousType = this.typeStorage.getActiveType();
				if (!previousType || type.getId() === previousType.getId()) {
					return;
				}
			}
			if (previousType) {
				const saveRequest = this.saveSettings(previousType, initiator, {
					announceSaved: false,
					skipUnchanged: true
				});
				const saveRequested = this.checklistSaveRequest?.promise === saveRequest;
				saveRequest.then(response => {
					if (switchGeneration !== this.typeSwitchGeneration || openingGeneration !== this.openingGeneration || saveRequested && !response) {
						return;
					}
					const updatedType = response?.data?.type;
					if (updatedType) {
						previousType.setDodRequired(updatedType.dodRequired);
						previousType.setParticipants(updatedType.participants);
					}
					this.commitTypeSwitch(type, switchGeneration);
				});
			} else {
				this.invalidateChecklistSave();
				this.commitTypeSwitch(type, switchGeneration);
			}
		}
		commitTypeSwitch(type, switchGeneration) {
			if (switchGeneration !== this.typeSwitchGeneration) {
				return false;
			}
			this.typeStorage.setActiveType(type);
			this.setActiveTypeItem(type);
			this.buildEditingForm(type);
			return true;
		}
		changeType(type, candidateName, initiator, inputContext) {
			const context = inputContext || this.startTypeMutation('change', {
				type,
				initiator
			});
			if (!this.isTypeMutationTargetCurrent(context) || context.type !== type) {
				this.finishTypeMutation(context);
				return Promise.resolve(null);
			}
			const name = main_core.Type.isString(candidateName) ? candidateName : context.type.getName();
			return context.requestSender.changeTypeName({
				groupId: context.groupId,
				id: context.type.getId(),
				name
			}).then(response => {
				const changedType = this.reconcileType(response?.data, context.typeId, name, context);
				if (changedType && this.isTypeMutationContextCurrent(context)) {
					this.announceTypeResult('TASKS_SCRUM_DOD_TYPE_RENAMED_ANNOUNCEMENT', changedType.getName(), context.liveAnnouncer);
				}
				this.finishTypeMutation(context);
				return changedType;
			}).catch(response => {
				this.reportTypeMutationError(context, response);
				this.finishTypeMutation(context);
				return null;
			});
		}
		removeType(type, initiator, typeIndex, inputContext) {
			const context = inputContext || this.startTypeMutation('remove', {
				type,
				initiator
			});
			if (!this.isTypeMutationTargetCurrent(context) || context.type !== type) {
				this.finishTypeMutation(context);
				return Promise.resolve(undefined);
			}
			const removedTypeIndex = main_core.Type.isInteger(typeIndex) ? typeIndex : context.typeStorage.getTypeIndex(context.type);
			const removedTypeName = context.type.getName();
			context.removedTypeIndex = removedTypeIndex;
			context.removedTypeName = removedTypeName;
			const fallbackEntry = context.typeEntries[removedTypeIndex + 1] || context.typeEntries[removedTypeIndex - 1];
			context.fallbackTypeId = fallbackEntry?.[0];
			return context.requestSender.removeType({
				groupId: context.groupId,
				id: context.type.getId()
			}).then(() => {
				this.commitTypeMutation({
					sequence: context.sequence,
					kind: context.kind,
					typeId: context.typeId,
					fallbackTypeId: context.fallbackTypeId
				});
				if (this.isTypeMutationContextCurrent(context)) {
					this.announceTypeResult('TASKS_SCRUM_DOD_TYPE_REMOVED_ANNOUNCEMENT', removedTypeName, context.liveAnnouncer);
				}
				this.finishTypeMutation(context);
				if (this.typeStorage.isEmpty()) {
					return null;
				}
				return this.typeStorage.getTypeByIndex(removedTypeIndex) || this.typeStorage.getTypeByIndex(removedTypeIndex - 1);
			}).catch(response => {
				this.reportTypeMutationError(context, response);
				this.finishTypeMutation(context);
				return undefined;
			});
		}
		saveSettings(inputType, initiator, options = {}) {
			if (this.typeStorage.isEmpty()) {
				return Promise.resolve(null);
			}
			const type = inputType ? inputType : this.typeStorage.getActiveType();
			if (!main_core.Type.isFunction(type?.getId) || this.typeStorage.getType(type.getId()) !== type) {
				return Promise.resolve(null);
			}
			const context = this.createChecklistContext(type.getId());
			if (this.checklistSaveRequest) {
				if (!this.isChecklistContextEqual(this.checklistSaveRequest.context, context)) {
					return Promise.resolve(null);
				}
				if (options.announceSaved === false) {
					this.checklistSaveRequest.announceSaved = false;
				}
				return this.checklistSaveRequest.promise;
			}
			const saveState = this.createChecklistSaveState(type, initiator, {
				skipUnchanged: options.skipUnchanged === true
			});
			if (saveState === CHECKLIST_SAVE_UNCHANGED) {
				return UNCHANGED_SAVE_REQUEST;
			}
			if (!saveState) {
				return Promise.resolve(null);
			}
			saveState.announceSaved = options.announceSaved !== false;
			const saveRequest = Promise.resolve().then(() => saveState.requestSender.saveSettings({
				groupId: saveState.context.groupId,
				typeId: saveState.context.typeId,
				requiredOption: saveState.requiredOption,
				items: saveState.items,
				participants: saveState.participants
			})).then(response => {
				const isCurrent = this.isChecklistSaveStateCurrent(saveState);
				if (!isCurrent && !saveState.acceptedCloseAutosave) {
					this.finishChecklistSaveRequest(saveState);
					return null;
				}
				this.finishChecklistSaveRequest(saveState);
				if (isCurrent) {
					this.checklistSaveBaseline = {
						context: saveState.context,
						instance: saveState.instance,
						key: this.createChecklistSaveKey(saveState.items, saveState.requiredOption, saveState.participants)
					};
				}
				if (isCurrent && saveState.announceSaved) {
					this.liveAnnouncer?.announce(main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_SAVED_ANNOUNCEMENT') || '', 'polite');
				}
				return response;
			}).catch(response => {
				if (this.isChecklistSaveStateCurrent(saveState) || saveState.acceptedCloseAutosave) {
					this.finishChecklistSaveRequest(saveState);
					saveState.requestSender.showErrorAlert(response, undefined, saveState.alertOptions);
				} else {
					this.finishChecklistSaveRequest(saveState);
				}
				return null;
			});
			saveState.promise = saveRequest;
			return saveRequest;
		}
		getChecklistItems(instance = this.checklistInstance) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			const items = main_core.Type.isFunction(tree?.getRequestData) ? tree.getRequestData() : null;
			return main_core.Type.isArray(items) ? items : null;
		}
		captureChecklistSaveBaseline(context, instance) {
			const items = this.getChecklistItems(instance);
			this.checklistSaveBaseline = main_core.Type.isArray(items) ? {
				context,
				instance,
				key: this.createChecklistSaveKey(items, this.getRequiredOptionValue(), this.getSelectedParticipants())
			} : null;
		}
		createChecklistSaveKey(items, requiredOption, participants) {
			return JSON.stringify({
				items,
				requiredOption,
				participants
			});
		}
		isChecklistSaveUnchanged(context, instance, key) {
			const baseline = this.checklistSaveBaseline;
			return Boolean(baseline) && baseline.instance === instance && this.isChecklistContextEqual(baseline.context, context) && baseline.key === key;
		}
		createChecklistSaveState(type, initiator, options = {}) {
			const context = this.createChecklistContext(type.getId());
			if (!this.isOwnedChecklistQualifiedForSave(context)) {
				return null;
			}
			if (this.checklistLoadingHost || this.checklistReadiness) {
				this.invalidateChecklistLoading();
				return null;
			}
			this.invalidateChecklistLoading();
			if (!this.isOwnedChecklistReadyForSave(context)) {
				return null;
			}
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			this.finishChecklistEditing(instance);
			const requestItems = this.getChecklistItems(instance);
			if (!main_core.Type.isArray(requestItems)) {
				return null;
			}
			const requiredOption = this.getRequiredOptionValue();
			const participants = this.getSelectedParticipants();
			if (options.skipUnchanged === true && this.isChecklistSaveUnchanged(context, instance, this.createChecklistSaveKey(requestItems, requiredOption, participants))) {
				return CHECKLIST_SAVE_UNCHANGED;
			}
			const saveState = {
				generation: ++this.checklistSaveGeneration,
				openingGeneration: this.openingGeneration,
				context,
				root,
				instance,
				adapter: this.checklistAccessibilityAdapter,
				items: this.createImmutableChecklistSnapshot(requestItems),
				requiredOption,
				participants: this.createImmutableChecklistSnapshot(participants),
				requestSender: this.requestSender,
				alertOptions: this.getAlertOptions(initiator),
				acceptedCloseAutosave: false,
				lock: null,
				promise: null
			};
			this.checklistSaveRequest = saveState;
			this.lockChecklistSaveState(saveState, initiator);
			return saveState;
		}
		acceptChecklistCloseAutosave(saveState, saveRequest) {
			if (this.checklistSaveRequest !== saveState || saveState.promise !== saveRequest) {
				return false;
			}
			saveState.alertOptions = {
				...saveState.alertOptions,
				targetContainer: document.body
			};
			saveState.acceptedCloseAutosave = true;
			return true;
		}
		isOwnedChecklistReadyForSave(context) {
			return !this.checklistLoadingHost && !this.checklistReadiness && this.isOwnedChecklistQualifiedForSave(context);
		}
		isOwnedChecklistQualifiedForSave(context) {
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			const adapter = this.checklistAccessibilityAdapter;
			return main_core.Type.isElementNode(this.node) && main_core.Type.isElementNode(root) && this.node.contains(root) && Boolean(instance) && adapter?.root === root && adapter.instance === instance && this.isChecklistContextEqual(this.checklistContext, context) && this.isChecklistContextCurrent(context) && this.isChecklistOwnershipForSave(root, instance);
		}
		isChecklistSaveStateCurrent(saveState) {
			return this.checklistSaveRequest === saveState && saveState.generation === this.checklistSaveGeneration && saveState.openingGeneration === this.openingGeneration && this.checklistRoot === saveState.root && this.checklistInstance === saveState.instance && this.checklistAccessibilityAdapter === saveState.adapter && this.isOwnedChecklistReadyForSave(saveState.context);
		}
		lockChecklistSaveState(saveState, initiator) {
			const editingForm = saveState.root.closest('.ui-form');
			const mutationControls = [...this.node.querySelectorAll('[data-testid^="tasks-scrum-dod-type-rename-"], ' + '[data-testid^="tasks-scrum-dod-type-remove-"]')];
			const createTypeButton = this.createTypeButton?.getContainer();
			const initiatorKeptFocusable = main_core.Type.isElementNode(initiator) && 'disabled' in initiator && this.isFocusedControl(initiator);
			saveState.lock = {
				editingForm,
				editingFormHadInert: editingForm?.hasAttribute('inert') === true,
				mutationControls: mutationControls.map(element => ({
					element,
					disabled: Boolean(element.disabled)
				})),
				createTypeButton,
				createTypeButtonDisabled: Boolean(createTypeButton?.disabled),
				initiator,
				initiatorDisabled: Boolean(initiator?.disabled),
				initiatorKeptFocusable
			};
			editingForm?.setAttribute('inert', '');
			mutationControls.forEach(element => {
				element.disabled = true;
			});
			if (main_core.Type.isElementNode(createTypeButton) && 'disabled' in createTypeButton) {
				createTypeButton.disabled = true;
			}
			if (initiatorKeptFocusable) {
				initiator.setAttribute('aria-disabled', 'true');
			} else if (main_core.Type.isElementNode(initiator) && 'disabled' in initiator) {
				initiator.disabled = true;
			}
		}
		unlockChecklistSaveState(saveState) {
			const lock = saveState.lock;
			if (!lock) {
				return;
			}
			if (this.checklistRoot === saveState.root && this.checklistInstance === saveState.instance && this.isChecklistContextEqual(this.checklistContext, saveState.context) && lock.editingForm?.contains(saveState.root) && !lock.editingFormHadInert) {
				lock.editingForm.removeAttribute('inert');
			}
			lock.mutationControls.forEach(({
				element,
				disabled
			}) => {
				if (element.isConnected) {
					element.disabled = disabled;
				}
			});
			if (main_core.Type.isElementNode(lock.createTypeButton) && 'disabled' in lock.createTypeButton) {
				lock.createTypeButton.disabled = lock.createTypeButtonDisabled;
			}
			if (main_core.Type.isElementNode(lock.initiator) && 'disabled' in lock.initiator) {
				if (lock.initiatorKeptFocusable) {
					lock.initiator.removeAttribute('aria-disabled');
				}
				lock.initiator.disabled = lock.initiatorDisabled;
			}
			saveState.lock = null;
		}
		finishChecklistSaveRequest(saveState) {
			if (this.checklistSaveRequest !== saveState) {
				return false;
			}
			this.checklistSaveRequest = null;
			this.unlockChecklistSaveState(saveState);
			return true;
		}
		invalidateChecklistSave() {
			this.checklistSaveGeneration++;
			const saveState = this.checklistSaveRequest;
			this.checklistSaveRequest = null;
			if (saveState) {
				this.unlockChecklistSaveState(saveState);
			}
		}
		createImmutableChecklistSnapshot(value) {
			if (main_core.Type.isArray(value)) {
				return Object.freeze(value.map(item => this.createImmutableChecklistSnapshot(item)));
			}
			if (main_core.Type.isPlainObject(value)) {
				const snapshot = {};
				Object.keys(value).forEach(key => {
					snapshot[key] = this.createImmutableChecklistSnapshot(value[key]);
				});
				return Object.freeze(snapshot);
			}
			return value;
		}
		getSelectedParticipants() {
			if (main_core.Type.isNil(this.participantsSelector)) {
				return [];
			}
			const selectedParticipants = [];
			this.participantsSelector.getTags().forEach(tag => {
				selectedParticipants.push({
					id: tag.getId(),
					entityId: tag.getEntityId()
				});
			});
			return selectedParticipants;
		}
		getRequiredOptionValue() {
			const requiredOption = this.node.querySelector('.ui-form-content-required-option');
			return requiredOption.checked === true ? 'Y' : 'N';
		}
		showLoader(container) {
			const listPosition = main_core.Dom.getPosition(container);
			const loader = new main_loader.Loader({
				target: container,
				size: 60,
				mode: 'inline',
				color: 'rgba(82, 92, 105, 0.9)',
				offset: {
					left: `${listPosition.width / 2 - 30}px`
				}
			});
			loader.show();
			return loader;
		}
		updateActiveType() {
			const type = this.typeStorage.getActiveType();
			type.setDodRequired(this.getRequiredOptionValue());
		}
		cleanTypeForm() {
			const container = this.node.querySelector('.tasks-scrum-dod-settings-container-sidebar-wrapper');
			this.invalidateChecklistSave();
			this.typeSwitchGeneration++;
			this.invalidateChecklistLoading();
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			main_core.Dom.clean(container);
			return container;
		}
		addTypeItem(type) {
			const existingItem = this.getTypeItem(type);
			if (existingItem) {
				this.updateTypeItemNode(type, existingItem);
				return existingItem;
			}
			const item = this.renderTypeItem(type);
			main_core.Dom.append(item, this.typeListNode);
			return item;
		}
		changeTypeItem(type) {
			const item = this.getTypeItem(type);
			if (!item) {
				return null;
			}
			this.updateTypeItemNode(type, item);
			return item;
		}
		removeTypeItem(type) {
			const item = this.getTypeItem(type);
			if (item) {
				main_core.Dom.remove(item);
			}
			this.typeItemNodes.delete(type.getId());
		}
		getTypeItem(type) {
			const key = this.getStableMapKey(this.typeItemNodes, type.getId());
			return main_core.Type.isUndefined(key) ? null : this.typeItemNodes.get(key);
		}
		getTypeSelectButton(type) {
			if (!type) {
				return null;
			}
			return this.getTypeItem(type)?.querySelector(`[data-testid="${this.getTypeTestId('select', type)}"]`) || null;
		}
		focusTypeSelectButton(type) {
			const target = this.getTypeSelectButton(type);
			if (this.isFocusTarget(target)) {
				ui_a11y.FocusNavigator.focusTarget(target);
			}
		}
		restoreFocusIfLost(fallback) {
			if (this.isFocusTarget(this.getActiveElement()) || !this.isFocusTarget(fallback)) {
				return;
			}
			ui_a11y.FocusNavigator.focusTarget(fallback);
		}
		announceTypeResult(messageId, name, announcer = this.liveAnnouncer) {
			announcer?.announce(main_core.Loc.getMessage(messageId, {
				'#NAME#': name
			}) || '', 'polite');
		}
		setActiveTypeItem(activeType) {
			this.typeStorage.getTypes().forEach(type => {
				const item = this.getTypeItem(type);
				const selectButton = this.getTypeSelectButton(type);
				const isActive = type.getId() === activeType.getId();
				if (!item) {
					return;
				}
				if (isActive) {
					main_core.Dom.addClass(item, 'sidebar-tab-active');
				} else {
					main_core.Dom.removeClass(item, 'sidebar-tab-active');
				}
				selectButton?.setAttribute('aria-current', isActive ? 'true' : 'false');
			});
		}
		showRemoveTypeConfirmation(type, initiator) {
			this.displacePendingTypeMutationUi();
			this.invalidateTypeMutation();
			const title = main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TYPE_TITLE');
			const focusContext = this.captureTypeFocusContext(type, initiator);
			let messageBox = null;
			messageBox = new ui_dialogs_messagebox.MessageBox({
				title,
				message: main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TYPE_NEW').replace('#name#', main_core.Text.encode(type.getName())),
				modal: true,
				popupOptions: this.getDefaultPopupOptions(initiator, title, () => messageBox.getPopupWindow().getPopupContainer()),
				okCaption: main_core.Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_REMOVE'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				minHeight: 100,
				onOk: (dialog, button) => {
					if (this.removeTypeDialog !== dialog) {
						return;
					}
					const requestFocusTarget = this.getActiveElement();
					const mutationContext = this.startTypeMutation('remove', {
						dialogOwner: 'remove',
						dialog,
						type,
						initiator: button.getContainer()
					});
					mutationContext.typeIndex = mutationContext.typeStorage.getTypeIndex(type);
					mutationContext.removedWasActive = mutationContext.activeType === type;
					mutationContext.focusContext = focusContext;
					mutationContext.requestFocusTarget = requestFocusTarget;
					mutationContext.button = button;
					this.removeType(type, button.getContainer(), mutationContext.typeIndex, mutationContext).then(nextType => {
						if (!this.isTypeMutationContextCurrent(mutationContext)) {
							return;
						}
						if (main_core.Type.isUndefined(nextType)) {
							mutationContext.button.setDisabled(false);
							return;
						}
						this.focusAfterTypeRemoval(nextType, mutationContext.focusContext, mutationContext.requestFocusTarget);
						this.removeTypeItem(mutationContext.type);
						mutationContext.dialog.close();
					});
				}
			});
			this.removeTypeDialog = messageBox;
			messageBox.getOkButton().getContainer().setAttribute('data-testid', 'tasks-scrum-dod-type-remove-confirm');
			messageBox.getCancelButton().getContainer().setAttribute('data-testid', 'tasks-scrum-dod-type-remove-cancel');
			messageBox.getPopupWindow().subscribe('onClose', () => this.releaseRemoveTypeDialog(messageBox));
			messageBox.show();
		}
		releaseRemoveTypeDialog(dialog) {
			if (this.typeMutationContext?.dialog === dialog) {
				this.invalidateTypeMutation(this.typeMutationContext);
			}
			if (this.removeTypeDialog === dialog) {
				this.removeTypeDialog = null;
			}
		}
		captureTypeFocusContext(type, initiator) {
			const item = this.getTypeItem(type);
			const activeElement = this.getActiveElement();
			const contextElement = main_core.Type.isElementNode(item) && item.contains(activeElement) ? activeElement : initiator;
			return {
				element: contextElement,
				relevant: main_core.Type.isElementNode(item) && main_core.Type.isElementNode(contextElement) && item.contains(contextElement)
			};
		}
		focusAfterTypeRemoval(nextType, focusContext, requestFocusTarget) {
			if (!focusContext.relevant) {
				return;
			}
			const activeElement = this.getActiveElement();
			if (this.isFocusTarget(activeElement) && activeElement !== requestFocusTarget && activeElement !== focusContext.element) {
				return;
			}
			const target = nextType ? this.getTypeSelectButton(nextType) : this.getAddTypeFocusTarget();
			if (this.isFocusTarget(target)) {
				ui_a11y.FocusNavigator.focusTarget(target);
			}
		}
		getAddTypeFocusTarget() {
			return this.node?.querySelector('[data-testid="tasks-scrum-dod-type-add"]') || this.createTypeButton?.getContainer() || null;
		}
		getActiveTypeFocusTarget() {
			return this.slider ? this.getTypeSelectButton(this.typeStorage.getActiveType()) : null;
		}
		getAlertOptions(initiator) {
			return {
				initiator,
				fallbackInitiator: this.fallbackInitiator,
				targetContainer: this.getTargetContainer()
			};
		}
		getDefaultPopupOptions(initiator, ariaLabel, getSurface, getInitialFocus) {
			const initiators = [initiator, this.externalInitiator, this.fallbackInitiator];
			const targetContainer = this.getTargetContainer();
			const focusTrap = {
				initialFocus: main_core.Type.isFunction(getInitialFocus) ? [getInitialFocus, 'container'] : ['[data-autofocus]', 'container'],
				restoreFocus: () => this.getRestoreFocusTarget(getSurface(), initiators)
			};
			return {
				...tasks_scrum_dod.getMessageBoxPopupSize(targetContainer),
				closeByEsc: true,
				bindElement: this.getFirstFocusTarget(initiators),
				ariaLabel,
				targetContainer,
				focusTrap
			};
		}
		getTargetContainer() {
			return this.slider ? this.slider.getContainer() : document.body;
		}
		getActiveElement() {
			const activeElement = document.activeElement;
			return main_core.Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
		}
		getFirstFocusTarget(initiators) {
			return initiators.find(initiator => this.isFocusTarget(initiator)) || null;
		}
		getRestoreFocusTarget(surface, initiators) {
			const activeElement = this.getActiveElement();
			if (this.isFocusTarget(activeElement) && main_core.Type.isElementNode(surface) && !surface.contains(activeElement)) {
				main_core.Event.bindOnce(activeElement, ui_a11y.RESTORE_FOCUS_EVENT, event => event.preventDefault());
				return activeElement;
			}
			return this.getFirstFocusTarget(initiators);
		}
		isFocusTarget(element) {
			return main_core.Type.isElementNode(element) && ui_a11y.InteractivityChecker.isFocusable(element);
		}
		isFocusedControl(element) {
			return main_core.Type.isElementNode(element) && element.ownerDocument?.activeElement === element;
		}
	}

	exports.Settings = Settings;

})(this.BX.Tasks.Scrum.DodSettingsExtension = this.BX.Tasks.Scrum.DodSettingsExtension || {}, BX, BX.Event, BX, BX.UI.EntitySelector, BX.UI.SidePanel, BX.UI.Notification, BX.UI.Dialogs, BX.UI.Accessibility, BX.Tasks.Scrum);
//# sourceMappingURL=settings.bundle.js.map
