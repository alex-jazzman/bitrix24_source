import {
	CalloutIcon,
	CalloutInfoIcon,
	CalloutSuccessIcon,
	CalloutWarningIcon,
	CalloutTipIcon,
} from '../ui/icons';
import { PopoverMenuMixin } from './popover-menu';
import { TeleportTargetMixin } from '../../utils/teleport-target';

export const ToolbarCalloutGroupComponent = {
	name: 'NoteToolbarCalloutGroup',
	components: {
		CalloutIcon,
		CalloutInfoIcon,
		CalloutSuccessIcon,
		CalloutWarningIcon,
		CalloutTipIcon,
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
			return this.isOpen;
		},
	},
	methods: {
		isCalloutType(type: string): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			return this.editor?.isActive('callout', { type }) === true;
		},
		toggle(type: string): void
		{
			this.editor?.commands.toggleCallout({ type });
			this.onCloseMenu?.();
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
					data-note-menu-anchor="callout"
					:title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT')"
					:data-note-editor-active="editor?.isActive('callout')"
					aria-haspopup="menu"
					:aria-expanded="isOpen"
					:aria-controls="isOpen ? menuId : null"
					:disabled="!editor?.isEditable"
					@click="onToggleMenu?.('callout')"
				><CalloutIcon /></button>
				<teleport v-if="hasTeleportTarget('#note-editor-app')" to="#note-editor-app">
					<div
						v-if="isOpen"
						ref="menuPopover"
						class="note-editor-popover"
						:data-note-toolbar-owner="popoverOwnerId"
						data-note-menu="callout"
					>
						<div class="note-editor-popover-card">
							<div
								:id="menuId"
								ref="menuItems"
								class="note-editor-popover-row"
								role="menu"
								aria-orientation="horizontal"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT')"
							>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT_INFO')" :aria-checked="isCalloutType('info')" :data-note-editor-active="editor?.isActive('callout', { type: 'info' })" :disabled="!editor?.isEditable" @click="toggle('info')"><CalloutInfoIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT_SUCCESS')" :aria-checked="isCalloutType('success')" :data-note-editor-active="editor?.isActive('callout', { type: 'success' })" :disabled="!editor?.isEditable" @click="toggle('success')"><CalloutSuccessIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT_WARNING')" :aria-checked="isCalloutType('warning')" :data-note-editor-active="editor?.isActive('callout', { type: 'warning' })" :disabled="!editor?.isEditable" @click="toggle('warning')"><CalloutWarningIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_CALLOUT_TIP')" :aria-checked="isCalloutType('tip')" :data-note-editor-active="editor?.isActive('callout', { type: 'tip' })" :disabled="!editor?.isEditable" @click="toggle('tip')"><CalloutTipIcon /></button>
							</div>
						</div>
					</div>
				</teleport>
			</div>
		</div>
	`,
};
