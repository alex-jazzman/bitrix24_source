import { HorizontalRuleIcon, ListIcon, ListBulletedIcon, ListOrderedIcon, ListTaskIcon } from '../ui/icons';
import { Type } from 'main.core';
import { PopoverMenuMixin } from './popover-menu';
import { TeleportTargetMixin } from '../../utils/teleport-target';

export const ToolbarInsertGroupComponent = {
	name: 'NoteToolbarInsertGroup',
	components: {
		HorizontalRuleIcon,
		ListIcon,
		ListBulletedIcon,
		ListOrderedIcon,
		ListTaskIcon,
	},
	mixins: [PopoverMenuMixin, TeleportTargetMixin],
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		listIsActive: {
			type: Boolean,
			default: false,
		},
		isListOpen: {
			type: Boolean,
			default: false,
		},
		popoverOwnerId: {
			type: String,
			default: '',
		},
		onToggleMenu: {
			type: Function,
			default: null,
		},
		onCloseMenu: {
			type: Function,
			default: null,
		},
	},
	computed: {
		menuIsOpen(): boolean
		{
			return this.isListOpen;
		},
	},
	methods: {
		isListType(name: string): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			return this.editor?.isActive(name) === true;
		},
		toggleAndClose(commandName: string): void
		{
			if (!this.editor)
			{
				return;
			}

			const command = this.editor.commands?.[commandName];
			if (Type.isFunction(command))
			{
				command();
			}
			this.onCloseMenu?.();
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-toolbar-group" :data-editor-tick="editorTick">
			<button type="button" class="note-editor-toolbar-button" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HORIZONTAL_RULE')" :disabled="!editor?.isEditable" @click="editor?.commands.setHorizontalRule()"><HorizontalRuleIcon /></button>
			<div class="note-editor-toolbar-item">
				<button
					ref="menuAnchor"
					type="button"
					class="note-editor-toolbar-button"
					:data-note-toolbar-owner="popoverOwnerId"
					data-note-menu-anchor="list"
					:title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LISTS')"
					:data-note-editor-active="listIsActive"
					aria-haspopup="menu"
					:aria-expanded="isListOpen"
					:aria-controls="isListOpen ? menuId : null"
					:disabled="!editor?.isEditable"
					@click="onToggleMenu?.('list')"
				><ListIcon /></button>
				<teleport v-if="hasTeleportTarget('#note-editor-app')" to="#note-editor-app">
					<div
						v-if="isListOpen"
						ref="menuPopover"
						class="note-editor-popover"
						:data-note-toolbar-owner="popoverOwnerId"
						data-note-menu="list"
					>
						<div class="note-editor-popover-card">
							<div
								:id="menuId"
								ref="menuItems"
								class="note-editor-popover-row"
								role="menu"
								aria-orientation="horizontal"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LISTS')"
							>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" data-testid="note-editor-list-bulleted" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LIST_BULLETED')" :aria-checked="isListType('bulletList')" :data-note-editor-active="editor?.isActive('bulletList')" :disabled="!editor?.isEditable" @click="toggleAndClose('toggleBulletList')"><ListBulletedIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" data-testid="note-editor-list-ordered" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LIST_ORDERED')" :aria-checked="isListType('orderedList')" :data-note-editor-active="editor?.isActive('orderedList')" :disabled="!editor?.isEditable" @click="toggleAndClose('toggleOrderedList')"><ListOrderedIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" data-testid="note-editor-list-task" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LIST_TASK')" :aria-checked="isListType('taskList')" :data-note-editor-active="editor?.isActive('taskList')" :disabled="!editor?.isEditable" @click="toggleAndClose('toggleTaskList')"><ListTaskIcon /></button>
							</div>
						</div>
					</div>
				</teleport>
			</div>
		</div>
	`,
};
