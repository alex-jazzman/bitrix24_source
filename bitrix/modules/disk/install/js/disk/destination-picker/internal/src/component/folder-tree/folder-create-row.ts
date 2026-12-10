import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { DiskIconType } from 'ui.icon-set.api.disk';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { defineComponent } from 'ui.vue3';

import { DestinationErrorCode } from '../../const/destination';
import { cancelFolderCreation, createFolder } from '../../feature/create-folder/create-folder';
import { swallowNextEscapeKeyUp } from '../../lib/escape-guard/escape-guard';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';

import { FolderGlyph } from './folder-glyph';

import './folder-create-row.css';

// Wording of the refusal per code. The three name rules are told apart by the
// server, so the field names the rule that was broken (ERR-005, AC-023, AC-025);
// anything else - no rights, a folder gone, a transport failure - reads as the one
// thing the person can act on: the folder was not created.
const ERROR_MESSAGES: { [key: string]: string } = Object.freeze({
	[DestinationErrorCode.NameEmpty]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_EMPTY',
	[DestinationErrorCode.InvalidCharacters]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_INVALID',
	[DestinationErrorCode.NameTaken]: 'DISK_DESTINATION_PICKER_FOLDER_NAME_TAKEN',
});

const FALLBACK_ERROR_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATE_FAILED';

/**
 * The row a new folder is typed in, standing inside the level it will belong to.
 *
 * There is no control to confirm with: Enter creates the folder, Escape drops the
 * row and leaves the popup open (AC-022...AC-024). While a name is being typed the
 * key belongs to this row, not to the popup behind it, so both halves of the
 * keystroke are held: the `keydown` here and the `keyup` main.popup closes on.
 *
 * A refusal keeps the row: it is shown under the field, the typed name stays and
 * the next Enter tries again. The field draws it, but outside every live region of
 * the popup, so it is spoken through the announcer (WCAG 4.1.3).
 */
export const FolderCreateRow = defineComponent({
	name: 'DiskDestinationPickerFolderCreateRow',
	components: {
		BInput,
		FolderGlyph,
	},
	props: {
		depth: {
			type: Number,
			default: 0,
		},
	},
	setup(): Object
	{
		return { DiskIconType, InputDesign, InputSize };
	},
	computed: {
		name: {
			get(): string
			{
				return useFolderTreeStore().draft?.name ?? '';
			},
			set(value: string): void
			{
				useFolderTreeStore().setDraftName(value);
			},
		},
		saving(): boolean
		{
			return useFolderTreeStore().draft?.saving === true;
		},
		errorText(): string
		{
			const code = useFolderTreeStore().draft?.error ?? null;
			if (code === null)
			{
				return '';
			}

			// `loc()` of the mixin is a template helper only; a method reads the phrase
			// through the core (the build is what catches the difference).
			return Loc.getMessage(ERROR_MESSAGES[code] ?? FALLBACK_ERROR_MESSAGE) ?? '';
		},
		// The level inset of the mockup, counted the way the folder rows count it.
		rowStyle(): { [key: string]: string }
		{
			return { '--disk-destination-picker-folder-depth': String(this.depth) };
		},
	},
	watch: {
		errorText(value: string): void
		{
			if (value !== '')
			{
				LiveAnnouncer.announce(value);
			}
		},
	},
	async mounted(): Promise<void>
	{
		// The row is appended at the end of a level, which may be below the fold of the
		// list: without this it opened half-cut against the footer.
		this.$el.scrollIntoView({ block: 'nearest' });

		// The create control turns disabled in the same render and may still hold the
		// focus until it is done; the field takes it once that render is over.
		await this.$nextTick();

		const field = this.$refs.field as { $el?: HTMLElement, focus?: () => void } | undefined;
		if (!field)
		{
			return;
		}

		// The offered name comes in selected, so typing replaces it outright (AC-022).
		field.focus?.();
		field.$el?.querySelector('input')?.select();
	},
	methods: {
		handleSubmit(): void
		{
			void createFolder();
		},
		handleCancel(): void
		{
			swallowNextEscapeKeyUp();
			cancelFolderCreation();
		},
	},
	template: `
		<div
			class="disk-destination-picker-folder-create-row"
			:class="{ '--errored': errorText !== '' }"
			:style="rowStyle"
			data-testid="disk-move-copy-folder-name-form"
		>
			<div class="disk-destination-picker-folder-create-row__line" data-testid="disk-move-copy-folder-name-row">
				<span
					class="disk-destination-picker-folder-create-row__icon"
					data-testid="disk-move-copy-folder-name-icon"
					aria-hidden="true"
				><FolderGlyph :type="DiskIconType.folder"/></span>
				<BInput
					ref="field"
					v-model="name"
					class="disk-destination-picker-folder-create-row__field"
					data-testid="disk-move-copy-folder-name-field"
					:size="InputSize.Md"
					:design="InputDesign.Primary"
					:error="errorText"
					:readonly="saving"
					:aria-label="loc('DISK_DESTINATION_PICKER_FOLDER_NAME')"
					stretched
					@keydown.enter.prevent="handleSubmit"
					@keydown.esc.stop.prevent="handleCancel"
				/>
			</div>
		</div>
	`,
});
