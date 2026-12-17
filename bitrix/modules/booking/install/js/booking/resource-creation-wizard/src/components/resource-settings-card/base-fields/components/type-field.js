import { Dom, Event, Loc, Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import {
	Dialog,
	type Item,
	type ItemNode,
	type ItemOptions,
	type Tab,
} from 'ui.entity-selector';
import { Notifier } from 'ui.notification-manager';

import { EntitySelectorEntity, Model } from 'booking.const';
import { resourceTypeFeature } from 'booking.feature.resource-type';
import { RemoveResourceType } from 'booking.lib.remove-resource-type';
import { type ResourceTypeModel } from 'booking.model.resource-types';
import { UiErrorMessage } from 'booking.component.ui-error-message';

import { TypeItemActions } from './type-item-actions';
import { TypeNameEditor } from './type-name-editor';

import '../css/type-selector.css';

const EDITING_TITLES_CLASS = 'booking--rcw--type-titles--editing';
const HIDDEN_INDICATOR_CLASS = 'ui-selector-item-indicator-hidden';
// `ui.entity-selector` draws its items for everyone, so the layout rules of the field are held by
// a mark of its own on the item container instead of the classes of the selector.
const ITEM_CLASS = 'booking--rcw--type-item';
const EDITING_ITEM_CLASS = 'booking--rcw--type-item--editing';
const DIALOG_CLASS = 'booking--rcw--type-selector';

const RECENT_TAB_ID = 'recents';
// The first page comes from the provider of the selector, which holds the same number: the pages
// asked for after it follow the first one instead of jumping over a part of the list.
const TYPES_PAGE_SIZE = 20;
const PAGE_LOAD_DISTANCE = 100;

// @vue/component
export const TypeField = {
	name: 'ResourceTypeField',
	components: {
		UiErrorMessage,
		TypeItemActions,
		TypeNameEditor,
	},
	props: {
		initialTypeId: {
			type: [Number, String],
			default: null,
		},
		initialTypeName: {
			type: String,
			default: '',
		},
		invalid: {
			type: Boolean,
			default: false,
		},
		deleted: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['typeUpdate'],
	data(): Object
	{
		return {
			entityId: EntitySelectorEntity.ResourceType,
			typeSelectorId: `booking-resource-creation-types${Text.getRandom()}`,
			typeName: this.initialTypeName,
			selectedTypeId: this.initialTypeId === null ? null : Number(this.initialTypeId),
			itemNodes: [],
			editingTypeId: null,
			editingTypeName: '',
		};
	},
	computed: {
		editingType(): Object | null
		{
			if (this.editingTypeId === null)
			{
				return null;
			}

			return { id: this.editingTypeId, name: this.editingTypeName };
		},
		errorPhrase(): string
		{
			if (this.deleted)
			{
				return 'BRCW_SETTINGS_CARD_TYPE_DELETED';
			}

			return this.invalid ? 'BRCW_SETTINGS_CARD_REQUIRED_FIELD' : '';
		},
		// The store of the types is the only truth about them; `null` means this host keeps no
		// such store at all, and then the list is left as the server drew it.
		storedTypes(): ResourceTypeModel[] | null
		{
			return this.$store?.getters?.[`${Model.ResourceTypes}/get`] ?? null;
		},
	},
	watch: {
		// The chosen type is changed from the outside when it is removed: here or by another user.
		// Without a transfer it is dropped, and with one the card hands the field the type the
		// resources were moved into — the field then wears that type instead (AC-082).
		initialTypeId(typeId: number | string | null): void
		{
			if (typeId === null || typeId === undefined)
			{
				this.selectedTypeId = null;
				this.typeName = '';

				return;
			}

			const selectedTypeId = Number(typeId);
			if (selectedTypeId === this.selectedTypeId)
			{
				return;
			}

			this.selectedTypeId = selectedTypeId;
			this.typeName = this.getStoredTypeName(selectedTypeId) ?? this.initialTypeName;
		},
		// Every change of the store reaches the list through one door: an own removal, a push of
		// another user and the answer of the server to the saving of a resource all end with the
		// same write, and the names live inside the types, so the watch is a deep one.
		storedTypes: {
			handler: 'syncItemsWithStore',
			deep: true,
		},
	},
	created(): void
	{
		this.dialog = null;
		this.itemActionsElements = {};
		this.escapeEndedEditing = false;
		this.scrollContainers = new Set();
		this.isCreateItemAllowed = true;
		this.unmarkedItem = null;
		this.page = { key: null, loadedPages: 1, isLoading: false, isFinished: false };
		// The identifiers the store held last time the list was brought in line with it: a type
		// that was there and is gone now has been removed, while one the store has never had is
		// none of its business - the list is paged and can run ahead of it.
		this.knownTypeIds = this.collectStoredTypeIds();
	},
	mounted(): void
	{
		Event.bind(window, 'keyup', this.stopEscapeWhileEditing, true);
	},
	beforeUnmount(): void
	{
		Event.unbind(window, 'keyup', this.stopEscapeWhileEditing, true);
		this.unwatchListScroll();
	},
	methods: {
		showTypeSelector(): void
		{
			const dialog = this.getTypeSelectorDialog(this.$refs.typeSelectorAngle);
			dialog.show();
		},
		getTypeSelectorDialog(bindElement: HTMLElement): Dialog
		{
			const existing = Dialog.getById(this.typeSelectorId);
			if (existing)
			{
				existing.setTargetNode(bindElement);
				this.dialog = existing;

				return existing;
			}

			this.dialog = new Dialog({
				id: this.typeSelectorId,
				targetNode: bindElement,
				width: 300,
				height: 400,
				enableSearch: true,
				dropdownMode: true,
				context: 'bookingResourceCreationType',
				multiple: false,
				cacheable: true,
				preselectedItems: [[this.entityId, this.initialTypeId]],
				entities: [{ id: this.entityId, dynamicLoad: true, dynamicSearch: true }],
				popupOptions: {
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper'),
				},
				searchOptions: {
					allowCreateItem: true,
					footerOptions: { label: this.loc('BRCW_SETTINGS_CARD_TYPE_SELECTOR_CREATE_BTN') },
				},
				events: {
					onShow: this.updateItems,
					onLoad: this.updateItems,
					onBeforeSearch: this.unmarkChosenType,
					onSearch: this.onDialogSearch,
					'SearchTab:onLoad': this.onSearchTabLoad,
					'Search:onItemCreateAsync': this.onItemCreateAsync,
					'Item:onSelect': this.onItemSelect,
				},
			});

			return this.dialog;
		},
		async createType(name: string): Promise<ResourceTypeModel | null>
		{
			return resourceTypeFeature.add({ moduleId: 'booking', name });
		},
		onItemSelect(event: BaseEvent): void
		{
			const item = event.getData().item;

			this.updateResourceType(item.getId(), item.getTitle());
		},
		// The server owns the check of the name, so its refusal is answered with a rejection: the
		// footer of the search then leaves the typed query where it is instead of clearing it.
		onItemCreateAsync(event: BaseEvent): Promise<void>
		{
			const query = event.getData().searchQuery.getQuery();

			return this.createType(query).then((type: ResourceTypeModel | null) => {
				if (type === null)
				{
					throw new Error('ResourceTypeField: the type has not been created');
				}

				this.updateResourceType(type.id, type.name);
				event.getTarget().addItem(this.prepareTypeToDialog(type, { selected: true, sort: 1 }));
				event.getTarget().hide();
			});
		},
		prepareTypeToDialog(type: ResourceTypeModel, options: Object = {}): ItemOptions
		{
			const { selected = false, sort = null, tabs = RECENT_TAB_ID } = options;

			return {
				id: type.id,
				entityId: this.entityId,
				title: type.name,
				sort,
				selected,
				tabs,
				// The same slot the provider of the first page fills, so the items of both halves
				// of the list look alike: the number of resources reads as words under the name and
				// the whole width of the item is left to the name itself.
				subtitle: this.getResourcesPhrase(type.resourcesCnt),
				avatar: '/bitrix/js/booking/images/entity-selector/resource-type.svg',
			};
		},
		getResourcesPhrase(resourcesCnt: number | string | null): string
		{
			const count = Number(resourcesCnt ?? 0);

			return Loc.getMessagePlural('BRCW_TYPE_ITEM_RESOURCES', count, { '#COUNT#': String(count) });
		},
		updateResourceType(typeId: number, typeName: string): void
		{
			this.typeName = typeName;
			this.selectedTypeId = Number(typeId);
			this.$emit('typeUpdate', typeId);
		},
		// `ui.entity-selector` has no contract for actions inside an item, so the nodes of the
		// field are appended to the item containers and hung anew after every re-render of the
		// item and after every loaded page.
		updateItems(): void
		{
			if (this.dialog === null)
			{
				return;
			}

			Dom.addClass(this.dialog.getContainer(), DIALOG_CLASS);

			this.itemNodes = this.collectItemNodes();
			this.watchListScroll();

			void this.$nextTick(() => this.attachItemNodes());
		},
		// An item has a node of its own in every tab it is shown in — the recent one and the one
		// of the search — and each node gets its own actions: a single set of them would jump to
		// the node drawn last and leave the other one bare.
		collectItemNodes(): Object[]
		{
			const currentKeys = new Map();

			this.dialog.getItems().forEach((item: Item) => {
				const typeId = Number(item.getId());

				item.getNodes().forEach((node: ItemNode) => {
					currentKeys.set(this.getNodeKey(typeId, node), typeId);
				});
			});

			// The elements of the list live in the containers of the items, and a new key in the
			// middle would make Vue move the neighbours with `insertBefore` inside the host they
			// have left: the known keys keep their places and the new ones go to the end.
			const keptNodes = this.itemNodes.filter((itemNode: Object) => currentKeys.has(itemNode.key));
			keptNodes.forEach((itemNode: Object) => currentKeys.delete(itemNode.key));

			return [
				...keptNodes,
				...[...currentKeys].map(([key, typeId]: [string, number]) => ({ key, typeId })),
			];
		},
		getNodeKey(typeId: number, node: ItemNode): string
		{
			return `${typeId}@${node.getTab()?.getId() ?? ''}`;
		},
		attachItemNodes(): void
		{
			if (this.dialog === null)
			{
				return;
			}

			const editedNode = this.getEditedNode();

			this.dialog.getItems().forEach((item: Item) => {
				const typeId = Number(item.getId());
				const isEditing = typeId === this.editingTypeId;

				item.getNodes().forEach((node: ItemNode) => {
					this.moveInto(this.itemActionsElements[this.getNodeKey(typeId, node)], node.getContainer());
					Dom.addClass(node.getContainer(), ITEM_CLASS);
					Dom.attr(node.getContainer(), 'title', item.getTitle());
					this.toggleNodeEditing(node, isEditing, node === editedNode);
				});
			});
		},
		// There is one editor, so it goes to the node of the tab the user is looking at.
		getEditedNode(): ItemNode | null
		{
			const item = this.editingTypeId === null ? null : this.getItem(this.editingTypeId);
			if (item === null)
			{
				return null;
			}

			const nodes = [...item.getNodes()];
			const tabId = this.getListTabId();

			return nodes.find((node: ItemNode) => node.getTab()?.getId() === tabId) ?? nodes[0] ?? null;
		},
		// Re-appending an element takes it out of the document for a moment and drops the focus
		// from it, so an element that already hangs where it belongs is left alone.
		moveInto(element: HTMLElement | null | undefined, container: HTMLElement): void
		{
			if (element && element.parentElement !== container)
			{
				Dom.append(element, container);
			}
		},
		toggleNodeEditing(node: ItemNode, isEditing: boolean, holdsEditor: boolean = false): void
		{
			const titlesContainer = node.getTitlesContainer();
			const indicatorContainer = node.getIndicatorContainer();

			if (isEditing)
			{
				Dom.addClass(titlesContainer, EDITING_TITLES_CLASS);
				Dom.addClass(indicatorContainer, HIDDEN_INDICATOR_CLASS);
				Dom.addClass(node.getContainer(), EDITING_ITEM_CLASS);

				if (holdsEditor)
				{
					this.moveInto(this.$refs.typeNameEditor?.$el, titlesContainer);
				}

				return;
			}

			Dom.removeClass(titlesContainer, EDITING_TITLES_CLASS);
			Dom.removeClass(indicatorContainer, HIDDEN_INDICATOR_CLASS);
			Dom.removeClass(node.getContainer(), EDITING_ITEM_CLASS);
		},
		setItemActionsElement(component: Object | null, nodeKey: string): void
		{
			if (component)
			{
				this.itemActionsElements[nodeKey] = component.$el;

				return;
			}

			delete this.itemActionsElements[nodeKey];
		},
		getItem(typeId: number): Item | null
		{
			if (this.dialog === null)
			{
				return null;
			}

			return this.dialog.getItems().find((item: Item) => Number(item.getId()) === typeId) ?? null;
		},
		getListTabId(): string
		{
			return this.dialog?.getActiveTab()?.getId() ?? RECENT_TAB_ID;
		},
		// The query is taken from the tab itself: it is the one the items on the screen came from.
		getSearchQuery(): string
		{
			const searchTab = this.dialog?.getSearchTab() ?? null;
			if (searchTab === null || this.dialog.getActiveTab() !== searchTab)
			{
				return '';
			}

			return searchTab.getLastSearchQuery()?.getQuery() ?? '';
		},
		watchListScroll(): void
		{
			this.dialog?.getTabs().forEach((tab: Tab) => {
				const container = tab.getContainer();
				if (this.scrollContainers.has(container))
				{
					return;
				}

				this.scrollContainers.add(container);
				Event.bind(container, 'scroll', this.onListScroll);
			});
		},
		unwatchListScroll(): void
		{
			this.scrollContainers.forEach((container: HTMLElement) => {
				Event.unbind(container, 'scroll', this.onListScroll);
			});

			this.scrollContainers.clear();
		},
		onListScroll(event: UIEvent): void
		{
			const container: HTMLElement = event.currentTarget;
			const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;

			if (distanceToBottom > PAGE_LOAD_DISTANCE)
			{
				return;
			}

			void this.loadNextPage();
		},
		// The first page of every list — the recent one and the one of each search query — is
		// already answered by the server, so the paging goes on from the second one.
		async loadNextPage(): Promise<void>
		{
			if (this.dialog === null)
			{
				return;
			}

			const tabId = this.getListTabId();
			const searchQuery = this.getSearchQuery();
			const key = `${tabId}:${searchQuery}`;

			if (this.page.key !== key)
			{
				this.page = { key, loadedPages: 1, isLoading: false, isFinished: false };
			}

			if (this.page.isLoading || this.page.isFinished)
			{
				return;
			}

			this.page.isLoading = true;

			const types = await resourceTypeFeature.loadPage({
				offset: this.page.loadedPages * TYPES_PAGE_SIZE,
				limit: TYPES_PAGE_SIZE,
				searchQuery,
			});

			// The list has been searched anew or closed while the page was on its way.
			if (this.dialog === null || this.page.key !== key)
			{
				return;
			}

			this.page.isLoading = false;
			this.page.loadedPages += 1;
			// An empty page is the end of the list: the feature answers so both at the end of the
			// types and on a failed request.
			this.page.isFinished = types.length === 0;

			types.forEach((type: ResourceTypeModel) => {
				this.dialog.addItem(this.prepareTypeToDialog(type, { tabs: tabId }));
			});

			this.updateItems();
		},
		/**
		 * `ui.entity-selector` keeps the chosen item out of the results of a search: its
		 * `SearchEngine.matchItems()` skips everything that `isSelected()`. That is the rule of a
		 * tag selector, where the chosen item is already shown as a tag and has no business being
		 * offered a second time — and this list inherits it although it is a single-choice
		 * dropdown, where the mark means «this is the one chosen now» and nothing more. Searching
		 * for the name of the chosen type found nothing at all because of it (ERR-008).
		 *
		 * The mark is taken off for the length of the match and put back the moment the results
		 * are ready, so the library sorts and highlights the chosen type together with the rest of
		 * them instead of the field hanging it onto the list afterwards. Neither step is an event
		 * for anyone: the type of the wizard is not being changed here.
		 */
		unmarkChosenType(): void
		{
			this.unmarkedItem = this.selectedTypeId === null ? null : this.getItem(this.selectedTypeId);
			this.unmarkedItem?.deselect({ emitEvents: false, animate: false });
		},
		markChosenTypeBack(): void
		{
			this.unmarkedItem?.select({ emitEvents: false, animate: false });
			this.unmarkedItem = null;
		},
		onDialogSearch(event: BaseEvent): void
		{
			this.markChosenTypeBack();
			this.toggleCreateItem(event.getData().query);
			this.updateItems();
		},
		onSearchTabLoad(): void
		{
			this.toggleCreateItem(this.getSearchQuery());
			this.updateItems();
		},
		// The uniqueness of a name belongs to the server; the check here only takes the button of
		// the creation away, so that a name already taken is not offered as a new type.
		normalizeTypeName(name: string): string
		{
			return name.trim().toLowerCase().replaceAll('ё', 'е');
		},
		isTypeNameTaken(name: string): boolean
		{
			const normalized = this.normalizeTypeName(name ?? '');
			if (normalized === '' || this.dialog === null)
			{
				return false;
			}

			return this.dialog.getItems().some((item: Item) => {
				return this.normalizeTypeName(item.getTitle()) === normalized;
			});
		},
		toggleCreateItem(query: string): void
		{
			const searchTab = this.dialog?.getSearchTab() ?? null;
			if (searchTab === null)
			{
				return;
			}

			const isAllowed = !this.isTypeNameTaken(query);
			if (isAllowed === this.isCreateItemAllowed)
			{
				return;
			}

			this.isCreateItemAllowed = isAllowed;

			if (isAllowed)
			{
				searchTab.setAllowCreateItem(true, {
					label: this.loc('BRCW_SETTINGS_CARD_TYPE_SELECTOR_CREATE_BTN'),
				});

				// `setAllowCreateItem()` builds a footer anew, and a footer learns the typed name
				// from the `onSearch` event of the dialog — the very event being handled here,
				// which the newborn has missed. Without this the button of the creation comes back
				// nameless and stays so until the next keystroke. The name is written the way the
				// footer writes it itself when the event does reach it.
				const queryContainer = searchTab.getFooter()?.getQueryContainer() ?? null;
				if (queryContainer !== null)
				{
					queryContainer.textContent = query;
				}

				return;
			}

			// A name that is taken leaves the footer of the list empty: the type with that name is
			// in the results above it, so the user has it in front of them and picks it. A plaque
			// saying the same in words would only stand between them and it.
			searchTab.setAllowCreateItem(false);
		},
		startEdit(typeId: number): void
		{
			if (this.editingTypeId === typeId)
			{
				return;
			}

			const item = this.getItem(typeId);
			if (item === null)
			{
				return;
			}

			this.stopEdit();

			this.editingTypeId = typeId;
			this.editingTypeName = item.getTitle();
			this.holdForEdit();

			void this.$nextTick(() => {
				this.attachItemNodes();
				this.$refs.typeNameEditor?.focusInput();
			});
		},
		stopEdit(): void
		{
			const typeId = this.editingTypeId;
			if (typeId === null)
			{
				return;
			}

			// The identifier is dropped first: the blur of the input below saves the name and can
			// come back here through the `save` and `cancel` events of the editor.
			this.editingTypeId = null;
			this.editingTypeName = '';

			const editorElement = this.$refs.typeNameEditor?.$el;
			if (editorElement)
			{
				if (editorElement.contains(document.activeElement))
				{
					document.activeElement.blur();
				}

				this.moveInto(editorElement, this.$refs.itemHosts);
			}

			this.getItem(typeId)?.getNodes().forEach((node: ItemNode) => {
				this.toggleNodeEditing(node, false);
			});

			this.release();
		},
		// Both answers of the editor can come from the one left behind by a switch to another item:
		// its blur saves the name after the new editing has already started.
		onEditorSave({ id, name }: { id: number, name: string }): void
		{
			this.getItem(id)?.setTitle(name);

			if (this.selectedTypeId === id)
			{
				this.typeName = name;
			}

			this.stopEditOf(id);
			this.attachItemNodes();

			Notifier.notify({
				id: Text.getRandom(),
				text: this.loc('BRCW_TYPE_RENAMED_NOTIFY'),
			});
		},
		onEditorCancel({ id, byEscape }: { id: number, byEscape: boolean }): void
		{
			if (this.editingTypeId === id)
			{
				this.escapeEndedEditing = byEscape === true;
			}

			this.stopEditOf(id);
		},
		stopEditOf(typeId: number): void
		{
			if (this.editingTypeId === typeId)
			{
				this.stopEdit();
			}
		},
		confirmEdit(typeId: number): void
		{
			if (this.editingTypeId !== typeId)
			{
				return;
			}

			void this.$refs.typeNameEditor?.save();
		},
		cancelEdit(typeId: number): void
		{
			if (this.editingTypeId !== typeId)
			{
				return;
			}

			const editor = this.$refs.typeNameEditor ?? null;
			if (editor === null)
			{
				this.stopEdit();

				return;
			}

			editor.cancel();
			// The editing was ended by the mouse, so no Escape is on its way to be swallowed.
			this.escapeEndedEditing = false;
		},
		async removeType(typeId: number): Promise<void>
		{
			this.stopEdit();

			const resourceType = this.getResourceTypeOf(typeId);
			if (resourceType === null)
			{
				return;
			}

			await new RemoveResourceType(resourceType, {
				onHold: this.holdForDialog,
				onRelease: this.release,
			}).run();
		},
		collectStoredTypeIds(): Set<number>
		{
			return new Set((this.storedTypes ?? []).map((type: ResourceTypeModel) => Number(type.id)));
		},
		/**
		 * The items of `ui.entity-selector` are drawn once and know nothing of the store, so the
		 * list is brought in line with it here: a type that has left the store leaves the list, a
		 * renamed one gets its name, and the number of resources - which the transfer of a removal
		 * changes for the target type - is redrawn from the store as well (AC-079, ERR-004).
		 */
		syncItemsWithStore(): void
		{
			const storedTypes = this.storedTypes;
			if (storedTypes === null)
			{
				return;
			}

			const storedById = new Map(storedTypes.map((type: ResourceTypeModel) => [Number(type.id), type]));
			const goneTypeIds = new Set(
				[...this.knownTypeIds].filter((typeId: number) => !storedById.has(typeId)),
			);

			this.knownTypeIds = new Set(storedById.keys());
			this.syncSelectedTypeName(storedById);

			if (this.dialog === null)
			{
				return;
			}

			let isListChanged = false;

			// The items are taken as they are now: the removal below changes the list of the dialog.
			[...this.dialog.getItems()].forEach((item: Item) => {
				const typeId = Number(item.getId());
				const storedType = storedById.get(typeId) ?? null;

				if (storedType === null)
				{
					if (goneTypeIds.has(typeId))
					{
						this.stopEditOf(typeId);
						this.dialog.removeItem(item);
						isListChanged = true;
					}

					return;
				}

				this.syncItemWithType(item, storedType);
			});

			if (isListChanged)
			{
				this.updateItems();

				return;
			}

			this.attachItemNodes();
		},
		getStoredTypeName(typeId: number): string | null
		{
			const getById = this.$store?.getters?.[`${Model.ResourceTypes}/getById`] ?? null;
			if (getById === null)
			{
				return null;
			}

			return getById(typeId)?.name ?? null;
		},
		// The name of the chosen type is shown by the closed field too, so it follows the store
		// whether the list has ever been opened or not. A type the store does not hold is left
		// alone: it is not a removed one, and a removal clears the field by its own road.
		syncSelectedTypeName(storedById: Map<number, ResourceTypeModel>): void
		{
			const selectedType = this.selectedTypeId === null
				? null
				: storedById.get(this.selectedTypeId) ?? null
			;

			if (selectedType !== null && selectedType.name !== this.typeName)
			{
				this.typeName = selectedType.name;
			}
		},
		syncItemWithType(item: Item, storedType: ResourceTypeModel): void
		{
			if (item.getTitle() !== storedType.name)
			{
				item.setTitle(storedType.name);
			}

			const phrase = this.getResourcesPhrase(storedType.resourcesCnt);
			if (item.getSubtitle() !== phrase)
			{
				item.setSubtitle(phrase);
			}
		},
		getResourceTypeOf(typeId: number): ResourceTypeModel | null
		{
			const storedType = this.$store.getters[`${Model.ResourceTypes}/getById`](typeId);
			if (storedType)
			{
				return storedType;
			}

			// The list can hold a type the store has not loaded: the server then answers the
			// removal with the actual counter and the dialog redraws itself (ERR-005).
			const item = this.getItem(typeId);

			return item === null ? null : { id: typeId, name: item.getTitle(), resourcesCnt: 0 };
		},
		holdForEdit(): void
		{
			// `dialog.freeze()` is no good while the name is edited: its `ui-selector-dialog--freeze`
			// class is `pointer-events: none` and would kill the very interaction with the item the
			// list is held open for.
			this.dialog?.getPopup()?.setAutoHide(false);
		},
		holdForDialog(): void
		{
			// A modal dialog needs the opposite: `freeze()` drops `hideByEsc` too, without which Esc
			// would close the list together with the dialog.
			this.dialog?.freeze();
		},
		release(): void
		{
			if (this.dialog === null)
			{
				return;
			}

			if (this.dialog.isFrozen())
			{
				this.dialog.unfreeze();
			}

			this.dialog.getPopup()?.setAutoHide(true);
		},
		// The popup closes by Esc from a capture listener on the document, so the key is caught one
		// step earlier — on the window — while the list is held open for the editing.
		stopEscapeWhileEditing(event: KeyboardEvent): void
		{
			const holdsTheList = this.editingTypeId !== null || this.escapeEndedEditing;
			this.escapeEndedEditing = false;

			if (holdsTheList && event.key === 'Escape')
			{
				event.stopPropagation();
			}
		},
	},
	template: `
		<div class="ui-form-row booking--rcw--type-field">
			<div class="ui-form-label">
				<div class="ui-ctl-label-text">
					{{ loc('BRCW_SETTINGS_CARD_TYPE_LABEL') }}
				</div>
			</div>
			<div class="ui-form-content booking--rcw--field-with-validation">
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
					<div ref="typeSelectorAngle" class="ui-ctl-after ui-ctl-icon-angle"></div>
					<div
						data-id="brcw-settings-resource-type-selector"
						class="ui-ctl-element resource-creation-wizard__form-settings-element"
						:class="{'--placeholder': !typeName, '--error': errorPhrase !== ''}"
						@click="showTypeSelector"
					>
						{{ typeName || loc('BRCW_SETTINGS_CARD_TYPE_PLACEHOLDER') }}
					</div>
				</div>
				<UiErrorMessage
					v-if="errorPhrase !== ''"
					data-element="brcw-type-field-error"
					:message="loc(errorPhrase)"
				/>
				<div ref="itemHosts" class="booking--rcw--type-item-hosts">
					<TypeItemActions
						v-for="itemNode of itemNodes"
						:key="itemNode.key"
						:ref="(component) => setItemActionsElement(component, itemNode.key)"
						:typeId="itemNode.typeId"
						:editing="itemNode.typeId === editingTypeId"
						@startEdit="startEdit"
						@remove="removeType"
						@confirmEdit="confirmEdit"
						@cancelEdit="cancelEdit"
					/>
					<TypeNameEditor
						v-if="editingType"
						:key="editingTypeId"
						ref="typeNameEditor"
						:resourceType="editingType"
						@save="onEditorSave"
						@cancel="onEditorCancel"
					/>
				</div>
			</div>
		</div>
	`,
};
