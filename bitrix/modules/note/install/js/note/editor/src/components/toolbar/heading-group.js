import {
	HeadingIcon,
	ParagraphIcon,
	HeadingOneIcon,
	HeadingTwoIcon,
	HeadingThreeIcon,
	HeadingFourIcon,
} from '../ui/icons';
import { PopoverMenuMixin } from './popover-menu';
import { TeleportTargetMixin } from '../../utils/teleport-target';

export const ToolbarHeadingGroupComponent = {
	name: 'NoteToolbarHeadingGroup',
	components: {
		HeadingIcon,
		ParagraphIcon,
		HeadingOneIcon,
		HeadingTwoIcon,
		HeadingThreeIcon,
		HeadingFourIcon,
	},
	mixins: [PopoverMenuMixin, TeleportTargetMixin],
	props: {
		editor: {
			type: Object,
			default: null,
		},
		headingLevel: {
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
		onToggleHeading: {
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
		toggle(level: number): void
		{
			this.onToggleHeading?.(level);
			this.onCloseMenu?.();
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-toolbar-group">
			<div class="note-editor-toolbar-item">
				<button
					ref="menuAnchor"
					type="button"
					class="note-editor-toolbar-button"
					:data-note-toolbar-owner="popoverOwnerId"
					data-note-menu-anchor="heading"
					:title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADINGS')"
					:data-note-editor-active="headingLevel > 0"
					aria-haspopup="menu"
					:aria-expanded="isOpen"
					:aria-controls="isOpen ? menuId : null"
					:disabled="!editor?.isEditable"
					@click="onToggleMenu?.('heading')"
				><HeadingIcon /></button>
				<teleport v-if="hasTeleportTarget('#note-editor-app')" to="#note-editor-app">
					<div
						v-if="isOpen"
						ref="menuPopover"
						class="note-editor-popover"
						:data-note-toolbar-owner="popoverOwnerId"
						data-note-menu="heading"
					>
						<div class="note-editor-popover-card">
							<div
								:id="menuId"
								ref="menuItems"
								class="note-editor-popover-row"
								role="menu"
								aria-orientation="horizontal"
								:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADINGS')"
							>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_PARAGRAPH')" :aria-checked="headingLevel === 0" :data-note-editor-active="headingLevel === 0" @click="toggle(0)"><ParagraphIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADING_1')" :aria-checked="headingLevel === 1" :data-note-editor-active="headingLevel === 1" :disabled="!editor?.isEditable" @click="toggle(1)"><HeadingOneIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADING_2')" :aria-checked="headingLevel === 2" :data-note-editor-active="headingLevel === 2" :disabled="!editor?.isEditable" @click="toggle(2)"><HeadingTwoIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADING_3')" :aria-checked="headingLevel === 3" :data-note-editor-active="headingLevel === 3" :disabled="!editor?.isEditable" @click="toggle(3)"><HeadingThreeIcon /></button>
								<button type="button" class="note-editor-popover-button" role="menuitemradio" :title="$Bitrix.Loc.getMessage('NOTE_EDITOR_TOOLBAR_HEADING_4')" :aria-checked="headingLevel === 4" :data-note-editor-active="headingLevel === 4" :disabled="!editor?.isEditable" @click="toggle(4)"><HeadingFourIcon /></button>
							</div>
						</div>
					</div>
				</teleport>
			</div>
		</div>
	`,
};
