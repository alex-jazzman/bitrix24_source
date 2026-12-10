/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, ui_vue3, main_core, main_core_events, ui_vue3_components_button, ui_alerts, ui_forms, ui_layoutForm, ui_dialogs_messagebox, ui_iconSet_api_core, ui_iconSet_api_vue, ui_system_radiobutton, ui_uploader_core, ui_uploader_tileWidget) {
	'use strict';

	const post = async (action, data) => {
		const response = await main_core.ajax.runAction(`bizproc.v2.Integration.Rag.${action}`, {
			method: 'POST',
			json: data || {}
		});
		if (response.status === 'success') {
			return response.data;
		}
		return null;
	};

	/**
	 * Every action names the agent the base belongs to: a uid alone answers for nothing on the server,
	 * the right to a base is the right to its agent.
	 */
	class KnowledgeBaseApi {
		static create(templateId, name, description, fileIds) {
			return post('KnowledgeBase.create', {
				templateId,
				name,
				description,
				fileIds
			});
		}
		static update(uid, templateId, name, description, fileIds) {
			return post('KnowledgeBase.update', {
				uid,
				templateId,
				name,
				description,
				fileIds
			});
		}
		static get(uid, templateId) {
			return post('KnowledgeBase.get', {
				uid,
				templateId
			});
		}
		static createFromNote(collectionId, templateId) {
			return post('KnowledgeBase.createFromNote', {
				collectionId,
				templateId
			});
		}
	}

	function deepEqual(a, b) {
		if (a === b) {
			return true;
		}

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
		if (typeof a !== typeof b) {
			return false;
		}

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
		if (typeof a !== 'object' || a === null || b === null) {
			return false;
		}
		const keysA = Object.keys(a);
		const keysB = Object.keys(b);
		if (keysA.length !== keysB.length) {
			return false;
		}
		for (const key of keysA) {
			if (!deepEqual(a[key], b[key])) {
				return false;
			}
		}
		return true;
	}

	// @vue/component
	const RagFileUploader = {
		name: 'RagFileUploader',
		components: {
			TileWidgetComponent: ui_uploader_tileWidget.TileWidgetComponent
		},
		inject: ['templateId'],
		props: {
			knowledgeBaseUid: {
				type: String,
				default: ''
			},
			fileIds: {
				type: Array,
				default: () => []
			},
			readonly: {
				type: Boolean,
				default: false
			},
			fileIdsReplaces: {
				type: [Object, null],
				default: null
			}
		},
		emits: ['filesChanged'],
		computed: {
			uploaderOptions() {
				const settings = main_core.Extension.getSettings('bizproc.rag-selector');
				return {
					controller: 'bizproc.fileUploader.KnowledgeBaseUploaderController',
					// The option set is the salt of the signature of an upload token, so the save of the base asks
					// the server for the uploaded files with this very pair.
					controllerOptions: {
						knowledgeBaseUid: this.knowledgeBaseUid,
						templateId: this.templateId
					},
					files: this.fileIds,
					multiple: true,
					maxFileCount: settings.get('maxFilesCount', 0),
					maxFileSize: settings.get('maxFileSize', 0),
					autoUpload: true,
					hiddenFieldsContainer: this.$refs.ragUploaderHiddenFields,
					acceptedFileTypes: settings.get('acceptedFileTypes', []),
					events: {
						[ui_uploader_core.UploaderEvent.FILE_COMPLETE]: () => {
							this.emitFilesChanged();
						},
						[ui_uploader_core.UploaderEvent.FILE_REMOVE]: () => {
							this.emitFilesChanged();
						}
					}
				};
			},
			widgetOptions() {
				return {
					readonly: this.readonly,
					hideDropArea: this.readonly
				};
			}
		},
		watch: {
			fileIdsReplaces(newValue) {
				if (!main_core.Type.isObject(newValue)) {
					return;
				}
				const uploader = this.$refs?.tileWidget?.uploader;
				if (!uploader) {
					return;
				}
				for (const [tempFileId, persistentFileId] of Object.entries(newValue)) {
					uploader.getFiles().forEach(file => {
						if (file.getServerFileId() === tempFileId) {
							file.setServerFileId(persistentFileId);
						}
					});
				}
			}
		},
		methods: {
			emitFilesChanged() {
				const uploader = this.$refs?.tileWidget?.uploader;
				if (!uploader) {
					return;
				}
				const fileIds = uploader.getFiles().map(value => value.getServerFileId());
				this.$emit('filesChanged', fileIds);
			}
		},
		template: `
		<div ref="ragUploaderHiddenFields"></div>
		<TileWidgetComponent :uploaderOptions="uploaderOptions" :widgetOptions="widgetOptions" ref="tileWidget"/>
	`
	};

	const MAX_DESCRIPTION_LENGTH = 500;
	const collectionSelectors = new WeakMap();
	const collectionSelectorLoads = new WeakSet();
	const collectionSelectorFailures = new WeakSet();
	// @vue/component
	const KnowledgeBaseComponent = {
		name: 'KnowledgeBaseComponent',
		components: {
			RagFileUploader,
			BIcon: ui_iconSet_api_vue.BIcon,
			RadioButton: ui_system_radiobutton.Vue.RadioButton
		},
		props: {
			/** @type KnowledgeBase */
			base: {
				type: Object,
				required: true
			},
			saving: {
				type: Boolean,
				default: false
			},
			error: {
				type: String,
				default: ''
			},
			isNoteAvailable: {
				type: Boolean,
				default: false
			},
			sourceGroup: {
				type: String,
				default: 'rag-source'
			}
		},
		emits: ['updated', 'remove', 'sourceChanged'],
		data() {
			return {
				isEditing: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_core.Outline,
			isAvailable() {
				return this.base.isAvailable !== false;
			},
			getCounterValue() {
				const length = (this.base.description || '').length;
				return `${length}/${MAX_DESCRIPTION_LENGTH}`;
			}
		},
		created() {
			if (!this.base.uid) {
				this.isEditing = true;
			}
		},
		mounted() {
			this.ensureCollectionSelector();
		},
		updated() {
			this.ensureCollectionSelector();
		},
		beforeUnmount() {
			this.destroyCollectionSelector();
		},
		methods: {
			onNameInput(event) {
				this.emitUpdate('name', event.target.value);
			},
			onDescriptionInput(event) {
				const target = event.target;
				let currentValue = target.value;
				if (currentValue.length > MAX_DESCRIPTION_LENGTH) {
					currentValue = currentValue.slice(0, MAX_DESCRIPTION_LENGTH);
					target.value = currentValue;
				}
				this.emitUpdate('description', currentValue);
			},
			onFilesChanged(fileIds) {
				this.emitUpdate('fileIds', fileIds);
			},
			onSourceChanged(sourceType) {
				const currentSourceType = this.base.sourceType === 'note' ? 'note' : 'files';
				if (this.saving || currentSourceType === sourceType) {
					return;
				}
				if (sourceType !== 'note') {
					this.destroyCollectionSelector();
				}
				this.$emit('sourceChanged', sourceType);
			},
			async ensureCollectionSelector() {
				if (this.base.sourceType !== 'note' || !this.$refs.collectionSelector || collectionSelectors.has(this) || collectionSelectorLoads.has(this) || collectionSelectorFailures.has(this)) {
					return;
				}
				collectionSelectorLoads.add(this);
				try {
					const [entitySelectorExtension, themeExtension] = await Promise.all([main_core.Runtime.loadExtension('ui.entity-selector'), main_core.Runtime.loadExtension('note.ui.theme-context')]);
					if (this.base.sourceType !== 'note' || !this.$refs.collectionSelector || collectionSelectors.has(this)) {
						return;
					}
					const {
						TagSelector
					} = entitySelectorExtension;
					const {
						NoteThemeContext
					} = themeExtension;
					const collection = this.base.collection;
					let selector = null;
					const onSelectionChange = () => {
						const [tag] = selector.getTags();
						const id = Number(tag?.getId());
						this.emitUpdate('collection', Number.isInteger(id) && id > 0 ? {
							id,
							title: tag.getTitle()
						} : null);
					};
					const node = this.$refs.collectionSelector;
					const isMobile = main_core.Dom.hasClass(document.documentElement, 'note-mobile');
					selector = new TagSelector({
						multiple: false,
						items: collection?.id ? [{
							id: Number(collection.id),
							entityId: 'note-collection',
							title: collection.title,
							animate: false
						}] : [],
						dialogOptions: {
							width: node.offsetWidth || 432,
							height: isMobile ? 280 : 340,
							popupOptions: {
								className: `${NoteThemeContext.getDesignSystemContext()} note-collection-picker-dropdown`
							},
							entities: [{
								id: 'note-collection',
								dynamicLoad: true,
								dynamicSearch: true,
								options: {
									accessLevel: 'view'
								}
							}],
							recentTabOptions: {
								stubOptions: {
									title: main_core.Loc.getMessage('UI_SELECTOR_SEARCH_STUB_TITLE') || ''
								}
							}
						},
						events: {
							onAfterTagAdd: onSelectionChange,
							onAfterTagRemove: onSelectionChange,
							onAfterTagsClear: onSelectionChange
						}
					});
					NoteThemeContext.applyToTagSelectorOnce(selector);
					const unsubscribeTheme = NoteThemeContext.subscribe(({
						data
					}) => {
						const outer = selector.getOuterContainer();
						if (!outer) {
							return;
						}
						main_core.Dom.removeClass(outer, NoteThemeContext.resolveDesignSystemContext('light'));
						main_core.Dom.removeClass(outer, NoteThemeContext.resolveDesignSystemContext('dark'));
						main_core.Dom.addClass(outer, NoteThemeContext.resolveDesignSystemContext(data?.theme));
					});
					selector.renderTo(node);
					NoteThemeContext.themeEntitySelector(selector.getDialog());
					collectionSelectors.set(this, {
						destroy: () => {
							unsubscribeTheme();
							selector.getDialog()?.destroy?.();
							selector.getOuterContainer()?.remove();
						}
					});
				} catch {
					collectionSelectorFailures.add(this);
					this.emitUpdate('pickerError', main_core.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_NOTE_PICKER_ERROR'));
				} finally {
					collectionSelectorLoads.delete(this);
				}
			},
			destroyCollectionSelector() {
				const selector = collectionSelectors.get(this);
				selector?.destroy();
				collectionSelectors.delete(this);
				collectionSelectorFailures.delete(this);
			},
			emitUpdate(name, value) {
				this.$emit('updated', {
					name,
					value
				});
			},
			switchToEditMode() {
				if (!this.saving && this.isAvailable) {
					this.isEditing = true;
				}
			},
			showConfirmPopup() {
				const popup = new ui_dialogs_messagebox.MessageBox({
					message: this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DELETE_CONFIRM'),
					modal: true,
					buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
					onOk: messageBox => {
						this.$emit('remove');
						messageBox.close();
					},
					okCaption: this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DELETE_OK'),
					onCancel: messageBox => {
						messageBox.close();
					},
					useAirDesign: true,
					maxWidth: 300
				});
				popup.show();
			}
		},
		template: `
		<div class="bizproc-rag-selector__base" :class="{'--view': !isEditing, '--note': base.sourceType === 'note'}">
			<BIcon
				:name="OutlineIcons.CROSS_L"
				:size="20"
				color="#a8adb4"
				@click="showConfirmPopup"
				data-testid="bizproc-rag-selector-knowledge-delete-btn"
				class="bizproc-rag-selector__base-remove-icon"
			/>
			<BIcon
				v-if="isAvailable && !isEditing"
				:name="OutlineIcons.EDIT_L"
				:size="20"
				@click="switchToEditMode"
				color="#a8adb4"
				data-testid="bizproc-rag-selector-knowledge-edit-btn"
				class="bizproc-rag-selector__base-edit-icon"
			/>
			<div v-if="!isAvailable" class="ui-alert ui-alert-warning" data-testid="bizproc-rag-selector-base-unavailable">
				<span class="ui-alert-message">{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_UNAVAILABLE') }}</span>
			</div>
			<div v-if="error" class="bizproc-rag-selector__base-error">
				<span class="ui-alert-message">{{ error }}</span>
			</div>
			<div v-if="isEditing && isNoteAvailable" class="ui-form-row" data-testid="bizproc-rag-selector-source">
				<div class="ui-form-label">
					<div class="ui-ctl-label-text">
						{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_SOURCE_LABEL') }}
					</div>
				</div>
				<div class="bizproc-rag-selector__source-options" role="radiogroup">
					<div class="bizproc-rag-selector__source-option" data-testid="bizproc-rag-selector-source-files">
						<RadioButton
							:group="sourceGroup"
							:modelValue="base.sourceType !== 'note'"
							:disabled="saving"
							@update:modelValue="onSourceChanged('files')"
						/>
						<span @click="onSourceChanged('files')">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_SOURCE_FILES') }}
						</span>
					</div>
					<div class="bizproc-rag-selector__source-option" data-testid="bizproc-rag-selector-source-note">
						<RadioButton
							:group="sourceGroup"
							:modelValue="base.sourceType === 'note'"
							:disabled="saving"
							@update:modelValue="onSourceChanged('note')"
						/>
						<span @click="onSourceChanged('note')">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_SOURCE_NOTE') }}
						</span>
					</div>
				</div>
			</div>
			<template v-if="base.sourceType === 'note'">
				<div class="ui-form-row" data-testid="bizproc-rag-selector-collection-row">
					<div class="ui-form-label --required">
						<div class="ui-ctl-label-text">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_NOTE_COLLECTION_LABEL') }}
						</div>
					</div>
					<div class="bizproc-rag-selector__collection-picker" :class="{'--disabled': !isEditing || saving}">
						<span v-if="!isEditing" class="bizproc-rag-selector__base-view-title" data-testid="bizproc-rag-selector-collection-view">
							{{ base.collection?.title || base.name }}
						</span>
						<div v-else
							ref="collectionSelector"
							data-testid="bizproc-rag-selector-collection-picker"
						></div>
					</div>
				</div>
			</template>
			<template v-else-if="isEditing">
				<div class="ui-form-row">
					<div class="ui-form-label --required">
						<div class="ui-ctl-label-text bizproc-setup-template__label-text">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_NAME_LABEL') }}
						</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-w100">
							<input 
								type="text" 
								class="ui-ctl-element"
								:value="base.name"
								:disabled="saving"
								:placeholder="$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_NAME_PLACEHOLDER')"
								@input="onNameInput"
								data-testid="bizproc-rag-selector-name-field"
							/>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-label --required">
						<div class="ui-ctl-label-text">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DESCRIPTION_LABEL') }}
						</div>
					</div>
					<div class="ui-form-content">
						<div class="bizproc-setup-template__textarea-wrapper">
							<div class="ui-ctl ui-ctl-textarea ui-ctl-w100">
								<textarea
									class="ui-ctl-element"
									:value="base.description"
									:disabled="saving"
									:placeholder="$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DESCRIPTION_PLACEHOLDER')"
									@input="onDescriptionInput"
									data-testid="bizproc-rag-selector-description-field"
								></textarea>
							</div>
							<div class="bizproc-rag-selector__char-counter">
								{{ getCounterValue }}
							</div>
						</div>
					</div>
				</div>
				<div class="ui-form-row --uploader">
					<div class="ui-form-label --required">
						<div class="ui-ctl-label-text">
							{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_FILE_LABEL') }}
						</div>
					</div>
					<div class="bizproc-rag-selector__base-text">
						{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_FILE_DESC') }}
					</div>
					<RagFileUploader
						:key="base.uid"
						:readonly="saving"
						:knowledgeBaseUid="base.uid"
						:fileIds="base.fileIds"
						:fileIdsReplaces="base.fileIdsReplaces"
						@filesChanged="onFilesChanged"
						data-testid="bizproc-rag-selector-file-uploader"
					/>
				</div>
			</template>
			<template v-else>
				<div class="ui-ctl-label-text">
					{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_NAME_VIEW') }}
				</div>
				<span class="bizproc-rag-selector__base-view-title" @click="switchToEditMode">{{ base.name }}</span>
				<div class="bizproc-rag-selector__base-view-desc">{{ base.description }}</div>
			</template>
		</div>
	`
	};

	const BEFORE_SUBMIT_EVENT = 'Bizproc:SetupTemplate:beforeSubmit';
	const FOCUSABLE_SELECTOR = 'input:not([type="hidden"]), textarea, select, button, [role="button"], [tabindex]:not([tabindex="-1"])';
	const COMFORTABLE_VISIBLE_ZONE_TOP = 1 / 3;
	const COMFORTABLE_VISIBLE_ZONE_BOTTOM = 2 / 3;
	const ACCESS_DENIED_ERROR_CODE = 'ACCESS_DENIED';
	const ErrorTypes = Object.freeze({
		REQUIRED: 'required',
		LOADING: 'loading'
	});

	// The state of a base the server last confirmed. Switching the source away and back returns to it,
	// because the saved files are persistent ids that only the saved base may send back.
	const savedBases = new WeakMap();
	function getSourceType(base) {
		return base.sourceType === 'note' ? 'note' : 'files';
	}
	function getSavedBase(base) {
		return savedBases.get(ui_vue3.toRaw(base)) ?? null;
	}
	function rememberSavedBase(base) {
		savedBases.set(ui_vue3.toRaw(base), {
			uid: base.uid,
			name: base.name,
			description: base.description,
			fileIds: [...(base.fileIds ?? [])],
			fileIdsReplaces: base.fileIdsReplaces ?? null,
			sourceType: base.sourceType,
			collection: base.collection ? {
				...base.collection
			} : null
		});
	}
	function restoreSavedBase(base, savedBase) {
		Object.assign(base, {
			...savedBase,
			fileIds: [...savedBase.fileIds],
			collection: savedBase.collection ? {
				...savedBase.collection
			} : null
		});
	}

	// @vue/component
	const RagAppComponent = {
		name: 'RagAppComponent',
		components: {
			KnowledgeBaseComponent,
			UiButton: ui_vue3_components_button.Button
		},
		inject: ['templateId'],
		props: {
			/** @type Array<KnowledgeBase> */
			existedKnowledgeBases: {
				type: Array,
				default: () => []
			},
			modelValue: {
				type: [Array, String],
				default: () => []
			},
			isMultiple: {
				type: Boolean,
				default: false
			},
			isRequired: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue'],
		data() {
			return {
				bases: this.existedKnowledgeBases ?? [],
				isSaving: false,
				isLoading: false,
				errorType: null,
				errorMessage: '',
				baseErrors: []
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			buttonAddBaseText() {
				return this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_ADD_KNOWLEDGE_BASE_BUTTON_TEXT');
			},
			isRagAvailable() {
				const settings = main_core.Extension.getSettings('bizproc.rag-selector');
				return settings.get('isAvailable', false);
			},
			isNoteAvailable() {
				const settings = main_core.Extension.getSettings('bizproc.rag-selector');
				return settings.get('isNoteAvailable', false);
			},
			basesCount() {
				return this.bases.length;
			},
			maxBasesCount() {
				if (this.isMultiple) {
					const settings = main_core.Extension.getSettings('bizproc.rag-selector');
					return settings.get('maxBasesCountPerField', 1);
				}
				return 1;
			},
			showAddButton() {
				return this.basesCount < this.maxBasesCount;
			},
			loadingErrorText() {
				if (this.errorType === ErrorTypes.LOADING) {
					return this.errorMessage;
				}
				return '';
			},
			isRequiredError() {
				return this.errorType === ErrorTypes.REQUIRED;
			}
		},
		watch: {
			modelValue(newIds, oldIds) {
				if (!deepEqual(newIds, oldIds)) {
					this.loadInitialBases();
				}
			},
			bases: {
				handler() {
					this.clearError();
				},
				deep: true
			}
		},
		created() {
			this.baseComponents = new Map();
			this.baseRenderKeys = new WeakMap();
			this.nextBaseRenderKey = 0;
			this.bases.filter(base => base.uid).forEach(base => rememberSavedBase(base));
		},
		async mounted() {
			main_core_events.EventEmitter.subscribe(BEFORE_SUBMIT_EVENT, this.onSendAll);
			const slider = BX.SidePanel.Instance.getTopSlider();
			if (slider) {
				main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onClose', this.cleanupSubscriptions);
			}
			await this.loadInitialBases();
		},
		beforeUnmount() {
			this.cleanupSubscriptions();
		},
		methods: {
			async loadInitialBases() {
				const initialValues = main_core.Type.isArray(this.modelValue) ? this.modelValue : [this.modelValue];
				const idsToLoad = initialValues.filter(Boolean);
				if (idsToLoad.length === 0) {
					return;
				}
				this.isLoading = true;
				try {
					const answers = await Promise.allSettled(idsToLoad.map(uid => KnowledgeBaseApi.get(uid, this.templateId)));

					// A refusal of access drops its own base and leaves the neighbours alone: an agent copied
					// before the binding existed carries a uid of somebody else, and its owner has to be able to
					// make a base of their own and save. Every other failure stays blocking and keeps the whole
					// list, because a save over a dropped base would overwrite the uid of a base that is still there.
					const blocked = answers.find(answer => answer.status === 'rejected' && !this.isAccessDeniedError(answer.reason));
					if (blocked) {
						this.errorMessage = this.getErrorFromResponse(blocked.reason);
						this.errorType = ErrorTypes.LOADING;
						return;
					}
					this.bases = answers.filter(answer => answer.status === 'fulfilled').map(answer => answer.value);
					this.bases.forEach(base => rememberSavedBase(base));
				} finally {
					this.isLoading = false;
				}
			},
			isAccessDeniedError(response) {
				return main_core.Type.isArrayFilled(response?.errors) && response.errors.some(error => error.code === ACCESS_DENIED_ERROR_CODE);
			},
			getErrorFromResponse(response) {
				if (!response.errors) {
					return '';
				}
				if (!main_core.Type.isArrayFilled(response.errors)) {
					return this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_LOAD_BASES_ERROR');
				}
				const [firstError] = response.errors;
				return firstError.message;
			},
			onAddBase() {
				this.bases.push(this.makeEmptyKnowledgeBase());
			},
			makeEmptyKnowledgeBase() {
				return {
					uid: '',
					name: '',
					description: '',
					fileIds: [],
					fileIdsReplaces: null,
					sourceType: 'files',
					collection: null
				};
			},
			onBaseSourceChanged(index, sourceType) {
				const base = this.bases[index];
				if (!base || getSourceType(base) === sourceType) {
					return;
				}
				const savedBase = getSavedBase(base);
				if (savedBase && getSourceType(savedBase) === sourceType) {
					restoreSavedBase(base, savedBase);
					return;
				}
				base.sourceType = sourceType;
				base.uid = '';
				if (sourceType === 'files') {
					base.collection = null;
				}
			},
			onBasePropertyUpdated(index, changed) {
				if (!this.bases[index]) {
					return;
				}
				const baseToUpdate = this.bases[index];
				const currentValue = baseToUpdate[changed.name];
				if (changed.name === 'pickerError') {
					const newErrors = [...this.baseErrors];
					newErrors[index] = changed.value;
					this.baseErrors = newErrors;
					return;
				}
				if (deepEqual(currentValue, changed.value)) {
					return;
				}
				if (changed.name === 'collection' && baseToUpdate.sourceType === 'note') {
					const savedBase = getSavedBase(baseToUpdate);
					const isSavedCollection = savedBase?.sourceType === 'note' && Boolean(changed.value?.id) && Number(savedBase.collection?.id) === Number(changed.value.id);
					baseToUpdate.uid = isSavedCollection ? savedBase.uid : '';
				}
				const newErrors = [...this.baseErrors];
				if (newErrors[index]) {
					newErrors[index] = '';
				}
				this.baseErrors = newErrors;
				baseToUpdate[changed.name] = changed.value;
			},
			onBaseRemove(index) {
				this.bases.splice(index, 1);
				this.clearError();
			},
			emitIds() {
				const savedUids = this.bases.map(base => base.uid).filter(Boolean);
				this.$emit('update:modelValue', savedUids);
			},
			validate() {
				this.clearError();
				const errors = [];
				let isAllValid = true;
				if (this.isRequired && this.bases.length === 0) {
					this.errorMessage = this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_VALIDATION_REQUIRED');
					this.errorType = ErrorTypes.REQUIRED;
					return false;
				}
				this.bases.forEach((base, index) => {
					if (this.isBaseIncomplete(base)) {
						errors[index] = this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_VALIDATION_INCOMPLETE');
						isAllValid = false;
					} else {
						errors[index] = '';
					}
				});
				this.baseErrors = errors;
				return isAllValid;
			},
			isBaseIncomplete(base) {
				if (base.uid && base.isAvailable === false) {
					return false;
				}
				if (base.sourceType === 'note') {
					return !Number.isInteger(base.collection?.id);
				}
				return !main_core.Type.isString(base.name) || base.name.trim() === '' || !main_core.Type.isString(base.description) || base.description.trim() === '' || !main_core.Type.isArrayFilled(base.fileIds);
			},
			async onSendAll() {
				if (!this.validate()) {
					await this.focusFirstInvalidTarget();
					return false;
				}
				this.isSaving = true;
				let failedBaseIndex = -1;
				try {
					for (let i = 0; i < this.bases.length; i++) {
						failedBaseIndex = i;
						const baseToSave = this.bases[i];
						// eslint-disable-next-line no-await-in-loop
						const savedBase = await this.saveBase(baseToSave);
						const currentBases = [...this.bases];
						currentBases[i] = savedBase;
						this.bases = currentBases;
						rememberSavedBase(this.bases[i]);
					}
					this.emitIds();
				} catch (error) {
					this.baseErrors = this.bases.map((base, index) => index === failedBaseIndex ? this.getErrorFromResponse(error) : '');
					return false;
				} finally {
					this.isSaving = false;
				}
				return true;
			},
			saveBase(base) {
				if (base.sourceType === 'note' && base.uid) {
					return Promise.resolve(base);
				}
				if (base.uid) {
					return this.updateBase(base);
				}
				if (base.sourceType === 'note') {
					return this.createFromNote(base);
				}
				return this.createBase(base);
			},
			async createBase(base) {
				const modifyResult = await KnowledgeBaseApi.create(this.templateId, base.name, base.description, base.fileIds);
				return {
					...base,
					fileIds: modifyResult.fileIds,
					uid: modifyResult.uid,
					fileIdsReplaces: modifyResult.fileIdsReplaces
				};
			},
			async createFromNote(base) {
				const modifyResult = await KnowledgeBaseApi.createFromNote(base.collection.id, this.templateId);
				return {
					...base,
					uid: modifyResult.uid
				};
			},
			async updateBase(base) {
				const modifyResult = await KnowledgeBaseApi.update(base.uid, this.templateId, base.name, base.description, base.fileIds);
				return {
					...base,
					fileIds: modifyResult.fileIds,
					fileIdsReplaces: modifyResult.fileIdsReplaces
				};
			},
			clearError() {
				this.clearErrorAnchors();
				this.errorType = null;
				this.errorMessage = '';
				this.baseErrors = [];
			},
			async focusFirstInvalidTarget() {
				await this.$nextTick();
				const target = this.findFirstInvalidTarget();
				if (!target) {
					return;
				}
				this.ensureTargetCanReceiveFocus(target);
				try {
					target.focus({
						preventScroll: true
					});
				} catch {
					target.focus();
				}
				this.scrollInvalidTargetIntoView(target);
			},
			findFirstInvalidTarget() {
				const baseIndex = this.baseErrors.findIndex(error => main_core.Type.isStringFilled(error));
				if (baseIndex >= 0) {
					const base = this.bases[baseIndex];
					if (base) {
						const baseNode = this.getBaseNode(base);
						if (baseNode) {
							return this.findFirstInvalidBaseTarget(base, baseNode);
						}
					}
				}
				return this.$refs.addButton?.$el ?? null;
			},
			findFirstInvalidBaseTarget(base, baseNode) {
				const fallbackTarget = baseNode.querySelector('.bizproc-rag-selector__base-error') ?? baseNode;
				if (base.sourceType === 'note') {
					const collectionRow = baseNode.querySelector('[data-testid="bizproc-rag-selector-collection-row"]');
					return collectionRow?.querySelector(FOCUSABLE_SELECTOR) ?? collectionRow ?? fallbackTarget;
				}
				if (!main_core.Type.isString(base.name) || base.name.trim() === '') {
					return baseNode.querySelector('[data-testid="bizproc-rag-selector-name-field"]') ?? fallbackTarget;
				}
				if (!main_core.Type.isString(base.description) || base.description.trim() === '') {
					return baseNode.querySelector('[data-testid="bizproc-rag-selector-description-field"]') ?? fallbackTarget;
				}
				if (!main_core.Type.isArrayFilled(base.fileIds)) {
					const uploaderRow = baseNode.querySelector('.ui-form-row.--uploader');
					return uploaderRow?.querySelector(FOCUSABLE_SELECTOR) ?? uploaderRow ?? fallbackTarget;
				}
				return fallbackTarget;
			},
			setBaseComponent(base, component) {
				if (component) {
					this.baseComponents.set(base, component);
					return;
				}
				this.baseComponents.delete(base);
			},
			getBaseNode(base) {
				return this.baseComponents.get(base)?.$el ?? null;
			},
			getBaseRenderKey(base) {
				if (main_core.Type.isStringFilled(base.uid)) {
					return base.uid;
				}
				if (!this.baseRenderKeys.has(base)) {
					this.nextBaseRenderKey++;
					this.baseRenderKeys.set(base, `new-${this.nextBaseRenderKey}`);
				}
				return this.baseRenderKeys.get(base);
			},
			ensureTargetCanReceiveFocus(target) {
				if (target.matches(FOCUSABLE_SELECTOR)) {
					return;
				}
				target.setAttribute('tabindex', '0');
				target.setAttribute('data-rag-selector-error-anchor', 'true');
			},
			clearErrorAnchors() {
				this.baseComponents.forEach(component => {
					component?.$el?.querySelectorAll('[data-rag-selector-error-anchor="true"]').forEach(node => {
						node.removeAttribute('tabindex');
						node.removeAttribute('data-rag-selector-error-anchor');
					});
				});
			},
			scrollInvalidTargetIntoView(target) {
				const row = target.closest('.ui-form-row') ?? target.closest('.bizproc-rag-selector__base');
				if (!row) {
					return;
				}
				const container = this.findScrollableContainer(row);
				if (!container || !this.isScrollableContainer(container)) {
					if (!this.isInvalidTargetComfortablyVisibleInViewport(row)) {
						row.scrollIntoView({
							block: 'center',
							inline: 'nearest'
						});
					}
					return;
				}
				if (this.isInvalidTargetComfortablyVisible(row, container)) {
					return;
				}
				const rowBox = row.getBoundingClientRect();
				const containerBox = container.getBoundingClientRect();
				container.scrollTop += rowBox.top + rowBox.height / 2 - (containerBox.top + containerBox.height / 2);
			},
			findScrollableContainer(row) {
				let container = row.parentElement;
				while (container && container !== document.body) {
					if (this.isScrollableContainer(container)) {
						return container;
					}
					container = container.parentElement;
				}
				return null;
			},
			isScrollableContainer(container) {
				if (container.scrollHeight <= container.clientHeight) {
					return false;
				}
				const overflowY = getComputedStyle(container).overflowY;
				return ['auto', 'scroll', 'overlay'].includes(overflowY);
			},
			isInvalidTargetComfortablyVisible(row, container) {
				const rowBox = row.getBoundingClientRect();
				const containerBox = container.getBoundingClientRect();
				const comfortableTop = containerBox.top + containerBox.height * COMFORTABLE_VISIBLE_ZONE_TOP;
				const comfortableBottom = containerBox.top + containerBox.height * COMFORTABLE_VISIBLE_ZONE_BOTTOM;
				const rowCenter = rowBox.top + rowBox.height / 2;
				return rowCenter >= comfortableTop && rowCenter <= comfortableBottom;
			},
			isInvalidTargetComfortablyVisibleInViewport(row) {
				const rowBox = row.getBoundingClientRect();
				const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
				const comfortableTop = viewportHeight * COMFORTABLE_VISIBLE_ZONE_TOP;
				const comfortableBottom = viewportHeight * COMFORTABLE_VISIBLE_ZONE_BOTTOM;
				const rowCenter = rowBox.top + rowBox.height / 2;
				return rowCenter >= comfortableTop && rowCenter <= comfortableBottom;
			},
			cleanupSubscriptions() {
				main_core_events.EventEmitter.unsubscribe(BEFORE_SUBMIT_EVENT, this.onSendAll);
				const slider = BX.SidePanel.Instance.getTopSlider();
				if (slider) {
					main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onClose', this.cleanupSubscriptions);
				}
			}
		},
		template: `
		<div data-testid="bizproc-rag-selector">
		<div v-if="!isRagAvailable" class="ui-alert ui-alert-danger">
			<span class="ui-alert-message">{{ $Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_NOT_AVAILABLE_ERROR') }}</span>
		</div>
		<template v-else>
			<div v-if="loadingErrorText" class="ui-alert ui-alert-danger">
				<span class="ui-alert-message">{{ loadingErrorText }}</span>
			</div>
			<KnowledgeBaseComponent
				v-for="(base, index) in bases"
				:key="getBaseRenderKey(base)"
				:ref="(component) => setBaseComponent(base, component)"
				:base="base"
				:saving="isSaving"
				:error="baseErrors[index] ?? ''"
				:isNoteAvailable="isNoteAvailable"
				:sourceGroup="'rag-source-' + index"
				@updated="onBasePropertyUpdated(index, $event)"
				@sourceChanged="onBaseSourceChanged(index, $event)"
				@remove="onBaseRemove(index)"
			/>
			<UiButton
				v-if="showAddButton"
				ref="addButton"
				:text="buttonAddBaseText" 
				:disabled="isSaving"
				:style="AirButtonStyle.OUTLINE_ACCENT_2"
				:size="ButtonSize.SMALL"
				@click="onAddBase"
				type="button"
			/>
			<div v-if="isRequiredError" class="bizproc-setup-template__error-text">
				<div class="ui-icon-set --warning"></div>
				{{ errorMessage }}
			</div>
		</template>
		</div>
	`
	};

	function initRagDevApp(container, isMultiple = false, existedKnowledgeBases = [], templateId = 0) {
		const app = ui_vue3.BitrixVue.createApp(RagAppComponent, {
			isMultiple,
			existedKnowledgeBases
		});
		// the panel of an agent gets it from the setup form; here it stands in for that form
		app.provide('templateId', templateId);
		app.mount(container);
	}

	exports.RagAppComponent = RagAppComponent;
	exports.initRagDevApp = initRagDevApp;

})(this.BX.Bizproc.RagSelector = this.BX.Bizproc.RagSelector || {}, BX.Vue3, BX, BX.Event, BX.Vue3.Components, BX.UI, BX, BX.UI, BX.UI.Dialogs, BX.UI.IconSet, BX.UI.IconSet, BX.UI.System.RadioButton, BX.UI.Uploader, BX.UI.Uploader);
//# sourceMappingURL=rag-selector.bundle.js.map
