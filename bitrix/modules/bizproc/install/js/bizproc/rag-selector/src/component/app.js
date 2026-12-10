import { Extension, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { toRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import 'ui.alerts';
import 'ui.forms';
import 'ui.layout-form';

import { KnowledgeBaseApi } from '../api';
import { type KnowledgeBase, type KnowledgeBaseSourceType } from '../types';
import { deepEqual } from '../utils';
import { KnowledgeBaseComponent } from './base';

const BEFORE_SUBMIT_EVENT = 'Bizproc:SetupTemplate:beforeSubmit';
const FOCUSABLE_SELECTOR = 'input:not([type="hidden"]), textarea, select, button, [role="button"], [tabindex]:not([tabindex="-1"])';
const COMFORTABLE_VISIBLE_ZONE_TOP = 1 / 3;
const COMFORTABLE_VISIBLE_ZONE_BOTTOM = 2 / 3;

const ACCESS_DENIED_ERROR_CODE = 'ACCESS_DENIED';

const ErrorTypes = Object.freeze({
	REQUIRED: 'required',
	LOADING: 'loading',
});

// The state of a base the server last confirmed. Switching the source away and back returns to it,
// because the saved files are persistent ids that only the saved base may send back.
const savedBases: WeakMap<KnowledgeBase, KnowledgeBase> = new WeakMap();

function getSourceType(base: KnowledgeBase): KnowledgeBaseSourceType
{
	return base.sourceType === 'note' ? 'note' : 'files';
}

function getSavedBase(base: KnowledgeBase): ?KnowledgeBase
{
	return savedBases.get(toRaw(base)) ?? null;
}

function rememberSavedBase(base: KnowledgeBase): void
{
	savedBases.set(toRaw(base), {
		uid: base.uid,
		name: base.name,
		description: base.description,
		fileIds: [...(base.fileIds ?? [])],
		fileIdsReplaces: base.fileIdsReplaces ?? null,
		sourceType: base.sourceType,
		collection: base.collection ? { ...base.collection } : null,
	});
}

function restoreSavedBase(base: KnowledgeBase, savedBase: KnowledgeBase): void
{
	Object.assign(base, {
		...savedBase,
		fileIds: [...savedBase.fileIds],
		collection: savedBase.collection ? { ...savedBase.collection } : null,
	});
}

// @vue/component
export const RagAppComponent = {
	name: 'RagAppComponent',
	components: { KnowledgeBaseComponent, UiButton },
	inject: ['templateId'],
	props: {
		/** @type Array<KnowledgeBase> */
		existedKnowledgeBases: {
			type: Array,
			default: () => [],
		},
		modelValue: {
			type: [Array, String],
			default: () => [],
		},
		isMultiple: {
			type: Boolean,
			default: false,
		},
		isRequired: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue'],
	data(): {
		errorMessage: string,
		isSaving: boolean,
		isLoading: boolean,
		bases: Array<KnowledgeBase>,
		errorType: ?string,
		baseErrors: Array<string>,
		}
	{
		return {
			bases: this.existedKnowledgeBases ?? [],
			isSaving: false,
			isLoading: false,
			errorType: null,
			errorMessage: '',
			baseErrors: [],
		};
	},
	computed: {
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		buttonAddBaseText(): string
		{
			return this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_ADD_KNOWLEDGE_BASE_BUTTON_TEXT');
		},
		isRagAvailable(): boolean
		{
			const settings = Extension.getSettings('bizproc.rag-selector');

			return settings.get('isAvailable', false);
		},
		isNoteAvailable(): boolean
		{
			const settings = Extension.getSettings('bizproc.rag-selector');

			return settings.get('isNoteAvailable', false);
		},
		basesCount(): number
		{
			return this.bases.length;
		},
		maxBasesCount(): number
		{
			if (this.isMultiple)
			{
				const settings = Extension.getSettings('bizproc.rag-selector');

				return settings.get('maxBasesCountPerField', 1);
			}

			return 1;
		},
		showAddButton(): boolean
		{
			return this.basesCount < this.maxBasesCount;
		},
		loadingErrorText(): string
		{
			if (this.errorType === ErrorTypes.LOADING)
			{
				return this.errorMessage;
			}

			return '';
		},
		isRequiredError(): boolean
		{
			return this.errorType === ErrorTypes.REQUIRED;
		},
	},
	watch: {
		modelValue(newIds: string | Array<string>, oldIds: string | Array<string>): void
		{
			if (!deepEqual(newIds, oldIds))
			{
				this.loadInitialBases();
			}
		},
		bases: {
			handler(): void
			{
				this.clearError();
			},
			deep: true,
		},
	},
	created(): void
	{
		this.baseComponents = new Map();
		this.baseRenderKeys = new WeakMap();
		this.nextBaseRenderKey = 0;
		this.bases.filter((base) => base.uid).forEach((base) => rememberSavedBase(base));
	},
	async mounted(): void
	{
		EventEmitter.subscribe(BEFORE_SUBMIT_EVENT, this.onSendAll);

		const slider = BX.SidePanel.Instance.getTopSlider();
		if (slider)
		{
			EventEmitter.subscribe(slider, 'SidePanel.Slider:onClose', this.cleanupSubscriptions);
		}

		await this.loadInitialBases();
	},
	beforeUnmount(): void
	{
		this.cleanupSubscriptions();
	},

	methods: {
		async loadInitialBases(): Promise<void>
		{
			const initialValues = Type.isArray(this.modelValue) ? this.modelValue : [this.modelValue];

			const idsToLoad = initialValues.filter(Boolean);

			if (idsToLoad.length === 0)
			{
				return;
			}

			this.isLoading = true;
			try
			{
				const answers = await Promise.allSettled(
					idsToLoad.map((uid) => KnowledgeBaseApi.get(uid, this.templateId)),
				);

				// A refusal of access drops its own base and leaves the neighbours alone: an agent copied
				// before the binding existed carries a uid of somebody else, and its owner has to be able to
				// make a base of their own and save. Every other failure stays blocking and keeps the whole
				// list, because a save over a dropped base would overwrite the uid of a base that is still there.
				const blocked = answers.find(
					(answer) => answer.status === 'rejected' && !this.isAccessDeniedError(answer.reason),
				);
				if (blocked)
				{
					this.errorMessage = this.getErrorFromResponse(blocked.reason);
					this.errorType = ErrorTypes.LOADING;

					return;
				}

				this.bases = answers
					.filter((answer) => answer.status === 'fulfilled')
					.map((answer) => answer.value)
				;
				this.bases.forEach((base) => rememberSavedBase(base));
			}
			finally
			{
				this.isLoading = false;
			}
		},
		isAccessDeniedError(response: Object): boolean
		{
			return Type.isArrayFilled(response?.errors)
				&& response.errors.some((error) => error.code === ACCESS_DENIED_ERROR_CODE)
			;
		},
		getErrorFromResponse(response: Object): string
		{
			if (!response.errors)
			{
				return '';
			}

			if (!Type.isArrayFilled(response.errors))
			{
				return this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_LOAD_BASES_ERROR');
			}

			const [firstError] = response.errors;

			return firstError.message;
		},
		onAddBase(): void
		{
			this.bases.push(this.makeEmptyKnowledgeBase());
		},
		makeEmptyKnowledgeBase(): KnowledgeBase
		{
			return {
				uid: '',
				name: '',
				description: '',
				fileIds: [],
				fileIdsReplaces: null,
				sourceType: 'files',
				collection: null,
			};
		},
		onBaseSourceChanged(index: number, sourceType: string): void
		{
			const base = this.bases[index];
			if (!base || getSourceType(base) === sourceType)
			{
				return;
			}

			const savedBase = getSavedBase(base);
			if (savedBase && getSourceType(savedBase) === sourceType)
			{
				restoreSavedBase(base, savedBase);

				return;
			}

			base.sourceType = sourceType;
			base.uid = '';
			if (sourceType === 'files')
			{
				base.collection = null;
			}
		},
		onBasePropertyUpdated(index: number, changed: {name: string, value: any}): void
		{
			if (!this.bases[index])
			{
				return;
			}

			const baseToUpdate = this.bases[index];
			const currentValue = baseToUpdate[changed.name];
			if (changed.name === 'pickerError')
			{
				const newErrors = [...this.baseErrors];
				newErrors[index] = changed.value;
				this.baseErrors = newErrors;

				return;
			}

			if (deepEqual(currentValue, changed.value))
			{
				return;
			}

			if (changed.name === 'collection' && baseToUpdate.sourceType === 'note')
			{
				const savedBase = getSavedBase(baseToUpdate);
				const isSavedCollection = savedBase?.sourceType === 'note'
					&& Boolean(changed.value?.id)
					&& Number(savedBase.collection?.id) === Number(changed.value.id)
				;
				baseToUpdate.uid = isSavedCollection ? savedBase.uid : '';
			}

			const newErrors = [...this.baseErrors];
			if (newErrors[index])
			{
				newErrors[index] = '';
			}
			this.baseErrors = newErrors;

			baseToUpdate[changed.name] = changed.value;
		},
		onBaseRemove(index: number): void
		{
			this.bases.splice(index, 1);
			this.clearError();
		},
		emitIds(): void
		{
			const savedUids = this.bases.map((base) => base.uid).filter(Boolean);

			this.$emit('update:modelValue', savedUids);
		},
		validate(): boolean
		{
			this.clearError();
			const errors = [];
			let isAllValid = true;

			if (this.isRequired && this.bases.length === 0)
			{
				this.errorMessage = this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_VALIDATION_REQUIRED');
				this.errorType = ErrorTypes.REQUIRED;

				return false;
			}

			this.bases.forEach((base, index) => {
				if (this.isBaseIncomplete(base))
				{
					errors[index] = this.$Bitrix.Loc.getMessage('BIZPROC_JS_RAG_SELECTOR_VALIDATION_INCOMPLETE');
					isAllValid = false;
				}
				else
				{
					errors[index] = '';
				}
			});

			this.baseErrors = errors;

			return isAllValid;
		},
		isBaseIncomplete(base: KnowledgeBase): boolean
		{
			if (base.uid && base.isAvailable === false)
			{
				return false;
			}

			if (base.sourceType === 'note')
			{
				return !Number.isInteger(base.collection?.id);
			}

			return (
				!Type.isString(base.name) || base.name.trim() === ''
				|| !Type.isString(base.description) || base.description.trim() === ''
				|| !Type.isArrayFilled(base.fileIds)
			);
		},
		async onSendAll(): Promise<boolean>
		{
			if (!this.validate())
			{
				await this.focusFirstInvalidTarget();

				return false;
			}

			this.isSaving = true;
			let failedBaseIndex = -1;
			try
			{
				for (let i = 0; i < this.bases.length; i++)
				{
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
			}
			catch (error)
			{
				this.baseErrors = this.bases.map((base, index) => (
					index === failedBaseIndex
						? this.getErrorFromResponse(error)
						: ''
				));

				return false;
			}
			finally
			{
				this.isSaving = false;
			}

			return true;
		},
		saveBase(base: KnowledgeBase): Promise<void>
		{
			if (base.sourceType === 'note' && base.uid)
			{
				return Promise.resolve(base);
			}

			if (base.uid)
			{
				return this.updateBase(base);
			}

			if (base.sourceType === 'note')
			{
				return this.createFromNote(base);
			}

			return this.createBase(base);
		},
		async createBase(base: KnowledgeBase): Promise<void>
		{
			const modifyResult = await KnowledgeBaseApi.create(
				this.templateId,
				base.name,
				base.description,
				base.fileIds,
			);

			return {
				...base,
				fileIds: modifyResult.fileIds,
				uid: modifyResult.uid,
				fileIdsReplaces: modifyResult.fileIdsReplaces,
			};
		},
		async createFromNote(base: KnowledgeBase): Promise<void>
		{
			const modifyResult = await KnowledgeBaseApi.createFromNote(base.collection.id, this.templateId);

			return {
				...base,
				uid: modifyResult.uid,
			};
		},
		async updateBase(base: KnowledgeBase): Promise<void>
		{
			const modifyResult = await KnowledgeBaseApi.update(
				base.uid,
				this.templateId,
				base.name,
				base.description,
				base.fileIds,
			);

			return {
				...base,
				fileIds: modifyResult.fileIds,
				fileIdsReplaces: modifyResult.fileIdsReplaces,
			};
		},
		clearError(): void
		{
			this.clearErrorAnchors();
			this.errorType = null;
			this.errorMessage = '';
			this.baseErrors = [];
		},
		async focusFirstInvalidTarget(): Promise<void>
		{
			await this.$nextTick();

			const target = this.findFirstInvalidTarget();
			if (!target)
			{
				return;
			}

			this.ensureTargetCanReceiveFocus(target);
			try
			{
				target.focus({ preventScroll: true });
			}
			catch
			{
				target.focus();
			}

			this.scrollInvalidTargetIntoView(target);
		},
		findFirstInvalidTarget(): ?HTMLElement
		{
			const baseIndex = this.baseErrors.findIndex((error) => Type.isStringFilled(error));
			if (baseIndex >= 0)
			{
				const base = this.bases[baseIndex];
				if (base)
				{
					const baseNode = this.getBaseNode(base);
					if (baseNode)
					{
						return this.findFirstInvalidBaseTarget(base, baseNode);
					}
				}
			}

			return this.$refs.addButton?.$el ?? null;
		},
		findFirstInvalidBaseTarget(base: KnowledgeBase, baseNode: HTMLElement): ?HTMLElement
		{
			const fallbackTarget = baseNode.querySelector('.bizproc-rag-selector__base-error') ?? baseNode;

			if (base.sourceType === 'note')
			{
				const collectionRow = baseNode.querySelector('[data-testid="bizproc-rag-selector-collection-row"]');

				return collectionRow?.querySelector(FOCUSABLE_SELECTOR) ?? collectionRow ?? fallbackTarget;
			}

			if (!Type.isString(base.name) || base.name.trim() === '')
			{
				return baseNode.querySelector('[data-testid="bizproc-rag-selector-name-field"]') ?? fallbackTarget;
			}

			if (!Type.isString(base.description) || base.description.trim() === '')
			{
				return baseNode.querySelector('[data-testid="bizproc-rag-selector-description-field"]') ?? fallbackTarget;
			}

			if (!Type.isArrayFilled(base.fileIds))
			{
				const uploaderRow = baseNode.querySelector('.ui-form-row.--uploader');

				return uploaderRow?.querySelector(FOCUSABLE_SELECTOR) ?? uploaderRow ?? fallbackTarget;
			}

			return fallbackTarget;
		},
		setBaseComponent(base: KnowledgeBase, component: ?Object): void
		{
			if (component)
			{
				this.baseComponents.set(base, component);

				return;
			}

			this.baseComponents.delete(base);
		},
		getBaseNode(base: KnowledgeBase): ?HTMLElement
		{
			return this.baseComponents.get(base)?.$el ?? null;
		},
		getBaseRenderKey(base: KnowledgeBase): string
		{
			if (Type.isStringFilled(base.uid))
			{
				return base.uid;
			}

			if (!this.baseRenderKeys.has(base))
			{
				this.nextBaseRenderKey++;
				this.baseRenderKeys.set(base, `new-${this.nextBaseRenderKey}`);
			}

			return this.baseRenderKeys.get(base);
		},
		ensureTargetCanReceiveFocus(target: HTMLElement): void
		{
			if (target.matches(FOCUSABLE_SELECTOR))
			{
				return;
			}

			target.setAttribute('tabindex', '0');
			target.setAttribute('data-rag-selector-error-anchor', 'true');
		},
		clearErrorAnchors(): void
		{
			this.baseComponents.forEach((component) => {
				component?.$el?.querySelectorAll('[data-rag-selector-error-anchor="true"]').forEach((node) => {
					node.removeAttribute('tabindex');
					node.removeAttribute('data-rag-selector-error-anchor');
				});
			});
		},
		scrollInvalidTargetIntoView(target: HTMLElement): void
		{
			const row = target.closest('.ui-form-row') ?? target.closest('.bizproc-rag-selector__base');
			if (!row)
			{
				return;
			}

			const container = this.findScrollableContainer(row);
			if (!container || !this.isScrollableContainer(container))
			{
				if (!this.isInvalidTargetComfortablyVisibleInViewport(row))
				{
					row.scrollIntoView({ block: 'center', inline: 'nearest' });
				}

				return;
			}

			if (this.isInvalidTargetComfortablyVisible(row, container))
			{
				return;
			}

			const rowBox = row.getBoundingClientRect();
			const containerBox = container.getBoundingClientRect();
			container.scrollTop += (rowBox.top + rowBox.height / 2) - (containerBox.top + containerBox.height / 2);
		},
		findScrollableContainer(row: HTMLElement): ?HTMLElement
		{
			let container = row.parentElement;
			while (container && container !== document.body)
			{
				if (this.isScrollableContainer(container))
				{
					return container;
				}

				container = container.parentElement;
			}

			return null;
		},
		isScrollableContainer(container: HTMLElement): boolean
		{
			if (container.scrollHeight <= container.clientHeight)
			{
				return false;
			}

			const overflowY = getComputedStyle(container).overflowY;

			return ['auto', 'scroll', 'overlay'].includes(overflowY);
		},
		isInvalidTargetComfortablyVisible(row: HTMLElement, container: HTMLElement): boolean
		{
			const rowBox = row.getBoundingClientRect();
			const containerBox = container.getBoundingClientRect();
			const comfortableTop = containerBox.top + (containerBox.height * COMFORTABLE_VISIBLE_ZONE_TOP);
			const comfortableBottom = containerBox.top + (containerBox.height * COMFORTABLE_VISIBLE_ZONE_BOTTOM);
			const rowCenter = rowBox.top + (rowBox.height / 2);

			return rowCenter >= comfortableTop && rowCenter <= comfortableBottom;
		},
		isInvalidTargetComfortablyVisibleInViewport(row: HTMLElement): boolean
		{
			const rowBox = row.getBoundingClientRect();
			const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
			const comfortableTop = viewportHeight * COMFORTABLE_VISIBLE_ZONE_TOP;
			const comfortableBottom = viewportHeight * COMFORTABLE_VISIBLE_ZONE_BOTTOM;
			const rowCenter = rowBox.top + (rowBox.height / 2);

			return rowCenter >= comfortableTop && rowCenter <= comfortableBottom;
		},
		cleanupSubscriptions(): void
		{
			EventEmitter.unsubscribe(BEFORE_SUBMIT_EVENT, this.onSendAll);

			const slider = BX.SidePanel.Instance.getTopSlider();
			if (slider)
			{
				EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onClose', this.cleanupSubscriptions);
			}
		},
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
	`,
};
