import { Extension, Type } from 'main.core';
import { UploaderEvent, type Uploader, type UploaderFile, type UploaderOptions } from 'ui.uploader.core';
import { TileWidgetComponent, type TileWidgetOptions } from 'ui.uploader.tile-widget';

import { type FileIdReplaces } from '../types';

// @vue/component
export const RagFileUploader = {
	name: 'RagFileUploader',
	components: { TileWidgetComponent },
	inject: ['templateId'],
	props: {
		knowledgeBaseUid: {
			type: String,
			default: '',
		},
		fileIds: {
			type: Array,
			default: () => [],
		},
		readonly: {
			type: Boolean,
			default: false,
		},
		fileIdsReplaces: {
			type: [Object, null],
			default: null,
		},
	},
	emits: ['filesChanged'],
	computed: {
		uploaderOptions(): UploaderOptions
		{
			const settings = Extension.getSettings('bizproc.rag-selector');

			return {
				controller: 'bizproc.fileUploader.KnowledgeBaseUploaderController',
				// The option set is the salt of the signature of an upload token, so the save of the base asks
				// the server for the uploaded files with this very pair.
				controllerOptions: {
					knowledgeBaseUid: this.knowledgeBaseUid,
					templateId: this.templateId,
				},
				files: this.fileIds,
				multiple: true,
				maxFileCount: settings.get('maxFilesCount', 0),
				maxFileSize: settings.get('maxFileSize', 0),
				autoUpload: true,
				hiddenFieldsContainer: this.$refs.ragUploaderHiddenFields,
				acceptedFileTypes: settings.get('acceptedFileTypes', []),
				events: {
					[UploaderEvent.FILE_COMPLETE]: (): void => {
						this.emitFilesChanged();
					},
					[UploaderEvent.FILE_REMOVE]: (): void => {
						this.emitFilesChanged();
					},
				},
			};
		},
		widgetOptions(): TileWidgetOptions
		{
			return {
				readonly: this.readonly,
				hideDropArea: this.readonly,
			};
		},
	},
	watch: {
		fileIdsReplaces(newValue: FileIdReplaces): void
		{
			if (!Type.isObject(newValue))
			{
				return;
			}

			const uploader: Uploader = this.$refs?.tileWidget?.uploader;
			if (!uploader)
			{
				return;
			}

			for (const [tempFileId: string, persistentFileId: number] of Object.entries(newValue))
			{
				uploader
					.getFiles()
					.forEach((file: UploaderFile): void => {
						if (file.getServerFileId() === tempFileId)
						{
							file.setServerFileId(persistentFileId);
						}
					})
				;
			}
		},
	},
	methods: {
		emitFilesChanged(): void
		{
			const uploader: Uploader = this.$refs?.tileWidget?.uploader;
			if (!uploader)
			{
				return;
			}

			const fileIds: Array<string | number> = uploader
				.getFiles()
				.map((value: UploaderFile): string => value.getServerFileId())
			;
			this.$emit('filesChanged', fileIds);
		},
	},
	template: `
		<div ref="ragUploaderHiddenFields"></div>
		<TileWidgetComponent :uploaderOptions="uploaderOptions" :widgetOptions="widgetOptions" ref="tileWidget"/>
	`,
};
