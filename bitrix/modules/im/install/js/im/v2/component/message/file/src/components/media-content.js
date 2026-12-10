import { Type } from 'main.core';

import { MediaGallery, MediaGalleryItem } from 'im.v2.component.elements.media-gallery';
import { MessageStatus, VideoItem } from 'im.v2.component.message.elements';
import { FileType } from 'im.v2.const';
import { type ImModelMessage, type ImModelFile } from 'im.v2.model';

import { calcPreviewSize, type MaxSize, type MinSize, type Size } from '../helpers/calc-preview-size';

import '../css/items/media-content.css';

const SINGLE_IMAGE_CONTAINER_MAX_SIZE: MaxSize = {
	maxWidth: 460,
	maxHeight: 590,
};

const SINGLE_IMAGE_CONTAINER_MIN_SIZE: MinSize = {
	minWidth: 120,
	minHeight: 120,
};

const SINGLE_IMAGE_WITH_TEXT_CONTAINER_MAX_SIZE: MaxSize = {
	maxWidth: 460,
	maxHeight: 590,
};

const SINGLE_IMAGE_WITH_TEXT_CONTAINER_MIN_SIZE: MinSize = {
	minWidth: 460,
	minHeight: 260,
};

const GALLERY_MAX_WIDTH: number = 460;

// @vue/component
export const MediaContent = {
	name: 'MediaContent',
	components: { VideoItem, MessageStatus, MediaGallery, MediaGalleryItem },
	props: {
		item: {
			type: Object,
			required: true,
		},
		containerHeight: {
			type: [Number, null],
			default: null,
		},
		// media without a caption draws the time row itself, so the chat has to reach it for the
		// thread entry to appear there. Empty by default - the row then shows a bare time.
		dialogId: {
			type: String,
			default: '',
		},
	},
	emits: ['cancelClick'],
	computed: {
		message(): ImModelMessage
		{
			return this.item;
		},
		files(): Array<ImModelFile>
		{
			return this.$store.getters['messages/getMessageFiles'](this.message.id);
		},
		filesCount(): number
		{
			return this.files.length;
		},
		firstFile(): ?ImModelFile
		{
			return this.files[0];
		},
		firstFileId(): ?ImModelFile['id']
		{
			return this.firstFile?.id;
		},
		hasText(): boolean
		{
			return this.message.text.length > 0;
		},
		hasAttach(): boolean
		{
			return this.message.attach.length > 0;
		},
		hasBuilderBlocks(): boolean
		{
			return this.$store.getters['messages/builder/hasBlocks'](this.message.id);
		},
		// Kept in step with MediaMessage.showBottomContainer: whatever puts content into the bubble
		// footer takes the status with it, otherwise the overlay status would be a second one.
		onlyMedia(): boolean
		{
			return !this.hasText && !this.hasAttach && !this.hasBuilderBlocks;
		},
		isSingleVideo(): boolean
		{
			return (
				this.filesCount === 1
				&& this.firstFile.type === FileType.video
			);
		},
		isSingleImage(): boolean
		{
			return (
				this.filesCount === 1
				&& this.firstFile.type === FileType.image
			);
		},
		singleImageMaxSize(): MaxSize
		{
			if (Type.isNumber(this.containerHeight))
			{
				const { maxWidth, maxHeight } = SINGLE_IMAGE_CONTAINER_MAX_SIZE;
				const maxAllowedPreviewHeight = Math.min(maxHeight, this.containerHeight * 0.9);

				return {
					maxWidth,
					maxHeight: maxAllowedPreviewHeight,
				};
			}

			return SINGLE_IMAGE_CONTAINER_MAX_SIZE;
		},
		imageWithTextMaxSize(): MaxSize
		{
			if (Type.isNumber(this.containerHeight))
			{
				const { maxWidth, maxHeight } = SINGLE_IMAGE_WITH_TEXT_CONTAINER_MAX_SIZE;
				const maxAllowedPreviewHeight = Math.min(maxHeight, this.containerHeight * 0.9);

				return {
					maxWidth,
					maxHeight: maxAllowedPreviewHeight,
				};
			}

			return SINGLE_IMAGE_WITH_TEXT_CONTAINER_MAX_SIZE;
		},
		// the store keeps `image: null` until the preview is generated, and `false` for a file that
		// never gets one
		previewDimensions(): Size
		{
			return this.firstFile.image || { width: Number.NaN, height: Number.NaN };
		},
		singleImageSize(): Size
		{
			if (this.onlyMedia)
			{
				return calcPreviewSize(this.previewDimensions, {
					...SINGLE_IMAGE_CONTAINER_MIN_SIZE,
					...this.singleImageMaxSize,
				});
			}

			return calcPreviewSize(this.previewDimensions, {
				...SINGLE_IMAGE_WITH_TEXT_CONTAINER_MIN_SIZE,
				...this.imageWithTextMaxSize,
			});
		},
	},
	methods: {
		onCancel(event)
		{
			this.$emit('cancelClick', event);
		},
		getGalleryMaxWidth(): number
		{
			return GALLERY_MAX_WIDTH;
		},
	},
	template: `
		<div class="bx-im-message-media-content__container">
			<div v-if="isSingleImage" class="bx-im-message-media-content__single-image">
				<MediaGalleryItem
					:file="firstFile"
					:size="singleImageSize"
					:handleLoading="true"
					@cancelClick="onCancel"
				/>
			</div>
			<div v-else-if="isSingleVideo" class="bx-im-message-media-content__single-video">
				<VideoItem
					:id="firstFileId"
					:message="message"
					@cancelClick="onCancel"
				/>
			</div>
			<div v-else class="bx-im-message-media-content__gallery">
				<MediaGallery
					:files="files"
					:width="getGalleryMaxWidth()"
					:handleLoading="true"
					@cancelClick="onCancel"
				/>
			</div>
			<div v-if="onlyMedia" class="bx-im-message-media-content__status-container">
				<MessageStatus :item="message" :isOverlay="true" :dialogId="dialogId" />
			</div>
		</div>
	`,
};
