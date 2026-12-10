import { markRaw, toRaw } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { mapState, mapActions } from 'ui.vue3.pinia';
import { LiveAnnouncer } from 'ui.a11y';
import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { normalizeSearchText } from 'bizprocdesigner.lib.search';

import {
	InspectorSearch,
	InspectorViewModeButton,
	NodeDataInspectorLayout,
	InspectorSchemeView,
	InspectorGridView,
	InspectorCloseButton,
	InspectorEmptyState,
	InspectorSkeleton,
	type InspectorViewItemBase,
} from '../../../../entities/node-data-inspector';
import { NavigateGridView, FilterGridView } from '../../../../features/node-data-inspector';
import { AddOutput } from '../../../../features/template-blocks/index.ts';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/index.ts';
import { useNodeSettingsStore } from '../../../../entities/node-settings';
import { useAppStore } from '../../../../entities/app';
import { diagramStore } from '../../../../entities/blocks/stores';

import { useNodeDataInspectorStore } from '../../../../shared/stores/node-data-inspector-store';
import { getTemplateDataProvider } from '../../../../shared/utils/template-data-provider';
import {
	type ActivityData,
	type Block,
	type TemplateDataGeneralGroup,
} from '../../../../shared/types';

import { mapTemplateGroupsToView } from '../../utils/map-provider-data-to-view';
import {
	ViewMode,
	ViewModeConfigs,
	SchemeViewGroupKey,
	SKELETON_DELAY_MS,
} from './const';
import {
	createPreparedItemsRequestState,
	createPreparedItemsRequestVersion,
	destroyPreparedItemsRequestState,
	filterWorkflowData,
	prepareCurrentItems,
	type PreparedItemsRequestState,
} from './node-data-inspector-utils';

function initializeInspectorScope()
{
	const inspector = useNodeDataInspectorStore();
	if (inspector.block && inspector.blockDefinitionId === undefined)
	{
		const source = toRaw(inspector.block);
		const isRoot = diagramStore().blocks.some((block) => toRaw(block) === source);
		const definition = isRoot ? null : Object.values(useTemplateBlocksStore().definitions)
			.find(({ blocks }) => blocks.some((block) => toRaw(block) === source));
		const activityData = inspector.activityData;
		inspector.setBlock(inspector.block, definition?.id ?? null);
		inspector.setActivityData(activityData);
	}
}

const InspectorContextProvider = markRaw({
	name: 'InspectorContextProvider',
	props: {
		fieldActions: { type: Object, required: true },
		outputSelection: { type: Object, required: true },
	},
	provide()
	{
		return {
			inspectorFieldActions: this.fieldActions,
			bizprocdesignerOutputSelection: this.outputSelection,
		};
	},
	template: '<slot/>',
});

// @vue/component
export const NodeDataInspector = {
	name: 'NodeDataInspector',
	components: {
		BIcon,
		NodeDataInspectorLayout,
		InspectorSearch,
		InspectorViewModeButton,
		InspectorSchemeView,
		InspectorGridView,
		InspectorCloseButton,
		InspectorEmptyState,
		InspectorSkeleton,
		NavigateGridView,
		FilterGridView,
	},

	setup()
	{
		initializeInspectorScope();

		return {};
	},

	data(): {
		searchValue: string,
		viewMode: $Keys<typeof ViewModeConfigs>,
		providedItems: ?Object,
		providedItemsBlockId: ?string,
		preparedItemsRequestState: PreparedItemsRequestState,
		updateRafId: ?number,
		skeletonDelayTimeoutId: ?number,
		isSkeletonDelayElapsed: boolean,
		} {
		return {
			searchValue: '',
			viewMode: ViewMode.SCHEME,
			providedItems: null,
			providedItemsBlockId: null,
			providedItemsContext: null,
			preparedItemsRequestState: createPreparedItemsRequestState(),
			updateRafId: null,
			skeletonDelayTimeoutId: null,
			isSkeletonDelayElapsed: false,
		};
	},
	computed: {
		...mapState(useNodeDataInspectorStore, [
			'activityData',
			'countRowsOnPage',
			'currentPageNumber',
			'selectedGridViewGroup',
			'lastValues',
			'lastValuesInvalidations',
			'foundItemsFocusRequest',
			'foundItems',
			'checkedFilters',
			'contextGeneration',
			'blockDefinitionId',
		]),
		...mapState(useNodeDataInspectorStore, { inspectedBlock: 'block' }),
		...mapState(useNodeSettingsStore, {
			settingsBlock: 'block',
			settingsPorts: 'ports',
			settingsLoading: 'isLoading',
			settingsDefinitionId: 'blockDefinitionId',
		}),
		...mapState(diagramStore, ['templateId', 'isWriteLocked']),
		...mapState(diagramStore, { diagramBlocks: 'scopeBlocks', diagramConnections: 'scopeConnections' }),
		block(): ?Block
		{
			if (this.blockDefinitionId === undefined)
			{
				return this.inspectedBlock;
			}
			const diagram = diagramStore();
			const blocks = diagram.graphBlocksOf(this.blockDefinitionId ?? null);

			return blocks.find((block) => block.id === this.inspectedBlock?.id) ?? this.inspectedBlock;
		},
		inspectorContextProvider: () => InspectorContextProvider,
		inspectorFieldActions()
		{
			const context = useNodeDataInspectorStore().captureContext();

			return {
				component: AddOutput,
				props: (item) => {
					if (!this.isInspectorContextCurrent(context))
					{
						return null;
					}
					const definition = useTemplateBlocksStore().getDefinition(context.definitionId);
					const match = /^{=([^:]+):([^}]+)}$/.exec(item.value ?? '');
					const block = definition?.blocks.find(({ activity }) => activity?.Name === match?.[1]);
					const property = block?.activity.ReturnProperties?.find(({ Id }) => Id === match?.[2]);

					return property ? {
						definitionId: definition.id,
						innerName: block.activity.Name,
						returnProperty: property,
						isContextCurrent: () => this.isInspectorContextCurrent(context),
					} : null;
				},
			};
		},
		inspectorOutputSelection()
		{
			const context = useNodeDataInspectorStore().captureContext();

			return {
				isDisabled: () => this.isWriteLocked || !this.isInspectorContextCurrent(context),
				change: (selection) => {
					if (!this.isWriteLocked && this.isInspectorContextCurrent(context) && this.block)
					{
						EventEmitter.emit('bizprocdesigner:output-selection:change', {
							...selection,
							blockId: context.blockId,
							definitionId: context.definitionId,
							isContextCurrent: () => this.isInspectorContextCurrent(context),
						});
					}
				},
			};
		},
		mappedTemplateData(): { groups: Array<TemplateDataGeneralGroup> }
		{
			const items = this.providedItems;

			if (!items)
			{
				return {
					groups: [],
				};
			}

			const ports = !this.settingsLoading
				&& this.settingsBlock?.id === this.block?.id
				&& (this.settingsDefinitionId ?? null) === (this.blockDefinitionId ?? null)
				&& (this.contextGeneration === undefined || toRaw(this.settingsBlock) === toRaw(this.block))
				&& Array.isArray(this.settingsPorts)
				? this.settingsPorts
				: this.block?.ports ?? []
			;

			return {
				groups: mapTemplateGroupsToView(
					items,
					ports,
					this.lastValues,
					this.block,
					this.foundItems,
					this.checkedFilters,
				),
			};
		},
		templateData(): { groups: Array<TemplateDataGeneralGroup> }
		{
			const normalizedSearchValue = Type.isStringFilled(this.searchValue)
				? normalizeSearchText(this.searchValue.trim())
				: ''
			;

			if (!normalizedSearchValue)
			{
				return this.mappedTemplateData;
			}

			return this.filterWorkflowData(this.mappedTemplateData, normalizedSearchValue);
		},
		viewModeConfigList(): $Values<typeof ViewModeConfigs>
		{
			return Object.values(ViewModeConfigs);
		},
		isEmpty(): boolean
		{
			return !this.templateData?.groups?.length;
		},
		// The snapshot of the selected block has not arrived yet. Never read `isEmpty` for this: it
		// counts the tree already filtered by the search string, so a search without matches would
		// look like loading.
		isSnapshotPending(): boolean
		{
			if (!this.block)
			{
				return false;
			}

			return this.providedItems === null || this.providedItemsBlockId !== this.block.id;
		},
		gridTemplateData(): { groups: Array<TemplateDataGeneralGroup> }
		{
			return {
				groups: (this.templateData?.groups ?? []).filter((g) => g.id !== SchemeViewGroupKey.FILTER),
			};
		},
		Outline: (): typeof Outline => Outline,
		ViewMode: (): typeof ViewMode => ViewMode,
		isGridVisible(): boolean
		{
			return this.viewMode === ViewMode.GRID;
		},
	},
	watch: {
		foundItemsFocusRequest: {
			immediate: true,
			handler(request: ?{ expression: string, id: number }): void
			{
				if (request)
				{
					this.viewMode = ViewMode.SCHEME;
					this.searchValue = '';
				}
			},
		},
		contextGeneration: {
			flush: 'sync',
			handler(): void
			{
				this.providedItems = null;
				this.providedItemsBlockId = null;
				this.providedItemsContext = null;
				this.clearSkeletonDelay();
				const generation = this.contextGeneration;
				void this.$nextTick(() => {
					if (!this.preparedItemsRequestState.isDestroyed
						&& generation === this.contextGeneration && this.isSnapshotPending)
					{
						this.startSkeletonDelay();
					}
				});
				this.scheduleProvidedItemsUpdate();
			},
		},
		// A run began or ended, the scheme was replaced or published: the panel stays open over the
		// snapshot that has just been dropped, so it asks for the new one itself.
		lastValuesInvalidations(): void
		{
			this.loadLastValues(this.templateId, this.block?.id ?? '');
		},
		// Closing the panel drops the block too, and that is not a node to ask the values of.
		'block.id': function(blockId: ?string): void
		{
			if (Type.isStringFilled(blockId))
			{
				this.loadLastValues(this.templateId, blockId);
			}
		},
		block: {
			immediate: true,
			deep: true,
			handler(): void
			{
				initializeInspectorScope();
				if (this.block && toRaw(this.block) !== toRaw(this.inspectedBlock))
				{
					useNodeDataInspectorStore().setBlock(this.block, this.blockDefinitionId ?? null);
				}
				this.scheduleProvidedItemsUpdate();
			},
		},
		diagramBlocks: {
			deep: true,
			handler(): void
			{
				this.scheduleProvidedItemsUpdate();
			},
		},
		diagramConnections: {
			deep: true,
			handler(): void
			{
				this.scheduleProvidedItemsUpdate();
			},
		},
		settingsPorts: {
			deep: true,
			handler(): void
			{
				this.scheduleProvidedItemsUpdate();
			},
		},
		activityData(): void
		{
			this.scheduleProvidedItemsUpdate();
		},
		// The pending state owns the delay before the skeleton: entering it starts the delay,
		// leaving it drops both the delay and the placeholder.
		isSnapshotPending: {
			immediate: true,
			handler(isPending: boolean, wasPending: boolean): void
			{
				if (isPending)
				{
					this.startSkeletonDelay();

					return;
				}

				const wasSkeletonShown = this.isSkeletonDelayElapsed;
				this.clearSkeletonDelay();

				// Losing the block also ends the pending state, and that is not a result to
				// announce. Neither is a snapshot that arrived before the placeholder was shown:
				// there was no loading to report the end of.
				if (wasPending && wasSkeletonShown && this.block)
				{
					this.announceSnapshotReady();
				}
			},
		},
	},
	created()
	{
		// The store serves the snapshot of the node from its cache, so a mount asks for it only
		// when it is not there yet.
		this.loadLastValues(this.templateId, this.block?.id ?? '');
	},
	beforeUnmount()
	{
		destroyPreparedItemsRequestState(this.preparedItemsRequestState);
		if (this.updateRafId !== null)
		{
			cancelAnimationFrame(this.updateRafId);
		}

		this.clearSkeletonDelay();
	},
	methods: {
		...mapActions(useAppStore, ['toggleDataInspectorPanel']),
		...mapActions(useNodeDataInspectorStore, ['resetGridView', 'loadLastValues']),
		isInspectorContextCurrent(context)
		{
			return !this.preparedItemsRequestState.isDestroyed
				&& useNodeDataInspectorStore().isContextCurrent(context)
				&& (diagramStore().templateBlockScope?.definitionId ?? null) === context.definitionId
				&& toRaw(this.block) === context.block;
		},
		scheduleProvidedItemsUpdate(): void
		{
			const requestVersion = createPreparedItemsRequestVersion(this.preparedItemsRequestState);
			if (this.updateRafId !== null)
			{
				cancelAnimationFrame(this.updateRafId);
			}

			if (!this.block)
			{
				this.providedItems = null;
				this.providedItemsBlockId = null;
				this.updateRafId = null;

				return;
			}

			const block = this.block;
			const activityData = this.activityData;
			const context = this.contextGeneration === undefined
				? undefined : useNodeDataInspectorStore().captureContext();
			if (this.providedItemsBlockId !== block.id
				|| (context && (this.providedItemsContext?.generation !== context.generation
					|| this.providedItemsContext?.definitionId !== context.definitionId
					|| this.providedItemsContext?.block !== toRaw(block))))
			{
				this.providedItems = null;
				this.providedItemsBlockId = null;
			}

			this.updateRafId = requestAnimationFrame(() => {
				this.updateRafId = null;
				void this.updateProvidedItems(requestVersion, block, activityData, context);
			});
		},
		async updateProvidedItems(
			requestVersion: number,
			block: Block,
			activityData: ?ActivityData,
			context = undefined,
		): Promise<void>
		{
			const provider = getTemplateDataProvider();
			const preparedItems = await prepareCurrentItems(
				provider,
				this.preparedItemsRequestState,
				requestVersion,
				block,
				activityData,
			);
			if (!preparedItems || (context && !this.isInspectorContextCurrent(context)))
			{
				return;
			}

			this.providedItems = preparedItems;
			this.providedItemsBlockId = block.id;
			this.providedItemsContext = context ?? null;
		},
		startSkeletonDelay(): void
		{
			this.clearSkeletonDelay();
			const context = useNodeDataInspectorStore().captureContext();
			this.skeletonDelayTimeoutId = setTimeout(() => {
				if (!this.isInspectorContextCurrent(context))
				{
					return;
				}
				this.skeletonDelayTimeoutId = null;
				this.isSkeletonDelayElapsed = true;
				this.announceSnapshotLoading();
			}, SKELETON_DELAY_MS);
		},
		clearSkeletonDelay(): void
		{
			if (this.skeletonDelayTimeoutId !== null)
			{
				clearTimeout(this.skeletonDelayTimeoutId);
				this.skeletonDelayTimeoutId = null;
			}

			this.isSkeletonDelayElapsed = false;
		},
		filterWorkflowData(
			data: { groups: Array<InspectorViewItemBase> },
			searchValue: string,
		): { groups: Array<InspectorViewItemBase> }
		{
			return filterWorkflowData(data, searchValue);
		},
		// The placeholder appears without moving focus and carries no live region of its own, so
		// the start of the loading reaches a screen reader only through the announcer.
		announceSnapshotLoading(): void
		{
			const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_LOADING_STATE_TITLE');

			if (Type.isStringFilled(message))
			{
				LiveAnnouncer.announce(message);
			}
		},
		// The replacement of the skeleton moves no focus, so without this the result of the
		// loading never reaches a screen reader.
		announceSnapshotReady(): void
		{
			const message = this.isEmpty
				? Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_EMPTY_STATE_TITLE')
				: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_LOADED_ANNOUNCE')
			;

			if (Type.isStringFilled(message))
			{
				LiveAnnouncer.announce(message);
			}
		},
		onClose(): void
		{
			this.toggleDataInspectorPanel();
			this.resetGridView();
		},
		onViewModeConfigClick(config: $Keys<typeof ViewModeConfigs>): void
		{
			this.viewMode = config;
		},
	},
	template: `
		<component :is="inspectorContextProvider" :key="contextGeneration"
			:fieldActions="inspectorFieldActions" :outputSelection="inspectorOutputSelection">
		<NodeDataInspectorLayout>
			<template #title>
				{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TITLE') }}
			</template>
			<template #header-controls>
				<InspectorCloseButton
					@click="onClose"
				/>
			</template>
			<template #filter>
				<FilterGridView
					v-if="viewMode === ViewMode.GRID"
					:templateData="gridTemplateData"
				/>
			</template>
			<template #search>
				<InspectorSearch
					:modelValue="searchValue"
					@update:modelValue="searchValue = $event"
				/>
			</template>
			<template #view-mode>
				<InspectorViewModeButton
					v-for="{ key, title } in viewModeConfigList"
					:key="key"
					:title="title"
					:isActive="viewMode === key"
					:data-testid="'bizprocdesigner-node-data-inspector-view-mode-' + key"
					@click="onViewModeConfigClick(key)"
				/>
			</template>
			<template #data-viewer>
				<template v-if="isSnapshotPending">
					<InspectorSkeleton v-if="isSkeletonDelayElapsed"/>
				</template>
				<InspectorEmptyState v-else-if="isEmpty"/>
				<InspectorSchemeView
					v-else-if="viewMode === ViewMode.SCHEME"
					:data="templateData"
				/>
				<InspectorGridView
					v-else-if="isGridVisible"
					:countRowsOnPage="countRowsOnPage"
					:currentPageNumber="currentPageNumber"
					:selectedGridViewGroup="selectedGridViewGroup"
				>
					<template #navigate-grid-view="{ totalRowsCount }">
						<NavigateGridView
							:totalRowsCount="totalRowsCount"
						/>
					</template>
				</InspectorGridView>
			</template>
		</NodeDataInspectorLayout>
		</component>
	`,
};
