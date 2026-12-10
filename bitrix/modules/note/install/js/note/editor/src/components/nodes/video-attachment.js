import { BIcon, Main } from 'ui.icon-set.api.vue';
import { Loc } from 'main.core';

import { sanitizeAttachmentUrl } from '../../utils/viewer-attrs';
import { AttachmentNodeViewBaseComponent } from './attachment-base';
import { ResizableMediaMixin } from './resizable-media-mixin';
import { MediaResizeControls } from './media-resize-controls';

export const VideoAttachmentNodeViewComponent = {
	extends: AttachmentNodeViewBaseComponent,
	mixins: [ResizableMediaMixin],
	components: {
		BIcon,
		MediaResizeControls,
	},
	setup(): Object
	{
		return { Main };
	},
	computed: {
		videoUrl(): string
		{
			// `mediaUrl` is already checked by the base component, own `src` is not. A Disk video has
			// no `src` of its own and plays through `mediaUrl`; when Disk offers no source for the file
			// the block shows its meta without a player rather than an empty one.
			return sanitizeAttachmentUrl(this.attrs.localPreviewUrl)
				|| sanitizeAttachmentUrl(this.attrs.src)
				|| this.mediaUrl
				|| ''
			;
		},
		naturalSize(): { width: number, height: number } | null
		{
			const width = Number(this.attrs.naturalWidth);
			const height = Number(this.attrs.naturalHeight);

			return width > 0 && height > 0 ? { width, height } : null;
		},
		videoStyle(): Object | null
		{
			if (!this.naturalSize)
			{
				return null;
			}

			const style = { aspectRatio: `${this.naturalSize.width} / ${this.naturalSize.height}` };
			// A fit-content block takes its width from the player, which is 300px until the metadata loads.
			if (this.width === null)
			{
				style.width = `${this.naturalSize.width}px`;
				style.maxWidth = '100%';
			}

			return style;
		},
		// Required by ResizableMediaMixin to gate handles/overlay.
		hasMedia(): boolean
		{
			return Boolean(this.videoUrl) && !this.isUnavailable;
		},
		// Safari makes up its own mind about `preload` and may hold off until play is asked for, which
		// on a poster never comes: the block would stay an empty box. A time in the address is a
		// request for a particular moment of the video rather than a hint, and answering it means
		// drawing the frame. The moment is a hair past the start - the very first frame of a video is
		// often a black one the encoder opens with.
		posterUrl(): string
		{
			const url = this.videoUrl;

			return url === '' || url.includes('#') ? url : `${url}#t=0.1`;
		},
		playTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_VIDEO_PLAY');
		},
	},
	methods: {
		// The shell is the only reason this button exists, so a click outside it is an impossibility
		// rather than a case to handle: `openInNativeShell` refuses there and nothing happens.
		handleNativeClick(event: Event): void
		{
			this.openInNativeShell(event);
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-video-inner" :class="{ 'note-editor-attachment--unavailable': isUnavailable, 'note-editor-attachment--deleted': isDeleted }">
			<div
				v-if="isUploadError"
				class="note-editor-video-meta"
				role="alert"
				data-testid="note-editor-upload-error"
			>
				<div class="note-editor-video-name note-editor-upload-asset-error">{{ uploadErrorMessage }}</div>
			</div>
			<div v-else-if="isDeleted" class="note-editor-video-meta">
				<div class="note-editor-video-name">{{ deletedMessage }}</div>
				<a v-if="restoreUrl" class="note-editor-file-attachment-restore" :href="restoreUrl" target="_blank" rel="noopener noreferrer">{{ restoreMessage }}</a>
			</div>
			<div v-else-if="isUnavailable" class="note-editor-video-meta">
				<div class="note-editor-video-name">{{ unavailableMessage }}</div>
			</div>
			<template v-else>
				<div v-if="isResolving" class="note-editor-video-preview">
					<div class="note-editor-video-player note-editor-attachment-skeleton" aria-hidden="true"></div>
					<div class="note-editor-video-print-fallback" aria-hidden="true"><BIcon :name="Main.VIDEO_1" :size="48" /></div>
				</div>
				<div v-else-if="videoUrl" class="note-editor-video-attachment-preview" :class="{ 'note-editor-video-attachment-preview--resizing': dragging }">
					<!-- Inside the shell playing is the app's business: it plays full screen and with the
					     session it already holds, while the web view would play in a box the size of the
					     block and with controls of its own over the native ones. Showing is still the
					     page's: the element stays and loads its metadata, which is what draws the first
					     frame, and only the controls give way to a button over it. A video attachment
					     carries no still of its own, so without that frame the block is a blank box. -->
					<video
						v-if="nativeShell"
						class="note-editor-video-player note-editor-video-poster"
						:src="posterUrl"
						:width="naturalSize?.width"
						:height="naturalSize?.height"
						:style="videoStyle"
						preload="metadata"
						muted
						playsinline
						@loadedmetadata="scheduleClamp"
					></video>
					<video
						v-else
						class="note-editor-video-player"
						:src="videoUrl"
						:width="naturalSize?.width"
						:height="naturalSize?.height"
						:style="videoStyle"
						controls
						preload="metadata"
						@loadedmetadata="scheduleClamp"
					></video>
					<!-- The browser does not print the frame of a video. The print sheet draws it into the canvas
					     (print-video-frames.ts) and the sheet shows the icon when there is no frame to draw. -->
					<canvas class="note-editor-video-print-frame" aria-hidden="true"></canvas>
					<div class="note-editor-video-print-fallback" aria-hidden="true"><BIcon :name="Main.VIDEO_1" :size="48" /></div>
					<button
						v-if="nativeShell"
						type="button"
						class="note-editor-video-native"
						:title="playTitle"
						:aria-label="playTitle"
						data-testid="note-editor-video-native"
						@click="handleNativeClick"
					><BIcon class="note-editor-video-native-play" :name="Main.PLAY_CIRCLE" :size="48" /></button>
					<MediaResizeControls
						:show-handles="showHandles"
						:show-overlay="showOverlay"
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
					/>
				</div>
				<div class="note-editor-video-meta">
					<div class="note-editor-video-name">
						<span v-if="isResolving" class="note-editor-attachment-skeleton note-editor-attachment-skeleton--line" aria-hidden="true"></span>
						<template v-else>{{ fileName }}</template>
					</div>
					<!-- Size only, as under a file: the mime type repeats the extension in the name. -->
					<div v-if="!isResolving" class="note-editor-video-extra">{{ fileSize }}</div>
				</div>
			</template>
		</div>
	`,
};
