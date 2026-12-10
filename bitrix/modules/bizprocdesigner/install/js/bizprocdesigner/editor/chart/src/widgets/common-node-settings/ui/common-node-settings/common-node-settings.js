import { Event } from 'main.core';
import { isKeyboardBusyByOverlay, useBlockDiagram, KEY_TOKEN, type InputState } from 'bizprocdesigner.block-diagram';
import { type Ref } from 'ui.vue3';
import { type MenuItemOptions } from 'ui.vue3.components.menu';
import { mapState, mapWritableState, mapActions } from 'ui.vue3.pinia';

import { useAppStore } from '../../../../entities/app';
import { diagramStore as useDiagramStore, isContentBlockPlaceholder } from '../../../../entities/blocks';
import { useCatalogStore } from '../../../../entities/catalog';
import {
	CommonNodeSettingsForm,
	CommonNodeSettingsPreview,
	useCommonNodeSettingsStore,
} from '../../../../entities/common-node-settings';
import { useDefaultTitle } from '../../../../features/catalog';
import { useDataViewDefinitionStore } from '../../../../features/data-view-editor';
import { type NodeContext } from '../../../../features/node-settings/utils/expression-builder-sources';
import { isExpressionBuilderOpenOrClosing } from '../../../../features/node-settings/utils/expression-builder-mount';
import { ValueSelectorProvider } from '../../../../features/node-settings/utils/value-selector-provider';
import { TestRunNodeSection } from '../../../../features/test-run';
import { useLoc } from '../../../../shared/composables';
import { NODE_SETTINGS_TABS } from '../../../../shared/constants';
import { EditorChartTabs } from '../../../../shared/ui';
import { isEditableElement } from '../../../../shared/utils';
import { releaseFocusFromSettings } from '../../../../shared/utils/focus-rescue';
import { BlockMediator } from '../../../blocks/lib';

const ACTIVITY_NAME = 'SetupTemplateActivity';

// @vue/components
export const CommonNodeSettings = {
	name: 'CommonNodeSettings',
	components: {
		CommonNodeSettingsForm,
		CommonNodeSettingsPreview,
		EditorChartTabs,
		TestRunNodeSection,
	},
	setup(): {
		getMessage: () => string,
		blockMediator: BlockMediator,
		getDefaultTitle: Function,
		inputState: InputState,
		blockDiagramRef: Ref<?HTMLElement>,
		}
	{
		const { getMessage } = useLoc();
		const { getDefaultTitle } = useDefaultTitle();
		const { inputState, blockDiagramRef } = useBlockDiagram();

		return {
			getMessage,
			blockMediator: new BlockMediator(),
			getDefaultTitle,
			inputState,
			blockDiagramRef,
		};
	},
	watch: {
		isVisible(): void
		{
			this.syncEscapeClaim();
		},
		isDataViewEditorOpen(): void
		{
			this.syncEscapeClaim();
		},
	},
	created(): void
	{
		// Kept off `data`: neither the claim nor the focus answer is display state.
		this.escapeClaim = null;
		this.isFieldFocused = isEditableElement(document.activeElement);
	},
	mounted(): void
	{
		Event.bind(document, 'focusin', this.onFocusChanged);
		Event.bind(document, 'focusout', this.onFocusChanged);
		this.syncEscapeClaim();
	},
	beforeUnmount(): void
	{
		Event.unbind(document, 'focusin', this.onFocusChanged);
		Event.unbind(document, 'focusout', this.onFocusChanged);
		this.releaseEscapeClaim();
	},
	computed: {
		...mapState(useDataViewDefinitionStore, { isDataViewEditorOpen: 'isOpen' }),
		...mapState(useCommonNodeSettingsStore, [
			'isVisible',
			'block',
		]),
		...mapWritableState(useCommonNodeSettingsStore, ['selectedTabId']),
		...mapState(useDiagramStore, [
			'documentType',
			'contentBlockScope',
		]),
		...mapState(useCatalogStore, [
			'contentBlockProducers',
			'contentBlockConsumers',
		]),
		...mapState(useAppStore, [
			'isShownRightPanel',
		]),
		isSetupTemplateActivity(): boolean
		{
			return this.block.activity.Type === ACTIVITY_NAME;
		},
		// The form hands over the representation stored on the block, while the canvas resolves the same
		// one through the scope of the diagram. Telling one from the other is the job of the place of
		// use: the row itself gets the answer as a property and never goes for the stores.
		hasPlaceholderContentBlock(): boolean
		{
			return Boolean(this.block) && isContentBlockPlaceholder(
				this.block,
				this.contentBlockScope,
				this.contentBlockProducers,
				this.contentBlockConsumers,
			);
		},
		defaultTitle(): string
		{
			return this.block ? this.getDefaultTitle(this.block.activity, this.block.node?.defaultTitle) : '';
		},
		moreMenuItems(): Array<MenuItemOptions>
		{
			return this.block ? this.blockMediator.getSettingsBlockMenuOptions(this.block) : [];
		},
		tabs(): Map
		{
			return new Map(
				[
					[
						NODE_SETTINGS_TABS.basic,
						{
							id: NODE_SETTINGS_TABS.basic,
							title: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TAB_BASIC'),
						},
					],
					[
						NODE_SETTINGS_TABS.rules,
						{
							id: NODE_SETTINGS_TABS.rules,
							title: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TAB_RULES'),
						},
					],
				],
			);
		},
	},
	methods: {
		createSelectionProvider(getNodeContext: () => ?NodeContext): ValueSelectorProvider
		{
			return new ValueSelectorProvider(getNodeContext);
		},
		...mapActions(useAppStore, ['hideRightPanel', 'setShowPreviewPanel']),
		...mapActions(useCommonNodeSettingsStore, [
			'hideSettings',
		]),
		// Every way out of the panel goes through here, so the cross and Escape leave the keyboard in
		// the same place: on the canvas root.
		onCloseSettings(): void
		{
			this.returnFocusToCanvas();
			this.hideSettings();
			this.hideRightPanel();
		},
		returnFocusToCanvas(): void
		{
			releaseFocusFromSettings([this.blockDiagramRef]);
		},
		onShowRules(): void
		{
			this.selectedTabId = NODE_SETTINGS_TABS.rules;
		},
		// Escape repeats the cross of this branch one for one, and a popup over the panel closes
		// first.
		onEscapeCloseSettings(): void
		{
			if (isKeyboardBusyByOverlay() || isExpressionBuilderOpenOrClosing())
			{
				return;
			}

			this.onCloseSettings();
		},
		// Escape typed in a field belongs to the field, and the exclusive channel would take it
		// away from there too. The data view editor window is a modal of its own and is unknown to
		// `isKeyboardBusyByOverlay()`, so the claim is given up for as long as it stands open.
		syncEscapeClaim(): void
		{
			if (this.isVisible && !this.isFieldFocused && !this.isDataViewEditorOpen)
			{
				this.claimEscape();

				return;
			}

			this.releaseEscapeClaim();
		},
		// `focusout` names where the focus goes next, `focusin` where it landed; see `catalog.js`.
		onFocusChanged(event: FocusEvent): void
		{
			this.isFieldFocused = isEditableElement(
				event.type === 'focusout' ? event.relatedTarget : event.target,
			);
			this.syncEscapeClaim();
		},
		claimEscape(): void
		{
			if (this.escapeClaim === null)
			{
				this.escapeClaim = this.inputState.onExclusive(
					KEY_TOKEN.ESCAPE,
					this.onEscapeCloseSettings,
				);
			}
		},
		releaseEscapeClaim(): void
		{
			this.escapeClaim?.();
			this.escapeClaim = null;
		},
	},
	template: `
		<CommonNodeSettingsForm
			v-if="isVisible"
			:block="block"
			:documentType="documentType"
			:panelAlreadyOpened="isShownRightPanel"
			:isSetupTemplateActivity="isSetupTemplateActivity"
			:selectedTabId="selectedTabId"
			:defaultTitle="defaultTitle"
			:createSelectionProvider="createSelectionProvider"
			@close="onCloseSettings"
			@showPreview="setShowPreviewPanel"
		>
			<template #header>
				<slot
					name="header"
					:block="block"
					:moreMenuItems="moreMenuItems"
					:onDeletedBlock="onCloseSettings"
				/>
			</template>

			<template #tabs>
				<EditorChartTabs
					v-model="selectedTabId"
					:tabs="tabs"
				/>
			</template>

			<template #data-inspector-toggle>
				<slot name="data-inspector-toggle" />
			</template>

			<template #common-node-settings-preview="{ title, contentBlock }">
				<CommonNodeSettingsPreview
					:title="title"
					:contentBlock="contentBlock"
					:isContentBlockPlaceholder="hasPlaceholderContentBlock"
					@showRules="onShowRules"
				/>
			</template>

			<template #test-run-section="{ blockId }">
				<TestRunNodeSection :blockId="blockId"/>
			</template>
		</CommonNodeSettingsForm>
	`,
};
