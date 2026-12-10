import { Loc, Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

const LINK_PATTERN = /\[(computer|disk)\]([\s\S]*?)\[\/\1\]/g;

type Part = { kind: 'text' | 'computer' | 'disk', text: string };

// The parts of the phrase: plain text and the links marked in it, in the order of the phrase.
export function splitDropLinks(phrase: string): Array<Part>
{
	const parts = [];
	let last = 0;
	for (const match of phrase.matchAll(LINK_PATTERN))
	{
		if (match.index > last)
		{
			parts.push({ kind: 'text', text: phrase.slice(last, match.index) });
		}

		parts.push({ kind: match[1], text: match[2] });
		last = match.index + match[0].length;
	}

	if (last < phrase.length)
	{
		parts.push({ kind: 'text', text: phrase.slice(last) });
	}

	return parts;
}

const KIND_SUFFIX = Object.freeze({ file: 'FILE', image: 'IMAGE', video: 'VIDEO', html: 'HTML' });

/**
 * The drop area of the upload field, in the slot of the uploader widget in place of its own: the same uploader is
 * given a real file input, the drop stays on the root of the widget. The field says what it takes and whether
 * Disk is offered. The field draws it before the widget has come as well, so the card does not change its look
 * when the widget arrives. The whole area is the label of the input; Disk has its own button.
 */
export const UploadAssetDropArea = {
	name: 'NoteUploadAssetDropArea',
	components: { BIcon },
	inject: {
		widgetUploader: { from: 'uploader', default: null },
		noteUploadAsset: { from: 'noteUploadAsset' },
	},
	setup(): Object
	{
		const id = Text.getRandom().toLowerCase();

		return {
			Outline,
			inputId: `note-editor-upload-asset-drop-input-${id}`,
			hintId: `note-editor-upload-asset-drop-hint-${id}`,
		};
	},
	computed: {
		suffix(): string
		{
			return KIND_SUFFIX[this.noteUploadAsset.assetKind] ?? KIND_SUFFIX.file;
		},
		title(): string
		{
			return Loc.getMessage(`NOTE_EDITOR_UPLOAD_DROP_TITLE_${this.suffix}`) ?? '';
		},
		inputLabel(): string
		{
			return Loc.getMessage(`NOTE_EDITOR_UPLOAD_DROP_INPUT_${this.suffix}`) ?? '';
		},
		diskLabel(): string
		{
			return Loc.getMessage(`NOTE_EDITOR_UPLOAD_DROP_DISK_${this.suffix}`) ?? '';
		},
		releaseText(): string
		{
			return Loc.getMessage(`NOTE_EDITOR_UPLOAD_DROP_RELEASE_${this.suffix}`) ?? '';
		},
		keyboardHint(): string
		{
			return Loc.getMessage('NOTE_EDITOR_UPLOAD_DROP_KEYBOARD_HINT') ?? '';
		},
		parts(): Array<Part>
		{
			const key = this.noteUploadAsset.canPickFromDisk
				? 'NOTE_EDITOR_UPLOAD_DROP_CHOOSE_WITH_DISK'
				: 'NOTE_EDITOR_UPLOAD_DROP_CHOOSE'
			;

			return splitDropLinks(Loc.getMessage(key) ?? '');
		},
	},
	mounted(): void
	{
		// The widget is given the uploader of the field: before it has come, the input works through the field.
		this.browseUploader = this.widgetUploader ?? this.noteUploadAsset.uploaderAdapter?.getUploader() ?? null;
		this.browseUploader?.assignBrowse(this.$refs.fileInput);
		// The widget takes a drop on its own root; until it comes, the area seen takes it.
		this.dropUploader = this.widgetUploader ? null : this.browseUploader;
		this.dropUploader?.assignDropzone?.(this.$el);
	},
	beforeUnmount(): void
	{
		this.browseUploader?.unassignBrowse?.(this.$refs.fileInput);
		this.dropUploader?.unassignDropzone?.(this.$el);
		this.browseUploader = null;
		this.dropUploader = null;
	},
	methods: {
		// The button is off while Disk is open: the focus a closed dialog gives back to it lands on the page, and
		// is brought back - to the button of the field as it is now, the area may have been drawn anew by the widget
		// that came meanwhile.
		async pickFromDisk(): Promise<void>
		{
			const field = this.noteUploadAsset;
			await field.pickFromDisk();
			await this.$nextTick();
			const active = document.activeElement;
			if (active && active !== document.body)
			{
				return;
			}

			const button = this.$el?.isConnected
				? this.$refs.diskButton?.[0]
				: field.$el?.querySelector?.('[data-testid="note-editor-upload-asset-drop-disk"]')
			;
			button?.focus?.();
		},
	},
	// language=Vue
	template: `
		<label class="note-editor-upload-asset-drop" data-testid="note-editor-upload-asset-drop" :for="inputId">
			<input
				ref="fileInput"
				type="file"
				class="note-editor-upload-asset-drop__input"
				data-testid="note-editor-upload-asset-drop-input"
				tabindex="0"
				:id="inputId"
				:aria-label="inputLabel"
				:aria-describedby="hintId"
			/>
			<span class="note-editor-upload-asset-drop__body">
				<div class="note-editor-upload-asset-drop__head">
					<BIcon class="note-editor-upload-asset-drop__icon" :name="Outline.UPLOAD_FILE" :size="20" aria-hidden="true"/>
					<div class="note-editor-upload-asset-drop__title">{{ title }}</div>
				</div>
				<div class="note-editor-upload-asset-drop__choose">
					<template v-for="(part, index) in parts" :key="index">
						<span
							v-if="part.kind === 'computer'"
							class="note-editor-upload-asset-drop__link --computer"
						>{{ part.text }}</span>
						<button
							v-else-if="part.kind === 'disk'"
							type="button"
							class="note-editor-upload-asset-drop__link"
							ref="diskButton"
							data-testid="note-editor-upload-asset-drop-disk"
							:aria-label="diskLabel"
							:disabled="noteUploadAsset.diskBusy"
							@click.prevent.stop="pickFromDisk"
						>{{ part.text }}</button>
						<span v-else>{{ part.text }}</span>
					</template>
				</div>
			</span>
			<span class="note-editor-upload-asset-drop__release" aria-hidden="true">{{ releaseText }}</span>
			<span class="note-editor-upload-asset-drop__hint" :id="hintId">{{ keyboardHint }}</span>
		</label>
	`,
};
