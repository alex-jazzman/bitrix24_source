import 'ui.buttons';
import 'ui.icon-set.outline';
import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Loader } from 'note.ui.loader';

const ARTICLE_NOTICE_KEYS = {
	dated: 'NOTE_EDITOR_INSIDE_TRASHED_NOTICE',
	expires: 'NOTE_EDITOR_INSIDE_TRASHED_NOTICE_EXPIRES',
	retention: 'NOTE_EDITOR_INSIDE_TRASHED_NOTICE_RETENTION',
	collection: 'NOTE_EDITOR_INSIDE_TRASHED_COLLECTION_NOTICE',
	collectionExpires: 'NOTE_EDITOR_INSIDE_TRASHED_COLLECTION_NOTICE_EXPIRES',
	collectionRetention: 'NOTE_EDITOR_INSIDE_TRASHED_COLLECTION_NOTICE_RETENTION',
};

const TEMPLATE_NOTICE_KEYS = {
	dated: 'NOTE_EDITOR_INSIDE_TRASHED_TEMPLATE_NOTICE',
	expires: 'NOTE_EDITOR_INSIDE_TRASHED_TEMPLATE_NOTICE_EXPIRES',
	retention: 'NOTE_EDITOR_INSIDE_TRASHED_TEMPLATE_NOTICE_RETENTION',
};

export const DocumentContentComponent = {
	name: 'NoteEditorDocumentContent',
	components: {
		BIcon,
		Loader,
	},
	props: {
		isLoading: {
			type: Boolean,
			required: true,
		},
		loadingLabel: {
			type: String,
			required: true,
		},
		editorMountId: {
			type: String,
			required: true,
		},
		hasChildrenBlock: {
			type: Boolean,
			default: false,
		},
		isEditMode: {
			type: Boolean,
			default: false,
		},
		canEdit: {
			type: Boolean,
			default: false,
		},
		isArchived: {
			type: Boolean,
			default: false,
		},
		isTrashed: {
			type: Boolean,
			default: false,
		},
		trashedAt: {
			type: [String, null],
			default: null,
		},
		// When the cleanup agent takes the document away. Absent - the warning names the retention
		// period instead of a date.
		trashExpiresAt: {
			type: [String, null],
			default: null,
		},
		// The document is in the bin because its base is, not on its own account.
		trashedWithCollection: {
			type: Boolean,
			default: false,
		},
		// A template in the bin is warned about as an article is, in words of its own.
		isTemplate: {
			type: Boolean,
			default: false,
		},
		isOrphan: {
			type: Boolean,
			default: false,
		},
		canRestore: {
			type: Boolean,
			default: false,
		},
		isSaving: {
			type: Boolean,
			default: false,
		},
		messages: {
			type: Object,
			default: () => ({}),
		},
		// The mark of a template above its text, empty for an article and for a template in the bin.
		templateNotice: {
			type: String,
			default: '',
		},
		templateNoticeLabel: {
			type: String,
			default: '',
		},
	},
	computed: {
		// A node opened out of the recycle bin or the archive: it is read the same way a live
		// document is, and what tells the two apart is the warning and the path above the title.
		isInsideNode(): boolean
		{
			return !this.isLoading && (this.isTrashed || this.isArchived);
		},
		// Only a deletion carries a warning: what it says is the deadline of the automatic cleanup,
		// and an archived document has none.
		showNotice(): boolean
		{
			return this.isInsideNode && this.isTrashed;
		},
		showTemplateNotice(): boolean
		{
			return !this.isLoading && this.templateNotice !== '';
		},
		templateNoticeIcon(): string
		{
			return Outline.SAVE_TEMPLATE;
		},
		noticeText(): string
		{
			return this.trashedWithCollection ? this.collectionNoticeText : this.documentNoticeText;
		},
		// The document went with its base, so the warning says so: restoring the document alone is
		// not on offer, and what the reader has to bring back is the base.
		collectionNoticeText(): string
		{
			const trashedAt = this.formatDate(this.trashedAt);
			if (trashedAt === '')
			{
				return Loc.getMessage(this.noticeKey('collectionRetention')) || '';
			}

			const expiresAt = this.formatDate(this.trashExpiresAt);

			return expiresAt === ''
				? (Loc.getMessage(this.noticeKey('collection'), { '#DATE#': trashedAt }) || '')
				: (Loc.getMessage(this.noticeKey('collectionExpires'), {
					'#DATE#': trashedAt,
					'#EXPIRES_DATE#': expiresAt,
				}) || '');
		},
		documentNoticeText(): string
		{
			const trashedAt = this.formatDate(this.trashedAt);
			if (trashedAt === '')
			{
				return Loc.getMessage(this.noticeKey('retention')) || '';
			}

			const expiresAt = this.formatDate(this.trashExpiresAt);

			return expiresAt === ''
				? (Loc.getMessage(this.noticeKey('dated'), { '#DATE#': trashedAt }) || '')
				: (Loc.getMessage(this.noticeKey('expires'), {
					'#DATE#': trashedAt,
					'#EXPIRES_DATE#': expiresAt,
				}) || '');
		},
		noticeIcon(): string
		{
			return Outline.EXCLAMATION_CIRCLE;
		},
	},
	methods: {
		noticeKey(suffix: string): string
		{
			// The base of the templates never goes to the bin: its notices are those of an article.
			return (this.isTemplate ? TEMPLATE_NOTICE_KEYS[suffix] : null) ?? ARTICLE_NOTICE_KEYS[suffix];
		},
		formatDate(value: ?string): string
		{
			if (typeof value !== 'string' || value === '')
			{
				return '';
			}

			const ms = Date.parse(value);
			if (Number.isNaN(ms))
			{
				return '';
			}

			return DateTimeFormat.format('j F', Math.floor(ms / 1000));
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-document-page">
			<div
				class="note-editor-document-content"
				:class="{
					'note-editor-document-content--with-children': hasChildrenBlock,
					'note-editor-document-content--edit-mode': isEditMode,
				}"
			>
				<div v-if="showNotice" class="note-editor-document-notice" role="status">
					<BIcon
						class="note-editor-document-notice__icon"
						:name="noticeIcon"
						:size="16"
						aria-hidden="true"
					/>
					<span class="note-editor-document-notice__text">{{ noticeText }}</span>
				</div>
				<div
					v-if="showTemplateNotice"
					class="note-editor-document-notice --template"
					role="note"
					:aria-label="templateNoticeLabel || null"
					data-testid="note-template-banner"
				>
					<BIcon
						class="note-editor-document-notice__icon"
						:name="templateNoticeIcon"
						:size="16"
						aria-hidden="true"
					/>
					<span class="note-editor-document-notice__text">{{ templateNotice }}</span>
				</div>
				<div
					v-if="isLoading"
					class="note-editor-document-loading"
					role="status"
					:aria-label="loadingLabel"
				>
					<Loader :label="loadingLabel" />
				</div>
				<div
					v-show="!isLoading"
					:id="editorMountId"
					class="note-editor-document-host"
				></div>
				<slot v-if="!isLoading" />
			</div>
		</div>
	`,
};
