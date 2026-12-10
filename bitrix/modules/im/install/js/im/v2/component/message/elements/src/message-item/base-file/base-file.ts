import { Type, type JsonObject } from 'main.core';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import 'ui.icons.disk';
import { defineComponent } from 'ui.vue3';

import { ProgressBar, ProgressBarSize } from 'im.v2.component.elements.progressbar';
import { FileViewerContext } from 'im.v2.const';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelFile } from 'im.v2.model';

import './base-file.css';

// @vue/component
export const BaseFileItem = defineComponent({
	name: 'BaseFileItem',
	components: { ProgressBar, BIcon } as { ProgressBar: typeof ProgressBar, BIcon: typeof BIcon },
	props: {
		id: {
			type: [String, Number],
			required: true,
		},
		messageId: {
			type: [String, Number],
			required: true,
		},
	},
	emits: ['cancelClick', 'openContextMenu'],
	computed: {
		ProgressBarSize: () => ProgressBarSize,
		OutlineIcons(): typeof OutlineIcons
		{
			return OutlineIcons;
		},
		file(): ImModelFile
		{
			return this.$store.getters['files/get'](this.id, true);
		},
		fileNameParts(): { base: string, extension: string }
		{
			return Utils.file.getFileNameParts(this.file.name);
		},
		fileSize(): string
		{
			return Utils.file.formatFileSize(this.file.size);
		},
		iconClass(): string
		{
			const iconType = Utils.file.getIconTypeByFilename(this.file.name);

			return `ui-icon-file-${iconType}`;
		},
		canBeOpenedWithViewer(): boolean
		{
			return Boolean(this.file.viewerAttrs && (BX as unknown as { UI?: { Viewer?: unknown } }).UI?.Viewer);
		},
		viewerAttributes()
		{
			return Utils.file.getViewerDataAttributes({
				viewerAttributes: this.file.viewerAttrs as JsonObject,
				previewImageSrc: this.file.urlPreview,
				context: FileViewerContext.dialog,
			});
		},
		isLoaded(): boolean
		{
			return this.file.progress === 100;
		},
		imageStyles(): { backgroundImage: string }
		{
			return {
				backgroundImage: `url(${this.file.urlPreview})`,
			};
		},
		hasPreview(): boolean
		{
			return Type.isStringFilled(this.file.urlPreview);
		},
	},
	methods: {
		download()
		{
			if (this.file.progress !== 100 || this.canBeOpenedWithViewer)
			{
				return;
			}

			window.open(this.file.urlDownload, '_blank');
		},
		loc(phraseCode: string, replacements: { [key: string]: string } = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
		openContextMenu(event: PointerEvent)
		{
			this.$emit('openContextMenu', {
				event,
				fileId: this.id,
			});
		},
		onCancelClick(event: unknown)
		{
			this.$emit('cancelClick', event);
		},
	},
	template: `
		<div class="bx-im-base-file-item__container" data-testid="im-message-file-item">
			<div class="bx-im-base-file-item__viewer-container" v-bind="viewerAttributes" @click="download">
				<div class="bx-im-base-file-item__icon-container" ref="loader-icon">
					<ProgressBar 
						v-if="!isLoaded" 
						:item="file"
						:size="ProgressBarSize.S"
						@cancelClick="onCancelClick"
					/>
				<div v-if="hasPreview" :style="imageStyles" class="bx-im-base-file-item__image"></div>
					<div v-else :class="iconClass" class="bx-im-base-file-item__type-icon ui-icon"><i></i></div>
				</div>
				<div class="bx-im-base-file-item__content">
					<span :title="file.name" class="bx-im-base-file-item__title" data-testid="im-message-file-name">
						<span class="bx-im-base-file-item__title-base" data-testid="im-message-file-name-base">{{ fileNameParts.base }}</span>
						<span
							v-if="fileNameParts.extension"
							class="bx-im-base-file-item__title-ext"
							data-testid="im-message-file-name-ext"
						>{{ fileNameParts.extension }}</span>
					</span>
					<div class="bx-im-base-file-item__size">{{ fileSize }}</div>
				</div>
			</div>
			<BIcon
				:name="OutlineIcons.DOWNLOAD"
				:class="{'--not-active': !isLoaded}"
				:hoverable="isLoaded"
				class="bx-im-base-file-item__download-icon"
				data-testid="im-message-file-download-btn"
				@click.stop="openContextMenu"
			/>
		</div>
	`,
});
