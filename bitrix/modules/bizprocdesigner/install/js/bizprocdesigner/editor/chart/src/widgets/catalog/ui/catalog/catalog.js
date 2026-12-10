import { Event, Loc, Text, Type } from 'main.core';
import { UI } from 'ui.notification';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { storeToRefs } from 'ui.vue3.pinia';
import {
	computed,
	nextTick,
	onMounted,
	onUnmounted,
	toValue,
	useTemplateRef,
	watch,
	type Ref,
} from 'ui.vue3';
import {
	isKeyboardBusyByOverlay,
	useBlockDiagram,
	useHistory,
	useKeyboardShortcuts,
	KEY_TOKEN,
} from 'bizprocdesigner.block-diagram';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore, BLOCK_TYPES } from '../../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { useLoc, useFeature } from '../../../../shared/composables';
import { EDITOR_ACTION_ID } from '../../../../entities/hotkeys';
import {
	HeaderLayout,
	HeaderLogo,
	CatalogGroupList,
	CatalogGroup,
	CatalogGroupEmptyLabel,
	CatalogGroupIcon,
	CatalogItem,
	SearchResultsLayout,
	SearchResultsLabel,
	SearchResultsEmptyLabel,
	useCatalogStore,
	getDragItemSlotName,
	CatalogItemTooltip,
} from '../../../../entities/catalog';
import type {
	CatalogMenuGroup,
	CatalogMenuItem,
	CatalogMenuItemId,
	GetDragItemSlotName,
	SearchResults,
} from '../../../../entities/catalog';
import {
	HoverCatalogLayout,
	FixedCatalogBurgerBtn,
	SearchCatalogItemsInput,
	ChangeCatalogGroup,
	ChangeFoundedCatalogGroup,
	ChangeFoundedCatalogItem,
	BackToGroupsBtn,
	useCatalogKeyboardNavigation,
	focusFirstOfCatalogLevel,
	CATALOG_LEVEL,
} from '../../../../features/catalog';
import { useDataViewDefinitionStore } from '../../../../features/data-view-editor';
import { focusProgrammatically, isEditableElement } from '../../../../shared/utils';
import { TemplateBlockCatalogItem } from './template-block-catalog-item.ts';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Text2Xs } from 'ui.system.typography.vue';

// What `useTemplateRef()` holds for a component: its public instance, and the root element with it.
type ComponentTemplateRef = Ref<?{ $el: ?HTMLElement }>;

function elementOf(componentRef: ComponentTemplateRef): ?HTMLElement
{
	return toValue(componentRef)?.$el ?? null;
}

/**
 * The keyboard follows the panel the way it follows the search and the map: into the catalog it has
 * just opened, and back onto the button that opened it once the panel folds away.
 *
 * The entry point of an opened catalog is the first element of the level it shows - the list of
 * groups, an open group or the search results alike. The list of groups is not that entry point by
 * itself: an open group covers it and takes it out of the focus order, so a keyboard sent there
 * would land nowhere. The search field is deliberately not the entry point either: the canvas hands
 * a focused field nothing but Escape, so the very combo that opened the panel would stop closing it.
 */
function followCatalogWithFocus(
	isExpanded: boolean,
	level: string,
	openGroupId: ?string,
	panelRef: ComponentTemplateRef,
	burgerRef: ComponentTemplateRef,
): void
{
	if (!isExpanded)
	{
		elementOf(burgerRef)?.focus();

		return;
	}

	const panel = elementOf(panelRef);

	if (!focusFirstOfCatalogLevel(panel, level, openGroupId))
	{
		focusProgrammatically(panel);
	}
}

/**
 * The keyboard leaving a group returns to the header of that group. A group opened from a found
 * item may have no header on the level that comes up - the search results hold only the groups the
 * query found - and then the keyboard enters that level as it would enter it anew, instead of
 * standing on the panel itself.
 */
function focusCatalogGroup(panelRef: ComponentTemplateRef, groupId: ?string, level: string): void
{
	const panel = elementOf(panelRef);
	const group = groupId === null
		? null
		: panel?.querySelector(`[data-group-id="${CSS.escape(groupId)}"]`);

	if (focusProgrammatically(group) || focusFirstOfCatalogLevel(panel, level))
	{
		return;
	}

	focusProgrammatically(panel);
}

type CatalogSetup = {
	requestAddNode: (item: CatalogMenuItem) => void,
	leaveOpenedGroup: () => void,
	onPanelKeyDown: (event: KeyboardEvent) => void,
	isExpandedCatalog: boolean,
	searchResultsCount: number,
	searchResults: SearchResults,
	currentGroup: CatalogMenuGroup | null,
	currentItem: CatalogMenuItem | null,
	groups: Array<CatalogMenuGroup>,
	highlightedItems: Set<CatalogMenuItemId>,
	getDragItemSlotName: GetDragItemSlotName,
};

// @vue/component
export const Catalog = {
	name: 'CatalogWidget',
	components: {
		TemplateBlockCatalogItem,
		BIcon,
		Text2Xs,
		UiButton,
		HoverCatalogLayout,
		HeaderLogo,
		HeaderLayout,
		CatalogGroupList,
		CatalogGroup,
		CatalogGroupEmptyLabel,
		CatalogGroupIcon,
		CatalogItem,
		SearchResultsLayout,
		SearchResultsLabel,
		SearchResultsEmptyLabel,
		FixedCatalogBurgerBtn,
		SearchCatalogItemsInput,
		ChangeCatalogGroup,
		ChangeFoundedCatalogGroup,
		ChangeFoundedCatalogItem,
		BackToGroupsBtn,
		CatalogItemTooltip,
	},
	props: {
		dragDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['addNode'],
	// eslint-disable-next-line max-lines-per-function
	setup(props, { emit }): CatalogSetup
	{
		const catalogStore = useCatalogStore();
		const diagram = diagramStore();
		const definitions = useTemplateBlocksStore();
		const history = useHistory();
		const { getMessage } = useLoc();
		const { isFeatureAvailable } = useFeature();
		const canEditTemplateBlocks = computed(() => !diagram.isWriteLocked && !diagram.templateBlockScope
			&& isFeatureAvailable(FeatureCode.templateBlocks));
		async function deleteTemplateBlock(item)
		{
			if (!canEditTemplateBlocks.value)
			{
				return;
			}
			const id = item.properties.DefinitionId;
			const count = definitions.usageCount(id, diagram.blocks);
			if (!definitions.removeDefinition(id, diagram.blocks))
			{
				const lang = Type.isFunction(Loc.getCurrentLang) ? Loc.getCurrentLang() : Loc.getMessage('LANGUAGE_ID');
				const locale = ['ru', 'en', 'de', 'kz'].includes(lang) ? (lang === 'kz' ? 'kk-KZ' : lang) : undefined;
				const formattedCount = new Intl.NumberFormat(locale, { useGrouping: count >= 10000 }).format(count);
				UI.Notification.Center.notify({
					content: Text.encode(getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DELETE_REFUSED', {
						'#COUNT#': formattedCount, '#TITLE#': item.title,
					}) ?? ''),
				});

				return;
			}
			await nextTick();
			await history.makeSnapshot();
			diagram.scheduleDraftSave();
		}

		async function renameTemplateBlock(item, title)
		{
			const definition = definitions.getDefinition(item.properties.DefinitionId);
			if (!canEditTemplateBlocks.value || !definition || title.trim() === '' || definition.title === title.trim())
			{
				return;
			}
			definition.title = title.trim();
			for (const usage of diagram.blocks)
			{
				if (usage.activity?.Type === 'NodeSubWorkflowActivity'
					&& usage.activity.Properties?.DefinitionId === definition.id)
				{
					usage.activity.Properties.Title = definition.title;
					diagram.setBlockCurrentTimestamp(usage);
				}
			}
			await nextTick();
			await history.makeSnapshot();
			diagram.scheduleDraftSave();
		}
		const {
			isExpandedCatalog,
			isFixedCatalog,
			groups,
			currentGroup,
			currentItem,
			searchResultsCount,
			searchResults,
			highlightedItems,
			isShowFoundedGroupItems,
			isShowSearchResults,
		} = storeToRefs(catalogStore);
		const { isOpen: isDataViewEditorOpen } = storeToRefs(useDataViewDefinitionStore());
		const { inputState, isDisabledBlockDiagram } = useBlockDiagram();
		const catalogPanel = useTemplateRef('catalogPanel');
		const burgerBtn = useTemplateRef('burgerBtn');

		// A group is entered two ways - by an ordinary click and from the search results - and both
		// of them are left by the same key.
		const isGroupOpened = computed((): boolean => {
			return toValue(currentGroup) !== null || toValue(isShowFoundedGroupItems) === true;
		});

		// Which of the three views is on screen. They do not nest: an open group covers the list of
		// groups, and the search results replace both.
		const level = computed((): string => {
			if (toValue(isShowSearchResults))
			{
				return CATALOG_LEVEL.SEARCH_RESULTS;
			}

			return toValue(currentGroup) === null ? CATALOG_LEVEL.GROUPS : CATALOG_LEVEL.GROUP_ITEMS;
		});

		useCatalogKeyboardNavigation({
			panelRef: catalogPanel,
			isExpanded: isExpandedCatalog,
			level,
		});

		// The claim is not display data and lives exactly as long as the open group does.
		let unsubscribeEscape = null;
		let isFieldFocused = isEditableElement(document.activeElement);
		// Set while the way out of a group is taking the keyboard back to the group it left: the
		// level that comes up is not to be followed into its first element then.
		let isReturningFromGroup = false;

		// Without the second call the press would change nothing on screen: what the panel shows is
		// `isExpandedCatalog`, and the two actions that move it answer the pointer alone and refuse
		// to touch a pinned catalog.
		function toggleFixedCatalogFromKeyboard(event: KeyboardEvent): void
		{
			if (isKeyboardBusyByOverlay() || toValue(isDisabledBlockDiagram))
			{
				return;
			}

			// A press the catalog refuses belongs to the browser, so the action goes off only once
			// the guards let the press through.
			event.preventDefault();

			catalogStore.toggleFixedCatalog();
			catalogStore.setExpandedCatalog(toValue(isFixedCatalog));

			// The press moves nothing on screen but the panel, so it says where it left the keyboard.
			void nextTick(() => {
				followCatalogWithFocus(
					toValue(isFixedCatalog),
					toValue(level),
					toValue(currentGroup)?.id ?? null,
					catalogPanel,
					burgerBtn,
				);
			});
		}

		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.TOGGLE_CATALOG,
				handler: toggleFixedCatalogFromKeyboard,
				preventDefault: false,
			},
		]);

		// The one way out of a group: the back button, Escape and ArrowLeft all end in one state and
		// leave the keyboard in one place.
		function leaveOpenedGroup(): void
		{
			// Read before the reset: the group content goes away with the back button standing in it,
			// and a keyboard left there stands on <body> by the time the panel is redrawn.
			const leftGroupId = toValue(currentGroup)?.id ?? null;
			const isFocusInPanel = elementOf(catalogPanel)?.contains(document.activeElement) === true;

			catalogStore.resetFoundedGroupView();

			// The keyboard is moved only when it was already in the panel: a user working elsewhere
			// on the page keeps their place.
			if (!isFocusInPanel)
			{
				return;
			}

			isReturningFromGroup = true;
			void nextTick(() => {
				isReturningFromGroup = false;
				focusCatalogGroup(catalogPanel, leftGroupId, toValue(level));
			});
		}

		// The keys give way to a popup shown above the catalog, which owns them. A click on the back
		// button does not: a popup left open would lock the button otherwise.
		function closeOpenedGroup(): void
		{
			if (isKeyboardBusyByOverlay())
			{
				return;
			}

			leaveOpenedGroup();
		}

		// Both halves are idempotent: the widget asks for a key it may already hold and gives up one
		// it may have given up already.
		function claimEscape(): void
		{
			if (unsubscribeEscape === null)
			{
				unsubscribeEscape = inputState.onExclusive(KEY_TOKEN.ESCAPE, closeOpenedGroup);
			}
		}

		function releaseEscapeClaim(): void
		{
			unsubscribeEscape?.();
			unsubscribeEscape = null;
		}

		// The exclusive channel reaches past the layers above the canvas, so a claim held a moment
		// too long takes Escape from the whole page - the inline rename of a node first of all,
		// which cancels by the very same key, and the data view editor window, which is a modal of
		// its own and is unknown to `isKeyboardBusyByOverlay()`.
		function syncEscapeClaim(): void
		{
			if (toValue(isGroupOpened) && !isFieldFocused && !toValue(isDataViewEditorOpen))
			{
				claimEscape();

				return;
			}

			releaseEscapeClaim();
		}

		// `focusout` names where the focus goes next and `focusin` where it landed. Reading
		// `activeElement` instead would miss a focus that fell to the body: no `focusin` follows it.
		function onFocusChanged(event: FocusEvent): void
		{
			isFieldFocused = isEditableElement(
				event.type === 'focusout' ? event.relatedTarget : event.target,
			);
			syncEscapeClaim();
		}

		watch(isGroupOpened, syncEscapeClaim);
		watch(isDataViewEditorOpen, syncEscapeClaim);

		// Entering a group and leaving it are not focus moves but a redraw of the panel, so the two
		// keys that do it stay with the widget. Entering is already spelled by the group itself
		// (ArrowRight and Enter on its header); what is left here is the way out, and it ends where
		// Escape ends - on the group that was left.
		function onPanelKeyDown(event: KeyboardEvent): void
		{
			if (event.key !== 'ArrowLeft' || isEditableElement(event.target) || !toValue(isGroupOpened))
			{
				return;
			}

			event.preventDefault();
			closeOpenedGroup();
		}

		// A level that goes away takes the focused element with it, and a keyboard left there falls
		// to the body. It follows the content into the first element of the new level - except on
		// the way out of a group, where `leaveOpenedGroup()` puts it back on the group: into the
		// list of groups or into the search results a found group was opened from.
		watch(level, (newLevel: string, previousLevel: string) => {
			const isLeavingGroup = newLevel === CATALOG_LEVEL.GROUPS
				&& previousLevel === CATALOG_LEVEL.GROUP_ITEMS
			;
			const shouldFollow = !isLeavingGroup
				&& !isReturningFromGroup
				&& !isFieldFocused
				&& elementOf(catalogPanel)?.contains(document.activeElement) === true
			;

			if (!shouldFollow)
			{
				return;
			}

			void nextTick(() => focusFirstOfCatalogLevel(
				elementOf(catalogPanel),
				newLevel,
				toValue(currentGroup)?.id ?? null,
			));
		});

		onMounted(() => {
			Event.bind(document, 'focusin', onFocusChanged);
			Event.bind(document, 'focusout', onFocusChanged);
		});

		onUnmounted(() => {
			Event.unbind(document, 'focusin', onFocusChanged);
			Event.unbind(document, 'focusout', onFocusChanged);
			releaseEscapeClaim();
		});

		// The catalog asks for a node and does not add one: it knows nothing of the canvas, and the
		// shell above turns the card into a block and hands it over.
		function requestAddNode(item: CatalogMenuItem): void
		{
			emit('addNode', item);
		}

		/* A trigger says so above its name in the tooltip; the other kinds introduce themselves by the node alone. */
		const getItemKicker = (item: Object): string => {
			return item?.type === BLOCK_TYPES.TRIGGER
				? getMessage('BIZPROCDESIGNER_EDITOR_CATALOG_ITEM_KIND_TRIGGER')
				: '';
		};

		return {
			Outline,
			getItemKicker,
			canEditTemplateBlocks,
			deleteTemplateBlock,
			renameTemplateBlock,
			getMessage,
			AirButtonStyle,
			ButtonSize,
			requestAddNode,
			leaveOpenedGroup,
			onPanelKeyDown,
			isExpandedCatalog,
			searchResultsCount,
			searchResults,
			currentGroup,
			currentItem,
			groups,
			highlightedItems,
			getDragItemSlotName,
		};
	},
	template: `
		<HoverCatalogLayout
			ref="catalogPanel"
			@keydown="onPanelKeyDown"
		>
			<template #header>
				<HeaderLayout :expanded="isExpandedCatalog">
					<template #switcher>
						<FixedCatalogBurgerBtn ref="burgerBtn"/>
					</template>
					<template #logo>
						<HeaderLogo/>
					</template>
				</HeaderLayout>
			</template>

			<template #search>
				<SearchCatalogItemsInput :focusable="isExpandedCatalog"/>
			</template>

			<template #content>
				<CatalogGroupList
					:groups="groups"
					:currentGroup="currentGroup"
				>
					<template #group="{ group }">
						<ChangeCatalogGroup :group="group"
							:class="{ 'bizprocdesigner-template-block-catalog-group': group.isTemplateBlockGroup,
								'bizprocdesigner-template-block-visual': group.isTemplateBlockGroup }">
							<template #icon>
								<BIcon v-if="group.isTemplateBlockGroup" :name="Outline.BOX" :size="24"
									color="var(--bizprocdesigner-template-block-accent)"/>
								<CatalogGroupIcon v-else :iconName="group.icon"/>
							</template>

							<template #back>
								<BackToGroupsBtn
									:groupTitle="group.title"
									:collapsed="!isExpandedCatalog"
									@back="leaveOpenedGroup"
								>
									<template #icon>
										<BIcon v-if="group.isTemplateBlockGroup" :name="Outline.BOX" :size="22"
											color="var(--bizprocdesigner-template-block-accent)"/>
										<CatalogGroupIcon v-else :iconName="group.icon"/>
									</template>
								</BackToGroupsBtn>
							</template>

							<template #items>
								<CatalogItemTooltip
									v-for="item in group.items"
									:key="item.id"
									:kicker="getItemKicker(item)"
									:title="item.title"
									:subtitle="item.subtitle"
								>
									<TemplateBlockCatalogItem v-if="group.isTemplateBlockGroup"
										:item="item" :active="highlightedItems.has(item.id) && isExpandedCatalog"
										:dragDisabled="dragDisabled" :canEdit="canEditTemplateBlocks"
										@rename="renameTemplateBlock" @delete="deleteTemplateBlock"
										@addNode="requestAddNode(item)">
										<template #[getDragItemSlotName(item.type)]="{ item }">
											<slot :name="getDragItemSlotName(item.type)" :item="item"/>
										</template>
									</TemplateBlockCatalogItem>
									<CatalogItem v-else
										:item="item"
										:active="highlightedItems.has(item.id) && isExpandedCatalog"
										:dragDisabled="dragDisabled"
										@keydown.enter.stop.prevent="requestAddNode(item)"
									>
										<template #[getDragItemSlotName(item.type)]="{ item }">
											<slot
												:name="getDragItemSlotName(item.type)"
												:item="item"
											/>
										</template>
									</CatalogItem>
								</CatalogItemTooltip>
								<Text2Xs v-if="group.isTemplateBlockGroup"
									className="bizprocdesigner-template-block-catalog-hint bizprocdesigner-template-block-visual__muted">
									{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CATALOG_HINT') }}
								</Text2Xs>
							</template>

							<template #empty-label>
								<Text2Xs v-if="group.isTemplateBlockGroup">
									{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CATALOG_EMPTY') }}
								</Text2Xs>
								<CatalogGroupEmptyLabel v-else/>
							</template>
						</ChangeCatalogGroup>
					</template>
				</CatalogGroupList>
			</template>

			<template #search-results>
				<SearchResultsLayout
					:groups="searchResults.groups"
					:items="searchResults.items"
					:collapsed="!isExpandedCatalog"
				>

					<template #group="{ group }">
						<ChangeFoundedCatalogGroup :group="group">
							<template #icon>
								<CatalogGroupIcon :iconName="group.icon"/>
							</template>
						</ChangeFoundedCatalogGroup>
					</template>

					<template #item="{ item }">
						<CatalogItemTooltip
							:kicker="getItemKicker(item)"
							:title="item.title"
							:subtitle="item.subtitle"
						>
							<ChangeFoundedCatalogItem
								:item="item"
								:dragDisabled="dragDisabled"
								@addNode="requestAddNode"
							>
								<template #[getDragItemSlotName(item.type)]="{ item }">
									<slot
										:name="getDragItemSlotName(item.type)"
										:item="item"
									/>
								</template>
							</ChangeFoundedCatalogItem>
						</CatalogItemTooltip>
					</template>

					<template #empty-label>
						<SearchResultsEmptyLabel/>
					</template>
				</SearchResultsLayout>
			</template>

			<template #footer>
				<slot name="footer"/>
			</template>
		</HoverCatalogLayout>
	`,
};
