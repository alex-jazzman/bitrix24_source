import { Dom, Loc, Runtime } from 'main.core';
import { MessageBox } from 'ui.dialogs.messagebox';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { Vue as RadioButtonVue } from 'ui.system.radiobutton';

import { RagFileUploader } from './uploader';

import './css/style.css';

const MAX_DESCRIPTION_LENGTH = 500;
const collectionSelectors = new WeakMap();
const collectionSelectorLoads = new WeakSet();
const collectionSelectorFailures = new WeakSet();
// @vue/component
export const KnowledgeBaseComponent = {
	name: 'KnowledgeBaseComponent',
	components: { RagFileUploader, BIcon, RadioButton: RadioButtonVue.RadioButton },
	props: {
		/** @type KnowledgeBase */
		base: {
			type: Object,
			required: true,
		},
		saving: {
			type: Boolean,
			default: false,
		},
		error: {
			type: String,
			default: '',
		},
		isNoteAvailable: {
			type: Boolean,
			default: false,
		},
		sourceGroup: {
			type: String,
			default: 'rag-source',
		},
	},
	emits: ['updated', 'remove', 'sourceChanged'],
	data(): { isEditing: boolean }
	{
		return {
			isEditing: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		isAvailable(): boolean
		{
			return this.base.isAvailable !== false;
		},
		getCounterValue(): string
		{
			const length = (this.base.description || '').length;

			return `${length}/${MAX_DESCRIPTION_LENGTH}`;
		},
	},
	created(): void
	{
		if (!this.base.uid)
		{
			this.isEditing = true;
		}
	},
	mounted(): void
	{
		this.ensureCollectionSelector();
	},
	updated(): void
	{
		this.ensureCollectionSelector();
	},
	beforeUnmount(): void
	{
		this.destroyCollectionSelector();
	},
	methods: {
		onNameInput(event: Event): void
		{
			this.emitUpdate('name', event.target.value);
		},
		onDescriptionInput(event: Event): void
		{
			const target = event.target;
			let currentValue = target.value;

			if (currentValue.length > MAX_DESCRIPTION_LENGTH)
			{
				currentValue = currentValue.slice(0, MAX_DESCRIPTION_LENGTH);
				target.value = currentValue;
			}

			this.emitUpdate('description', currentValue);
		},
		onFilesChanged(fileIds: Array<string | number>): void
		{
			this.emitUpdate('fileIds', fileIds);
		},
		onSourceChanged(sourceType: string): void
		{
			const currentSourceType = this.base.sourceType === 'note' ? 'note' : 'files';
			if (this.saving || currentSourceType === sourceType)
			{
				return;
			}

			if (sourceType !== 'note')
			{
				this.destroyCollectionSelector();
			}

			this.$emit('sourceChanged', sourceType);
		},
		async ensureCollectionSelector(): Promise<void>
		{
			if (
				this.base.sourceType !== 'note'
				|| !this.$refs.collectionSelector
				|| collectionSelectors.has(this)
				|| collectionSelectorLoads.has(this)
				|| collectionSelectorFailures.has(this)
			)
			{
				return;
			}

			collectionSelectorLoads.add(this);
			try
			{
				const [entitySelectorExtension, themeExtension] = await Promise.all([
					Runtime.loadExtension('ui.entity-selector'),
					Runtime.loadExtension('note.ui.theme-context'),
				]);
				if (this.base.sourceType !== 'note' || !this.$refs.collectionSelector || collectionSelectors.has(this))
				{
					return;
				}

				const { TagSelector } = entitySelectorExtension;
				const { NoteThemeContext } = themeExtension;
				const collection = this.base.collection;
				let selector = null;
				const onSelectionChange = () => {
					const [tag] = selector.getTags();
					const id = Number(tag?.getId());
					this.emitUpdate('collection', Number.isInteger(id) && id > 0
						? { id, title: tag.getTitle() }
						: null);
				};
				const node = this.$refs.collectionSelector;
				const isMobile = Dom.hasClass(document.documentElement, 'note-mobile');

				selector = new TagSelector({
					multiple: false,
					items: collection?.id ? [{
						id: Number(collection.id),
						entityId: 'note-collection',
						title: collection.title,
						animate: false,
					}] : [],
					dialogOptions: {
						width: node.offsetWidth || 432,
						height: isMobile ? 280 : 340,
						popupOptions: {
							className: `${NoteThemeContext.getDesignSystemContext()} note-collection-picker-dropdown`,
						},
						entities: [{
							id: 'note-collection',
							dynamicLoad: true,
							dynamicSearch: true,
							options: { accessLevel: 'view' },
						}],
						recentTabOptions: {
							stubOptions: {
								title: Loc.getMessage('UI_SELECTOR_SEARCH_STUB_TITLE') || '',
							},
						},
					},
					events: {
						onAfterTagAdd: onSelectionChange,
						onAfterTagRemove: onSelectionChange,
						onAfterTagsClear: onSelectionChange,
					},
				});

				NoteThemeContext.applyToTagSelectorOnce(selector);
				const unsubscribeTheme = NoteThemeContext.subscribe(({ data }) => {
					const outer = selector.getOuterContainer();
					if (!outer)
					{
						return;
					}

					Dom.removeClass(outer, NoteThemeContext.resolveDesignSystemContext('light'));
					Dom.removeClass(outer, NoteThemeContext.resolveDesignSystemContext('dark'));
					Dom.addClass(outer, NoteThemeContext.resolveDesignSystemContext(data?.theme));
				});
				selector.renderTo(node);
				NoteThemeContext.themeEntitySelector(selector.getDialog());
				collectionSelectors.set(this, {
					destroy: () => {
						unsubscribeTheme();
						selector.getDialog()?.destroy?.();
						selector.getOuterContainer()?.remove();
					},
				});
			}
			catch
			{
				collectionSelectorFailures.add(this);
				this.emitUpdate('pickerError', Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_NOTE_PICKER_ERROR'));
			}
			finally
			{
				collectionSelectorLoads.delete(this);
			}
		},
		destroyCollectionSelector(): void
		{
			const selector = collectionSelectors.get(this);
			selector?.destroy();
			collectionSelectors.delete(this);
			collectionSelectorFailures.delete(this);
		},
		emitUpdate(name: string, value: any): void
		{
			this.$emit('updated', { name, value });
		},
		switchToEditMode(): void
		{
			if (!this.saving && this.isAvailable)
			{
				this.isEditing = true;
			}
		},
		showConfirmPopup(): void
		{
			const popup = new MessageBox({
				message: this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DELETE_CONFIRM'),
				modal: true,
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
				onOk: (messageBox) => {
					this.$emit('remove');
					messageBox.close();
				},
				okCaption: this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_BASE_DELETE_OK'),
				onCancel: (messageBox) => {
					messageBox.close();
				},
				useAirDesign: true,
				maxWidth: 300,
			});
			popup.show();
		},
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
	`,
};
