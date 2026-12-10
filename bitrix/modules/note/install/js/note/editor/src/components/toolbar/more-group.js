import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextMd } from 'ui.system.typography.vue';
import {
	PlusIcon,
	LinkIcon,
	TableIcon,
	FilePlusIcon,
	ImagePlusIcon,
	VideoIcon,
} from '../ui/icons';
import { LinkEditFormComponent } from './link-edit-form';
import { PopoverMenuMixin } from './popover-menu';
import { TeleportTargetMixin } from '../../utils/teleport-target';

export const ToolbarMoreGroupComponent = {
	name: 'NoteToolbarMoreGroup',
	components: {
		BIcon,
		PlusIcon,
		LinkIcon,
		TableIcon,
		FilePlusIcon,
		ImagePlusIcon,
		VideoIcon,
		TextMd,
		LinkEditForm: LinkEditFormComponent,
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
		isOpen: {
			type: Boolean,
			default: false,
		},
		subMode: {
			type: String,
			default: 'menu',
		},
		insertTableDisabled: {
			type: Boolean,
			default: false,
		},
		linkValue: {
			type: String,
			default: '',
		},
		linkIsActive: {
			type: Boolean,
			default: false,
		},
		// Set when the link form was opened from the keyboard (Mod+K): the URL field takes focus so the
		// next keystroke goes into it instead of the document. Opening by click leaves focus alone.
		linkAutofocus: {
			type: Boolean,
			default: false,
		},
		// Same opt-in for the video sub-mode: entering it from the keyboard unmounts the row the
		// author was standing on, so the first item of the new list takes focus. Entering by click
		// leaves focus alone.
		videoAutofocus: {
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
		onSetSubMode: {
			type: Function,
			default: null,
		},
		onApplyLink: {
			type: Function,
			default: null,
		},
		onUnsetLink: {
			type: Function,
			default: null,
		},
		onLinkValueChange: {
			type: Function,
			default: null,
		},
		onInsertFile: {
			type: Function,
			default: null,
		},
		onInsertImage: {
			type: Function,
			default: null,
		},
		onInsertVideo: {
			type: Function,
			default: null,
		},
		onInsertVideoLink: {
			type: Function,
			default: null,
		},
		// Own entry point for a file that already lives on Disk. Hidden when the feature is off, so the
		// row stays exactly as it was.
		diskAttachmentsEnabled: {
			type: Boolean,
			default: false,
		},
		onPickDiskFile: {
			type: Function,
			default: null,
		},
		// Inside the native shell one entry point answers for every kind of file: the picker of the app
		// decides nothing by the button that was pressed, so the buttons of the picture and the video
		// have nothing left to say. The file button stays, and leads there. The video button outlives
		// them where a link may still become a player: that row is about a link, not about a file.
		nativeFileEntry: {
			type: Boolean,
			default: false,
		},
		// Own entry point for a video that lives on a video service. Hidden when the feature is off,
		// where the video button keeps the single behaviour it had before it: upload in one click.
		videoEmbedLinkEnabled: {
			type: Boolean,
			default: false,
		},
		onInsertDate: {
			type: Function,
			default: null,
		},
		// The HTML field of the interactive block: one item, no submenu. Off - the row stays as it was.
		interactiveBlockEnabled: {
			type: Boolean,
			default: false,
		},
		onInsertInteractiveBlock: {
			type: Function,
			default: null,
		},
	},
	data()
	{
		return {
			Outline,
		};
	},
	computed: {
		menuIsOpen(): boolean
		{
			return this.isOpen;
		},
		// Only the row of actions is a menu; the sub-modes with a field of their own are dialogs and
		// keep the plain Tab order of a form.
		menuHasItems(): boolean
		{
			return this.isOpen && this.showMainRow;
		},
		showLinkRow(): boolean
		{
			return this.subMode === 'link';
		},
		showVideoRow(): boolean
		{
			return this.videoEmbedLinkEnabled && this.subMode === 'video';
		},
		// Named modes only, so an unknown one still leaves the author with the row of buttons.
		showMainRow(): boolean
		{
			return !this.showLinkRow && !this.showVideoRow;
		},
	},
	watch: {
		videoAutofocus(value: boolean): void
		{
			if (value)
			{
				this.focusFirstVideoItem();
			}
		},
	},
	methods: {
		focusFirstVideoItem(): void
		{
			void this.$nextTick(() => {
				this.$refs.videoUploadItem?.focus?.();
			});
		},
		insertTable(): void
		{
			if (this.insertTableDisabled)
			{
				return;
			}

			this.editor?.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
			this.onCloseMenu?.();
		},
		insertFile(): void
		{
			this.onCloseMenu?.();
			this.onInsertFile?.();
		},
		pickDiskFile(): void
		{
			this.onCloseMenu?.();
			this.onPickDiskFile?.();
		},
		insertImage(): void
		{
			this.onInsertImage?.();
			this.onCloseMenu?.();
		},
		insertVideo(): void
		{
			this.onInsertVideo?.();
			this.onCloseMenu?.();
		},
		insertVideoLink(): void
		{
			this.onInsertVideoLink?.();
			this.onCloseMenu?.();
		},
		insertDate(): void
		{
			this.onCloseMenu?.();
			this.onInsertDate?.();
		},
		insertInteractiveBlock(): void
		{
			this.onInsertInteractiveBlock?.();
			this.onCloseMenu?.();
		},
		// The row the author was standing on is replaced by the form, so the field takes the focus:
		// otherwise the keystrokes after it keep editing the document.
		switchToLink(): void
		{
			this.onSetSubMode?.('link', true);
		},
		// With the feature off there is nothing to choose between, so the button stays what it was:
		// one click and the device file dialog, no list of a single item in between.
		handleVideoClick(event: MouseEvent): void
		{
			if (!this.videoEmbedLinkEnabled)
			{
				this.insertVideo();

				return;
			}

			this.switchToVideo(event);
		},
		// A click with no pointer behind it is a key press on the button (see note-editor.js), and
		// only then is the focus ours to move into the list the row is replaced with.
		switchToVideo(event: MouseEvent): void
		{
			this.onSetSubMode?.('video', event.detail === 0);
		},
		setLinkValue(value: string): void
		{
			this.onLinkValueChange?.(value);
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-toolbar-group" :data-editor-tick="editorTick">
			<div class="note-editor-toolbar-item">
				<button
					ref="menuAnchor"
					type="button"
					class="note-editor-toolbar-button"
					:data-note-toolbar-owner="popoverOwnerId"
					data-note-menu-anchor="more"
					:title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_INSERT')"
					aria-haspopup="menu"
					:aria-expanded="isOpen"
					:aria-controls="isOpen ? menuId : null"
					:disabled="!editor?.isEditable"
					@click="onToggleMenu?.('more')"
				><PlusIcon /></button>
				<teleport v-if="hasTeleportTarget('#note-editor-app')" to="#note-editor-app">
					<div
						v-if="isOpen"
						ref="menuPopover"
						class="note-editor-popover"
						:data-note-toolbar-owner="popoverOwnerId"
						data-note-menu="more"
					>
						<div class="note-editor-popover-card" :class="{ '--list': showVideoRow }">
							<div
								v-if="showMainRow"
								:id="menuId"
								ref="menuItems"
								class="note-editor-popover-row"
								role="menu"
								aria-orientation="horizontal"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_INSERT')"
							>
								<button type="button" class="note-editor-popover-button" role="menuitem" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LINK')" :data-note-editor-active="linkIsActive" :disabled="!editor?.isEditable" @click="switchToLink"><LinkIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitem" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_INSERT_TABLE')" :disabled="insertTableDisabled" @click="insertTable"><TableIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitem" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_FILE')" :disabled="!editor?.isEditable" @click="insertFile"><FilePlusIcon /></button>
								<button v-if="diskAttachmentsEnabled" type="button" class="note-editor-popover-button" role="menuitem" data-testid="note-editor-file-from-disk" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_FILE_FROM_DISK')" :disabled="!editor?.isEditable" @click="pickDiskFile"><BIcon :name="Outline.STORAGE" :size="24" /></button>
								<button v-if="!nativeFileEntry" type="button" class="note-editor-popover-button" role="menuitem" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_IMAGE')" :disabled="!editor?.isEditable" @click="insertImage"><ImagePlusIcon /></button>
								<button v-if="!nativeFileEntry || videoEmbedLinkEnabled" type="button" class="note-editor-popover-button" role="menuitem" data-testid="note-editor-video-menu-open" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_VIDEO')" :disabled="!editor?.isEditable" @click="handleVideoClick"><VideoIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitem" data-testid="note-editor-insert-date" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_DATE')" :disabled="!editor?.isEditable" @click="insertDate"><BIcon :name="Outline.CALENDAR" :size="24" /></button>
								<button v-if="interactiveBlockEnabled" type="button" class="note-editor-popover-button" role="menuitem" data-testid="note-editor-insert-interactive-block" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK')" :disabled="!editor?.isEditable" @click="insertInteractiveBlock"><BIcon :name="Outline.APPS" :size="24" /></button>
							</div>
							<div
								v-else-if="showVideoRow"
								:id="menuId"
								class="note-editor-popover-list"
								role="dialog"
								aria-modal="false"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_VIDEO')"
							>
								<button ref="videoUploadItem" type="button" class="note-editor-popover-item" data-testid="note-editor-video-upload" :disabled="!editor?.isEditable" @click="insertVideo"><FilePlusIcon /><TextMd class-name="note-editor-popover-item-text">{{ $Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_VIDEO_UPLOAD') }}</TextMd></button>
								<button v-if="videoEmbedLinkEnabled" type="button" class="note-editor-popover-item" data-testid="note-editor-video-by-link" :disabled="!editor?.isEditable" @click="insertVideoLink"><LinkIcon /><TextMd class-name="note-editor-popover-item-text">{{ $Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_VIDEO_BY_LINK') }}</TextMd></button>
							</div>
							<LinkEditForm
								v-else
								:id="menuId"
								role="dialog"
								aria-modal="false"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_LINK')"
								:editor="editor"
								:editor-tick="editorTick"
								:link-value="linkValue"
								:link-is-active="linkIsActive"
								:autofocus="linkAutofocus"
								:show-apply="false"
								@update:link-value="setLinkValue"
								@apply="onApplyLink?.()"
								@unset="onUnsetLink?.()"
							/>
						</div>
					</div>
				</teleport>
			</div>
		</div>
	`,
};
