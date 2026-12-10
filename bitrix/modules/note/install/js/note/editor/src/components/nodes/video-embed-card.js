import { Loc, Type } from 'main.core';
import { AttachmentNodeViewBaseComponent } from './attachment-base';
import { ResizableMediaMixin } from './resizable-media-mixin';
import { MediaResizeControls } from './media-resize-controls';
import { VideoEmbedFormCardComponent } from './video-embed-form-card.ts';
import { isAllowedEmbedSrc } from '../../extensions/attachments/video-embed-parser';
import { resolveVideoEmbed } from '../../extensions/attachments/video-embed-resolver.ts';
import { showErrorToast } from '../../utils/show-error-toast';

// Iframe permissions mirror video-embed.js (kept in sync). No `sandbox`: the player-host whitelist
// checked on the src being framed is the security boundary, and players need scripts + same-origin.
const IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';

// Node-view component for the external video embed. Reuses the shared resize/align machinery
// (ResizableMediaMixin + MediaResizeControls) so the player resizes and floats exactly like an image.
export const VideoEmbedNodeViewComponent = {
	extends: AttachmentNodeViewBaseComponent,
	mixins: [ResizableMediaMixin],
	components: {
		MediaResizeControls,
		VideoEmbedFormCard: VideoEmbedFormCardComponent,
	},
	data(): Object
	{
		return {
			iframeAllow: IFRAME_ALLOW,
			editingSource: false,
		};
	},
	computed: {
		embedSrc(): string
		{
			// A collaborative patch can carry any attrs into the node, so the whitelist has to hold
			// here, where the iframe is built, not only where the src was resolved.
			return isAllowedEmbedSrc(this.attrs.src) ? this.attrs.src : '';
		},
		// Required by ResizableMediaMixin to gate handles/overlay.
		hasMedia(): boolean
		{
			return Type.isStringFilled(this.embedSrc);
		},
		// A frame with no name of its own is announced as just "frame", and a document with
		// several videos in it gives no way to tell them apart.
		frameTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_VIDEO_EMBED_FRAME');
		},
		// The panel belongs to a selected player in edit mode, the same window the align pill has:
		// on an unselected block the author has no sign of which video is being repointed, and the
		// selection can leave the node without a click of theirs (a co-author's transaction moves it).
		showSourceForm(): boolean
		{
			return this.editingSource && this.showOverlay;
		},
		// The link the panel opens on. An attribute is whatever the document carries, and the field
		// takes a string.
		sourceUrl(): string
		{
			return Type.isStringFilled(this.attrs.source) ? this.attrs.source : '';
		},
		editSourceTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_EDIT');
		},
		sourceFormTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_EDIT_TITLE');
		},
		sourceFormSubmit(): string
		{
			return Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_EDIT_SUBMIT');
		},
	},
	watch: {
		showOverlay(visible: boolean): void
		{
			if (!visible)
			{
				this.editingSource = false;
			}
		},
		// The pill comes back to a `showOverlay` the mixin never saw change, so its own watcher does
		// not re-measure it: the shift it had before the panel opened was dropped meanwhile.
		showSourceForm(open: boolean): void
		{
			if (!open)
			{
				void this.$nextTick(() => this.scheduleClamp());
			}
		},
	},
	methods: {
		openSourceForm(): void
		{
			this.editingSource = true;
		},
		closeSourceForm(): void
		{
			this.editingSource = false;
		},
		// Esc and "Cancel" are a deliberate way out, so the control the panel was opened from takes
		// the focus back - the pill it sits on is rendered again only once the panel is gone, hence
		// the wait. Walking away from an empty field (on-abandon) is not deliberate: the focus stays
		// wherever the author moved it.
		cancelSourceForm(): void
		{
			this.closeSourceForm();
			void this.$nextTick(() => {
				this.$el?.querySelector?.('[data-testid="note-editor-media-source-open"]')?.focus?.();
			});
		},
		// A confirmed link leaves the player selected, so the focus belongs in the document: the edit
		// is undoable straight away instead of after a click into it. The component is handed no
		// editor of its own (see mountVue in node-view.js), so the live instance is read off the DOM
		// root TipTap parks it on. The view is focused directly rather than through
		// `commands.focus()`, which defers to the next animation frame - a key pressed before that
		// frame still lands on body. Neither touches the selection, so the player stays selected.
		focusEditor(): void
		{
			void this.$nextTick(() => {
				this.$el?.closest?.('.ProseMirror')?.editor?.view?.focus?.();
			});
		},
		// The two ways this can fail are not the same thing to say. A link no player is known for is
		// the field's to show: it stays there to be fixed, and false is what the form reads that as.
		// A link that is fine but could not be applied - the document is not being edited, or a
		// co-author took the player out while the panel was open - is not about the link at all, so
		// the panel closes and the failure is reported on its own.
		//
		// @return {boolean} false only when no player is known for the link, per the form's contract.
		handleSourceSubmit(url: string): boolean
		{
			const embed = resolveVideoEmbed(url);
			if (!embed)
			{
				return false;
			}

			// The link already in place needs no edit at all: the command refuses a change that
			// changes nothing, and confirming what is there is not a mistake to report.
			const applied = embed.source === this.sourceUrl
				|| (Type.isFunction(this.onEditSource) && this.onEditSource(url))
			;

			if (!applied)
			{
				showErrorToast(Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_EDIT_ERROR'));
			}

			this.closeSourceForm();
			this.focusEditor();

			return true;
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-video-embed-inner">
			<div
				class="note-editor-video-embed-preview"
				:class="{ 'note-editor-video-embed-preview--resizing': dragging }"
			>
				<div class="note-editor-video-embed__frame">
					<iframe
						v-if="hasMedia"
						class="note-editor-video-embed__iframe"
						:src="embedSrc"
						:title="frameTitle"
						frameborder="0"
						:allow="iframeAllow"
						allowfullscreen="true"
						loading="lazy"
						referrerpolicy="strict-origin-when-cross-origin"
						@load="scheduleClamp"
					></iframe>
				</div>
				<!-- Cross-origin iframes swallow clicks, so without this shield the node can't be
					 selected (to resize/align) by clicking the video. Shown only while editing and
					 unselected; once selected it's removed so the player becomes interactive. -->
				<div
					v-if="editable && !selected"
					class="note-editor-video-embed__shield"
				></div>
				<!-- While the panel is open it is the only control over the player: it stands where
					 the pill does, and a handle dragged mid-typing would move the panel with it. -->
				<MediaResizeControls
					:show-handles="showHandles && !showSourceForm"
					:show-overlay="showOverlay && !showSourceForm"
					:overlay-style="overlayStyle"
					:align="align"
					:align-titles="alignTitles"
					:resize-value="resizeValue"
					:resize-min="resizeMin"
					:resize-max="resizeMax"
					:resize-step="resizeStep"
					:resize-titles="resizeTitles"
					:pointer-resizing="dragging"
					:on-start-resize="startResize"
					:on-resize="resizeWithKeyboard"
					:on-sync-resize="syncResizeValue"
					:on-set-align="setAlign"
					:on-replace="null"
					:on-edit-source="onEditSource ? openSourceForm : null"
					:edit-source-title="editSourceTitle"
				/>
				<div
					v-if="showSourceForm"
					class="note-editor-media-source-form"
					contenteditable="false"
				>
					<VideoEmbedFormCard
						:initial-url="sourceUrl"
						:title-text="sourceFormTitle"
						:submit-text="sourceFormSubmit"
						test-id-prefix="note-editor-video-source"
						:on-submit="handleSourceSubmit"
						:on-cancel="cancelSourceForm"
						:on-abandon="closeSourceForm"
					/>
				</div>
			</div>
		</div>
	`,
};
