import { Runtime } from 'main.core';
import { TextSm } from 'ui.system.typography.vue';

import { type ImModelFolder } from 'im.v2.model';

import { FolderListItemMenu } from '../../../classes/list-item-menu';
import { FolderListSettingsItem } from './folder-list-settings-item';
import { FolderListSettingsSection } from './folder-list-settings-section';

// Where the keyboard is put back after the row has moved: the decision is taken in the menu of the row
// and the row is drawn anew in the other section, so the focus goes to the button that opens that menu
// again - never to the document.
const FOCUS_SELECTOR = '.bx-im-folder-list-item__menu-button';

const readFolderIds = (container: HTMLElement): number[] => {
	return [...container.querySelectorAll('[data-folder-id]')].map((node) => Number(node.dataset.folderId));
};

// @vue/component
export const FolderListSettingsContent = {
	name: 'FolderListSettingsContent',
	components: { TextSm, FolderListSettingsItem, FolderListSettingsSection },
	props: {
		draft: {
			type: Object,
			required: true,
		},
	},
	emits: ['update:draftState', 'close'],
	data()
	{
		return {
			sourceFolderId: null,
			dragRevision: 0,
		};
	},
	computed: {
		visibleRows(): ImModelFolder[]
		{
			return this.draft.getVisibleRows();
		},
		hiddenRows(): ImModelFolder[]
		{
			return this.draft.getHiddenRows();
		},
		hiddenSectionTitle(): string
		{
			return this.hiddenRows.length > 0 ? this.loc('IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_TITLE') : '';
		},
		isDragging(): boolean
		{
			return this.sourceFolderId !== null;
		},
		isSourceHidden(): boolean
		{
			return this.hiddenRows.some((folder) => folder.id === this.sourceFolderId);
		},
		canDropIntoHidden(): boolean
		{
			return this.isDragging && this.draft.canDropIntoHidden(this.sourceFolderId);
		},
		hasHiddenDropStrip(): boolean
		{
			return this.canDropIntoHidden && this.hiddenRows.every((folder) => folder.id === this.sourceFolderId);
		},
		hasHiddenDropZone(): boolean
		{
			return this.canDropIntoHidden && !this.isSourceHidden && !this.hasHiddenDropStrip;
		},
		hasVisibleDropZone(): boolean
		{
			return this.isDragging && this.isSourceHidden;
		},
		hiddenDropHint(): string
		{
			const phraseCode = this.isSourceHidden
				? 'IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_TITLE'
				: 'IM_MESSENGER_FOLDER_LIST_HIDDEN_DROP_HINT';

			return this.loc(phraseCode);
		},
	},
	created()
	{
		this.itemMenu = new FolderListItemMenu();
		this.itemMenu.subscribe(FolderListItemMenu.events.closeList, () => this.$emit('close'));
		this.itemMenu.subscribe(FolderListItemMenu.events.setVisibility, (event) => {
			const { folderId, shown } = event.getData();

			this.setVisibility(folderId, shown);
		});
	},
	mounted()
	{
		void this.$nextTick(() => this.initDraggable());
	},
	beforeUnmount()
	{
		this.draggable?.destroy();
		this.itemMenu?.destroy();
	},
	methods: {
		onItemMenuClick(folder: ImModelFolder, trigger: HTMLElement)
		{
			this.itemMenu.openMenu(
				{
					folderId: folder.id,
					folderType: folder.type,
					canHide: folder.canHide === true,
					shown: this.draft.isShown(folder.id),
				},
				trigger,
			);
		},
		async initDraggable()
		{
			const { Draggable } = await Runtime.loadExtension('ui.draganddrop.draggable');

			// The screen may be closed while the extension is loading: beforeUnmount finds nothing to
			// destroy, and a draggable built on the detached rows keeps its document sensors for good.
			const { visibleContainer, hiddenContainer } = this.$refs;
			if (!visibleContainer || !hiddenContainer)
			{
				return;
			}

			this.draggable = new Draggable({
				container: [visibleContainer, hiddenContainer],
				draggable: '.bx-im-folder-list-item__container',
				dragElement: '.bx-im-folder-list-item__handle-icon',
				type: Draggable.CLONE,
				transitionDuration: 0,
			});
			this.draggable.subscribe('beforeStart', this.onBeforeDragStart);
			this.draggable.subscribe('start', this.onDragStart);
			this.draggable.subscribe('end', this.onDragEnd);
		},
		onBeforeDragStart(event: { data: { source: HTMLElement } })
		{
			this.attachHiddenContainer();

			const folderId = Number(event.data.source.dataset.folderId);
			if (!this.draft.canDropIntoHidden(folderId))
			{
				this.draggable.removeContainer(this.$refs.hiddenContainer);
			}
		},
		attachHiddenContainer()
		{
			const { hiddenContainer } = this.$refs;
			if (!this.draggable || !hiddenContainer || this.draggable.getContainers().includes(hiddenContainer))
			{
				return;
			}

			this.draggable.addContainer(hiddenContainer);
		},
		onDragStart(event: { data: { source: HTMLElement } })
		{
			this.sourceFolderId = Number(event.data.source.dataset.folderId);
		},
		onDragEnd()
		{
			const droppedId = this.sourceFolderId;
			this.sourceFolderId = null;
			this.attachHiddenContainer();

			const { visibleContainer, hiddenContainer } = this.$refs;
			if (!visibleContainer || !hiddenContainer)
			{
				return;
			}

			this.$emit('update:draftState', this.draft.withDrop({
				visibleIds: readFolderIds(visibleContainer),
				hiddenIds: readFolderIds(hiddenContainer),
				droppedId,
			}));
			this.dragRevision += 1;
		},
		// Either way the decision is made, the row leaves its section for the other one and is drawn
		// there anew, so the keyboard is put back on the control the row has in the section it reached.
		setVisibility(folderId: number, shown: boolean)
		{
			this.$emit('update:draftState', this.draft.withVisibility(folderId, shown));
			this.keepFocusOnRow(folderId);
		},
		keepFocusOnRow(folderId: number)
		{
			void this.$nextTick(() => {
				const row = this.$el?.querySelector(`[data-folder-id="${folderId}"]`);

				row?.querySelector(FOCUS_SELECTOR)?.focus();
			});
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The area scrolls, so it is a tab stop of its own: without the stop the tail of a list too long for
	// the panel stays out of reach of the keyboard. A stop has to show and to say what it is, so the area
	// carries the ring of the shared utility and is grouped under a name of its own.
	template: `
		<div
			class="bx-im-folder-list__container --focus-visible"
			tabindex="0"
			role="group"
			:aria-label="loc('IM_MESSENGER_FOLDER_LIST_CONTENT_ARIA_LABEL')"
			data-testid="folder-list-settings-content"
		>
			<div class="bx-im-folder-list__image" data-testid="folder-list-settings-image"></div>
			<FolderListSettingsSection testId="folder-list-settings-section-visible">
				<div
					class="bx-im-folder-list__items"
					:class="{ '--drop-zone': hasVisibleDropZone }"
					role="list"
					ref="visibleContainer"
					data-testid="folder-list-settings-items"
				>
					<FolderListSettingsItem
						v-for="folder in visibleRows"
						:key="folder.id + '-' + dragRevision"
						:item="folder"
						:shown="draft.isShown(folder.id)"
						@menuClick="onItemMenuClick(folder, $event)"
					/>
				</div>
			</FolderListSettingsSection>
			<FolderListSettingsSection
				:title="hiddenSectionTitle"
				:note="loc('IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_NOTE')"
				testId="folder-list-settings-section-hidden"
			>
				<div class="bx-im-folder-list__drop-area">
					<div
						class="bx-im-folder-list__items"
						:class="{ '--drop-target': hasHiddenDropStrip, '--drop-zone': hasHiddenDropZone }"
						role="list"
						ref="hiddenContainer"
						data-testid="folder-list-settings-hidden-items"
					>
						<FolderListSettingsItem
							v-for="folder in hiddenRows"
							:key="folder.id + '-' + dragRevision"
							:item="folder"
							:shown="draft.isShown(folder.id)"
							@menuClick="onItemMenuClick(folder, $event)"
						/>
					</div>
					<TextSm
						v-if="hasHiddenDropStrip"
						tag="div"
						align="center"
						className="bx-im-folder-list__drop-hint"
						data-testid="folder-list-settings-hidden-drop-hint"
					>
						{{ hiddenDropHint }}
					</TextSm>
				</div>
			</FolderListSettingsSection>
		</div>
	`,
};
