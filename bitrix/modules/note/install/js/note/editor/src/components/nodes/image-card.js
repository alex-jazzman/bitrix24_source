import { AttachmentNodeViewBaseComponent, readAttachmentUrl } from './attachment-base';
import { ResizableMediaMixin } from './resizable-media-mixin';
import { MediaResizeControls } from './media-resize-controls';
import { Loc, Type } from 'main.core';
import { buildImageSources, buildSizes, isReservationMismatch } from '../../utils/image-sources';

export const ImageAttachmentNodeViewComponent = {
	extends: AttachmentNodeViewBaseComponent,
	mixins: [ResizableMediaMixin],
	components: {
		MediaResizeControls,
	},
	data(): Object
	{
		return {
			reservationDropped: false,
		};
	},
	computed: {
		imageUrl(): string
		{
			return this.mediaUrl;
		},
		imageSources(): { src: string, srcset: string } | null
		{
			const meta = this.fileMeta;
			if (meta === null || !this.hasImage)
			{
				return null;
			}

			return buildImageSources({
				showUrl: readAttachmentUrl(meta.showUrl),
				previewUrl: readAttachmentUrl(meta.previewUrl),
				previewWidth: meta.previewWidth,
				width: meta.width,
				height: meta.height,
			});
		},
		// The bytes just uploaded from this browser: showing them spares downloading the file back.
		localPreviewUrl(): string
		{
			return readAttachmentUrl(this.attrs.localPreviewUrl);
		},
		// A src set before sizes is known starts the copy, and srcset then adds the original on top.
		imageSrc(): string | null
		{
			if (this.localPreviewUrl)
			{
				return this.localPreviewUrl;
			}

			if (!this.layoutMeasured && this.imageSources?.srcset)
			{
				return null;
			}

			return this.imageSources?.src || this.imageUrl;
		},
		imageSizes(): string | null
		{
			return buildSizes(this.blockWidth) || null;
		},
		// Without sizes the browser assumes 100vw and may pick the original for a narrow block.
		imageSrcset(): string | null
		{
			const srcset = this.imageSources?.srcset;

			return srcset && this.imageSizes && !this.localPreviewUrl ? srcset : null;
		},
		reservedSize(): { width: number, height: number } | null
		{
			const width = Number(this.fileMeta?.width);
			const height = Number(this.fileMeta?.height);
			if (this.reservationDropped || !this.hasImage || !(width > 0 && height > 0))
			{
				return null;
			}

			return { width, height };
		},
		imageStyle(): Object | null
		{
			const meta = this.fileMeta;
			const style = {};
			if (this.reservedSize !== null)
			{
				style.aspectRatio = `${this.reservedSize.width} / ${this.reservedSize.height}`;
			}

			// A fit-content block takes its width from the image. The natural width holds it before
			// the bytes arrive, and with srcset it keeps the block off the width-dependent density.
			const naturalWidth = Number(meta?.width);
			if (this.width === null && naturalWidth > 0 && (this.reservedSize !== null || this.imageSrcset !== null))
			{
				style.width = `${naturalWidth}px`;
			}

			return Object.keys(style).length > 0 ? style : null;
		},
		// The anchor leads to the file itself: our own viewer for a file of ours, Disk's page for one
		// of theirs — where the file's own permission check lives.
		linkUrl(): string
		{
			return this.showUrl || this.downloadUrl;
		},
		hasImage(): boolean
		{
			return Type.isStringFilled(this.imageUrl);
		},
		// Required by ResizableMediaMixin to gate handles/overlay.
		hasMedia(): boolean
		{
			return this.hasImage;
		},
		replaceTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_IMAGE_REPLACE');
		},
		imageViewerAttrs(): Object
		{
			// Inside the native shell the marks of the web viewer are not put on the node at all: the
			// viewer would rise as a full-screen layer inside the web view and end up underneath the
			// back button of the shell.
			const attrs = this.nativeShell ? {} : this.buildWebViewerAttrs();

			attrs.href = this.linkUrl || (this.hasImage ? this.imageUrl : '#');
			attrs.target = '_blank';
			attrs.rel = 'noopener noreferrer';

			return attrs;
		},
	},
	watch: {
		fileId(): void
		{
			this.reservationDropped = false;
		},
	},
	methods: {
		buildWebViewerAttrs(): Object
		{
			// Component-owned attributes go last so node data can never override them.
			const attrs = { ...this.viewerDataAttrs };

			attrs['data-viewer'] = true;
			if (Type.isStringFilled(this.fileName))
			{
				attrs['data-title'] = this.fileName;
			}

			if (this.hasImage)
			{
				attrs['data-viewer-preview'] = this.imageUrl;
				attrs['data-src'] = this.imageUrl;
			}

			return attrs;
		},
		handleImageLoad(): void
		{
			const img = this.$refs.image;
			if (this.reservedSize !== null && img && isReservationMismatch(this.reservedSize, {
				width: img.naturalWidth,
				height: img.naturalHeight,
			}))
			{
				this.reservationDropped = true;
			}

			this.scheduleClamp();
		},
		handleClick(event: Event): void
		{
			if (this.openInNativeShell(event))
			{
				return;
			}

			if (!this.hasImage)
			{
				event.preventDefault();
			}
		},
		handleViewerKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'Enter')
			{
				event.stopPropagation();
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-image-attachment-inner" :class="{ 'note-editor-attachment--unavailable': isUnavailable, 'note-editor-attachment--deleted': isDeleted }">
			<div
				v-if="isUploadError"
				class="note-editor-image-attachment-empty note-editor-upload-asset-error"
				role="alert"
				data-testid="note-editor-upload-error"
			>{{ uploadErrorMessage }}</div>
			<div v-else-if="isDeleted" class="note-editor-image-attachment-empty">
				{{ deletedMessage }}
				<a v-if="restoreUrl" class="note-editor-file-attachment-restore" :href="restoreUrl" target="_blank" rel="noopener noreferrer">{{ restoreMessage }}</a>
			</div>
			<div v-else-if="isUnavailable" class="note-editor-image-attachment-empty">{{ unavailableMessage }}</div>
			<div v-else-if="isResolving || (isUploadPending && !hasImage)" class="note-editor-image-attachment-loading note-editor-attachment-skeleton" aria-hidden="true"></div>
			<div v-else class="note-editor-image-attachment-preview" :class="{ 'note-editor-image-attachment-preview--resizing': dragging }">
				<a
					class="note-editor-attachment-tile-link note-editor-image-attachment-link"
					v-bind="imageViewerAttrs"
					:draggable="false"
					@click="handleClick"
					@keydown="handleViewerKeydown"
					data-testid="note-editor-image-viewer"
				>
					<img
						v-if="hasImage"
						ref="image"
						class="note-editor-image-attachment-image"
						:src="imageSrc"
						:srcset="imageSrcset"
						:sizes="imageSrcset ? imageSizes : null"
						:width="reservedSize?.width"
						:height="reservedSize?.height"
						:style="imageStyle"
						:alt="fileName"
						loading="lazy"
						draggable="false"
						@load="handleImageLoad"
					/>
					<span v-else class="note-editor-image-attachment-empty">{{ fileName }}</span>
				</a>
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
					:on-replace="onReplace"
					:replace-title="replaceTitle"
				/>
			</div>
		</div>
	`,
};
