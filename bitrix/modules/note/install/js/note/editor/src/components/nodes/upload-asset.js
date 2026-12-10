import { Loc, Runtime, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { FileStatus, UploaderError, UploaderEvent } from 'ui.uploader.core';
import { VueUploaderAdapter } from 'ui.uploader.vue';
import { markRaw } from 'ui.vue3';
import { NoteThemeContext } from 'note.ui.theme-context';
import { NoteEvent } from 'note.sidebar';
import { MAX_FILE_SIZE } from '../../const';
import { toPositiveInt } from '../../utils/normalize';
import { readVideoSize } from '../../utils/media-size';
import { showErrorToast } from '../../utils/show-error-toast';
import { InteractiveBlockPrompt } from '../interactive-block/interactive-block-prompt';
import { DiskPickerService, resolveDiskPickerErrorMessage } from '../../services/disk-picker-service';
import { resolveTargetNodeTypeByPayload } from '../../utils/asset-node-type';
import { UploadAssetDropArea } from './upload-asset-drop-area';
import {
	markWebUploadFinished,
	markWebUploadStarted,
	takePendingWebError,
	takePendingWebFile,
} from '../../services/web-upload-registry';
import { isHtmlBlockPage, readDiskPages, splitHtmlPages } from '../../services/html-page-routing';
import { isHtmlFileName } from '../../extensions/attachments/file-view-commands';

const TILE_WIDGET_EXTENSION = 'ui.uploader.tile-widget';

let tileWidgetLoad: Promise<Object> | null = null;

/**
 * The widget of the web uploader, loaded once for every tile that asks for it. Its stylesheet is not cheap for a
 * page to carry, so it comes with the first tile rather than with the editor.
 *
 * A failed load is dropped instead of kept: the next tile asks again.
 */
function loadTileWidgetComponent(): Promise<Object>
{
	if (tileWidgetLoad === null)
	{
		// `loadExtension` hands back the merged namespace of the extensions it was asked for.
		tileWidgetLoad = Runtime.loadExtension(TILE_WIDGET_EXTENSION).then((exports: Object) => {
			if (!Type.isPlainObject(exports?.TileWidgetComponent))
			{
				throw new TypeError(`${TILE_WIDGET_EXTENSION} extension API is not available`);
			}

			return exports.TileWidgetComponent;
		}).catch((error: Error) => {
			tileWidgetLoad = null;

			throw error;
		});
	}

	return tileWidgetLoad;
}

/**
 * Forgets the widget kept for the page, so that the next tile asks for it again.
 */
export function resetTileWidgetLoad(): void
{
	tileWidgetLoad = null;
}

function isInProgressStatus(status: string): boolean
{
	return status === FileStatus.PREPARING
		|| status === FileStatus.PENDING
		|| status === FileStatus.UPLOADING
	;
}

function isFailedStatus(status: string): boolean
{
	return status === FileStatus.LOAD_FAILED || status === FileStatus.UPLOAD_FAILED;
}

// The HTML field takes one page: a file of another name, though sent as text/html, would become a plain
// attachment, and a set of files is refused by the uploader without a word.
function checkHtmlFiles(files: Array<Object>): UploaderError | null
{
	if (files.length > 1)
	{
		return new UploaderError('MAX_FILE_COUNT_EXCEEDED', { maxFileCount: 1 });
	}

	const isHtml = files.every((file) => isHtmlFileName(file?.getName?.()));

	return isHtml ? null : new UploaderError('FILE_TYPE_NOT_ALLOWED');
}

function resolveAcceptedFileTypes(assetKind: string): string[]
{
	switch (assetKind)
	{
		case 'image':
			return ['image/*'];
		case 'video':
			return ['video/*'];
		case 'html':
			return ['.html', '.htm', 'text/html'];
		default:
			return [];
	}
}

const DISK_NODE_TYPE = Object.freeze({ image: 'imageAttachment', video: 'video' });

// The field takes one file of its own kind from Disk as from the computer. The kind is the one Disk's classifier
// gives, as on attaching; only a picker that does not tell it leaves the name to decide.
function checkDiskItems(assetKind: string, items: Array<Object>): UploaderError | null
{
	if (items.length > 1)
	{
		return new UploaderError('MAX_FILE_COUNT_EXCEEDED', { maxFileCount: 1 });
	}

	const name = String(items[0]?.name ?? '');
	if (assetKind === 'html')
	{
		return isHtmlFileName(name) ? null : new UploaderError('FILE_TYPE_NOT_ALLOWED');
	}

	const nodeType = DISK_NODE_TYPE[assetKind];
	const diskKind = String(items[0]?.fileType ?? '');
	const isOfKind = diskKind === ''
		? resolveTargetNodeTypeByPayload({ name }) === nodeType
		: diskKind === assetKind
	;
	if (nodeType && !isOfKind)
	{
		return new UploaderError('FILE_TYPE_NOT_ALLOWED');
	}

	return null;
}

export const UploadAssetNodeViewComponent = {
	name: 'NoteUploadAssetNodeView',
	components: {
		InteractiveBlockPrompt,
		UploadAssetDropArea,
	},
	provide(): Object
	{
		// The drop area in the slot of the widget asks the field what it takes and for its Disk.
		return { noteUploadAsset: this };
	},
	props: {
		attrs: {
			type: Object,
			required: true,
		},
		onComplete: {
			type: Function,
			required: true,
		},
		onRemove: {
			type: Function,
			default: null,
		},
		// The interactive block: its options, the chats of its blocks and the largest HTML file the viewer shows.
		interactiveBlock: {
			type: Object,
			default: null,
		},
		host: {
			type: Object,
			default: null,
		},
		htmlMaxSize: {
			type: Number,
			default: 0,
		},
		// Whether the picker of Disk is offered here; asked on every render, as the window may change.
		canPickFromDiskHere: {
			type: Function,
			default: null,
		},
		// The files of Disk the field is replaced with.
		onDiskPicked: {
			type: Function,
			default: null,
		},
		// The HTML pages chosen in a field of files: each becomes the HTML field (see html-page-routing).
		onHtmlPages: {
			type: Function,
			default: null,
		},
	},
	data()
	{
		return {
			localError: '',
			uploaderOptions: null,
			uploaderAdapter: null,
			tileWidgetComponent: null,
			isTornDown: false,
			currentThemeContextClass: NoteThemeContext.getDesignSystemContext(),
			unsubscribeTheme: null,
			videoSizeRead: null,
			runningUploadToken: null,
			// The file chosen for this tile, kept for "Retry" after a failed upload.
			pickedFile: null,
			uploadFailed: false,
			diskBusy: false,
			fieldClaim: 0,
		};
	},
	computed: {
		widgetOptions(): Object
		{
			return {
				autoCollapse: false,
				forceDisableSelection: true,
				showItemMenuButton: false,
				removeFromServer: false,
				contextClass: this.currentThemeContextClass,
				hideDropArea: true,
				slots: { afterDropArea: UploadAssetDropArea },
			};
		},
		// Who uploads. In the native mode the tile is an indicator and nothing else: the adapter of the
		// web uploader is not created at all, and everything the tile shows arrives by the bridge.
		isNativeUpload(): boolean
		{
			return String(this.attrs.uploadMode || 'web') === 'native';
		},
		fileName(): string
		{
			return String(this.attrs.fileName || '');
		},
		webUploadItem(): Object | null
		{
			return this.uploaderAdapter?.getReactiveItems().value[0] ?? null;
		},
		// An empty web tile waits for the widget with its title alone: there is nothing to draw a share of.
		showsProgressBar(): boolean
		{
			return this.isNativeUpload || (this.tileWidgetComponent === null && this.webUploadItem !== null);
		},
		// The native bridge reports a share, the web uploader a percentage.
		progressPercent(): number
		{
			const progress = this.isNativeUpload
				? Number(this.attrs.progress)
				: Number(this.webUploadItem?.progress) / 100
			;
			const share = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;

			return Math.round(share * 100);
		},
		progressWidth(): string
		{
			return `${this.progressPercent}%`;
		},
		assetKind(): string
		{
			const value = String(this.attrs.assetKind || 'file').toLowerCase();

			return ['file', 'image', 'video', 'html'].includes(value) ? value : 'file';
		},
		documentId(): number | null
		{
			return toPositiveInt(this.attrs.documentId);
		},
		collectionId(): number | null
		{
			return toPositiveInt(this.attrs.collectionId);
		},
		isContextValid(): boolean
		{
			return this.documentId !== null;
		},
		nodeTitle(): string
		{
			if (this.isNativeUpload && this.fileName !== '')
			{
				return this.fileName;
			}

			switch (this.assetKind)
			{
				case 'image':
					return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_TITLE_IMAGE');
				case 'video':
					return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_TITLE_VIDEO');
				case 'html':
					return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK');
				default:
					return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_TITLE_FILE');
			}
		},
		errorMessage(): string
		{
			if (!this.isContextValid)
			{
				return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_ERROR_CONTEXT');
			}

			return this.localError || String(this.attrs.errorMessage || '');
		},
		// A larger HTML file would not be shown as a frame: the uploader refuses it before sending.
		maxFileSize(): number
		{
			return this.assetKind === 'html' ? this.htmlMaxSize : MAX_FILE_SIZE;
		},
		// A failed upload leaves the tile in the text with what can be done about it: the web uploader still
		// has the file to send again, the shell does not give it back, so there it can only be removed.
		isFailed(): boolean
		{
			return this.isNativeUpload ? String(this.attrs.status) === 'error' : this.uploadFailed;
		},
		canRetry(): boolean
		{
			return this.isFailed && !this.isNativeUpload && this.pickedFile !== null && this.isContextValid;
		},
		canPickFromDisk(): boolean
		{
			return this.isContextValid
				&& Type.isFunction(this.canPickFromDiskHere)
				&& Boolean(this.canPickFromDiskHere())
				&& (this.assetKind === 'html' || Type.isFunction(this.onDiskPicked))
			;
		},
		canRemove(): boolean
		{
			return this.isFailed && Type.isFunction(this.onRemove);
		},
		showsPrompt(): boolean
		{
			return this.assetKind === 'html' && Boolean(this.interactiveBlock?.aiEnabled) && this.host !== null;
		},
		// Read from the chats on every render: a field after a reload has no session and stays idle.
		promptState(): Object
		{
			return this.host?.getState(String(this.attrs.uploadToken || '')) ?? { status: 'idle', text: '' };
		},
		// The author chose to have the block built: the field shows the build alone until the launch fails.
		isBuilding(): boolean
		{
			return this.showsPrompt && this.promptState.status === 'generating';
		},
		// The web widget has not come yet and the tile has nothing else to draw in its place.
		waitsForTileWidget(): boolean
		{
			return !this.isNativeUpload
				&& this.tileWidgetComponent === null
				&& this.localError === ''
				&& !this.showsProgressBar
			;
		},
		retryLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_RETRY') ?? '';
		},
		removeLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_REMOVE') ?? '';
		},
	},
	created()
	{
		if (!this.isNativeUpload)
		{
			this.uploaderOptions = this.buildUploaderOptions();
			this.uploaderAdapter = this.createUploaderAdapter(this.uploaderOptions);
			const token = String(this.attrs.uploadToken || '');
			const file = takePendingWebFile(token);
			if (file)
			{
				this.pickedFile = markRaw(file);
				this.uploaderAdapter.getUploader().addFiles([file]);
			}
			else
			{
				this.localError = takePendingWebError(token);
			}
			this.requestTileWidget();
		}

		this.unsubscribeTheme = NoteThemeContext.subscribe((event: Object): void => {
			this.currentThemeContextClass = NoteThemeContext.resolveDesignSystemContext(event?.data?.theme);
		});
	},
	beforeUnmount()
	{
		this.isTornDown = true;
		this.unsubscribeTheme?.();
		this.unsubscribeTheme = null;

		this.markUploadFinished();

		if (this.uploaderAdapter)
		{
			this.uploaderAdapter.destroy();
			this.uploaderAdapter = null;
		}
	},
	methods: {
		// Until the widget is here, or when it failed to come, the tile draws the share of the upload on its own.
		// A failed widget is reported as an error only: the upload it may have started keeps running.
		requestTileWidget(): void
		{
			loadTileWidgetComponent()
				.then((component: Object) => {
					if (!this.isTornDown)
					{
						this.tileWidgetComponent = markRaw(component);
					}
				})
				.catch(() => {
					if (!this.isTornDown)
					{
						this.localError = Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_ERROR_UPLOAD');
					}
				})
			;
		},
		createUploaderAdapter(uploaderOptions: Object): Object
		{
			const adapter = new VueUploaderAdapter(uploaderOptions);
			adapter.setRemoveFilesFromServerWhenDestroy(false);

			return markRaw(adapter);
		},
		buildUploaderOptions(): Object
		{
			const events = {
				[UploaderEvent.FILE_ADD]: this.handleFileAdd,
				[UploaderEvent.FILE_STATUS_CHANGE]: this.handleFileStatusChange,
				[UploaderEvent.FILE_UPLOAD_COMPLETE]: this.handleFileUploadComplete,
				[UploaderEvent.FILE_ERROR]: this.handleFileError,
				[UploaderEvent.FILE_REMOVE]: this.markUploadFinished,
				[UploaderEvent.ERROR]: this.handleFileError,
			};
			if (this.assetKind === 'html')
			{
				events[UploaderEvent.BEFORE_FILES_ADD] = this.refuseNonHtmlFiles;
			}
			else
			{
				events[UploaderEvent.BEFORE_FILES_ADD] = this.handOverHtmlPages;
			}
			const acceptedFileTypes = resolveAcceptedFileTypes(this.assetKind);
			const acceptedFileTypesOptions = acceptedFileTypes.length > 0
				? { acceptedFileTypes }
				: {}
			;

			if (!this.isContextValid)
			{
				return {
					autoUpload: false,
					multiple: false,
					events,
					...acceptedFileTypesOptions,
				};
			}

			const controllerOptions: Object = { documentId: this.documentId };
			if (this.collectionId !== null)
			{
				controllerOptions.collectionId = this.collectionId;
			}

			return {
				controller: 'note.infrastructure.controller.editorUploaderController',
				controllerOptions,
				multiple: false,
				autoUpload: true,
				maxFileSize: this.maxFileSize,
				events,
				...acceptedFileTypesOptions,
			};
		},
		// Refused before anything is sent: the field says why and stays open for the next file.
		refuseNonHtmlFiles(event: BaseEvent): void
		{
			const error = checkHtmlFiles(event.getData()?.files ?? []);
			if (error)
			{
				event.preventDefault();
				this.localError = error.getMessage();
			}
		},
		// A page chosen on the computer or dropped on a field of another kind is not taken here: the HTML field takes it.
		handOverHtmlPages(event: BaseEvent): void
		{
			const files = event.getData()?.files ?? [];
			const pages = files.filter((file) => isHtmlBlockPage(this.htmlMaxSize, file?.getName?.()));
			if (pages.length === 0 || !Type.isFunction(this.onHtmlPages))
			{
				return;
			}

			event.preventDefault();
			// The field takes one file: a set with a page in it is refused whole, none of it is lost unseen.
			if (files.length > 1)
			{
				this.localError = new UploaderError('MAX_FILE_COUNT_EXCEEDED', { maxFileCount: 1 }).getMessage();

				return;
			}

			this.fieldClaim += 1;
			this.onHtmlPages(pages.map((file) => file.getBinary()).filter(Boolean));
		},
		handleFileStatusChange(event: Object): void
		{
			const file = event.getData?.()?.file;
			const status = file?.getStatus?.();
			if (isInProgressStatus(status))
			{
				this.localError = '';
				this.markUploadStarted();
			}
			else if (isFailedStatus(status))
			{
				this.markUploadFinished();
			}
		},
		// Only an upload that can run is announced: without a document the uploader never starts it.
		markUploadStarted(): void
		{
			const token = this.isContextValid ? String(this.attrs.uploadToken || '') : '';
			if (token === '' || this.runningUploadToken === token)
			{
				return;
			}

			this.markUploadFinished();
			this.runningUploadToken = token;
			markWebUploadStarted(token, this);
		},
		markUploadFinished(): void
		{
			if (this.runningUploadToken !== null)
			{
				markWebUploadFinished(this.runningUploadToken, this);
				this.runningUploadToken = null;
			}
		},
		// Read while the upload runs; a failed read resolves to null and never fails the upload.
		handleFileAdd(event: Object): void
		{
			// A file the uploader refused (over the limit, of a wrong type) is not an upload of the field.
			if (event.getData?.()?.error)
			{
				return;
			}

			this.fieldClaim += 1;
			this.markUploadStarted();
			const binary = this.assetKind === 'video' ? event.getData?.()?.file?.getBinary?.() : null;
			this.videoSizeRead = binary ? readVideoSize(binary) : null;
		},
		async handleFileUploadComplete(event: Object): Promise<void>
		{
			const file = event.getData?.()?.file;
			const payload = this.buildPayload(file);
			if (!payload)
			{
				this.handleUploadError(Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_ERROR_UPLOAD'));

				return;
			}

			const videoSize = await this.videoSizeRead;
			this.localError = '';
			this.onComplete(videoSize
				? { ...payload, naturalWidth: videoSize.width, naturalHeight: videoSize.height }
				: payload);
			// The tile is swapped for the file on a timer of its own; until then the upload has not landed.
			setTimeout(() => this.markUploadFinished(), 0);
		},
		handleFileError(event: Object): void
		{
			const message = event?.getData?.()?.error?.getMessage?.()
				|| Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_ERROR_UPLOAD')
			;

			this.handleUploadError(message);
		},
		handleUploadError(message: string): void
		{
			this.localError = String(message || '');
			this.uploadFailed = true;
			this.markUploadFinished();
		},
		// A file of HTML is read from Disk and goes through the upload as one chosen on the computer: it becomes
		// the block of the field. Any other kind is attached to the document and takes the place of the field.
		async pickFromDisk(): Promise<void>
		{
			if (this.diskBusy || !this.canPickFromDisk)
			{
				return;
			}

			this.diskBusy = true;
			// A file taken by the field while Disk answers is the field's: the late answer is let go.
			const claim = this.fieldClaim;
			const ownsField = (): boolean => !this.isTornDown && this.fieldClaim === claim;
			try
			{
				const items = await DiskPickerService.pickItems(this.documentId);
				if (!ownsField() || items.length === 0)
				{
					return;
				}

				// A page of Disk in a field of another kind becomes the HTML field, as one of the computer.
				const { pages } = Type.isFunction(this.onHtmlPages) && this.assetKind !== 'html'
					? splitHtmlPages(this.htmlMaxSize, items)
					: { pages: [] }
				;
				const error = checkDiskItems(pages.length > 0 ? 'html' : this.assetKind, items);
				if (error)
				{
					this.localError = error.getMessage();

					return;
				}

				this.localError = '';
				if (pages.length > 0 || this.assetKind === 'html')
				{
					const [page] = await readDiskPages(items, this.htmlMaxSize);
					if (!ownsField())
					{
						return;
					}

					if (!page.file)
					{
						this.localError = page.error;
					}
					else if (this.assetKind !== 'html')
					{
						this.fieldClaim += 1;
						this.onHtmlPages([page.file]);
					}
					else if (this.uploaderAdapter)
					{
						const { file } = page;
						this.pickedFile = markRaw(file);
						this.uploadFailed = false;
						// A file that failed before is let go, as by "Retry": the field takes one.
						const uploader = this.uploaderAdapter.getUploader();
						uploader.removeFiles({ removeFromServer: false });
						uploader.addFiles([file]);
					}

					return;
				}

				const attached = await DiskPickerService.attach(this.documentId, items.map((item) => item.objectId));
				if (ownsField() && attached.length > 0)
				{
					this.onDiskPicked(attached);
				}
			}
			catch (error)
			{
				if (ownsField())
				{
					this.localError = resolveDiskPickerErrorMessage(error, Loc.getMessage('NOTE_EDITOR_DISK_PICKER_ERROR'));
				}
			}
			finally
			{
				this.diskBusy = false;
			}
		},
		retryUpload(): void
		{
			if (!this.canRetry || !this.uploaderAdapter)
			{
				return;
			}

			this.localError = '';
			this.uploadFailed = false;
			const uploader = this.uploaderAdapter.getUploader();
			uploader.removeFiles({ removeFromServer: false });
			uploader.addFiles([this.pickedFile]);
		},
		// The chat of the block opens in the panel; a launch that failed leaves the field with its text.
		async submitPrompt(text: string, format: string): Promise<void>
		{
			const result = await this.host?.submit(String(this.attrs.uploadToken || ''), text, format);
			if (result?.chatId > 0)
			{
				EventEmitter.emit(
					NoteEvent.AI_CHAT_TOGGLE_REQUESTED,
					new BaseEvent({ data: { desired: 'open', dialogId: `chat${result.chatId}` } }),
				);
			}
			else
			{
				showErrorToast(result?.message ?? '');
			}
		},
		removeTile(): void
		{
			if (this.canRemove)
			{
				this.onRemove();
			}
		},
		buildPayload(file: Object | null): Object | null
		{
			if (!file)
			{
				return null;
			}

			const customData = file.getCustomData?.();
			if (!Type.isPlainObject(customData))
			{
				return null;
			}

			const fileId = toPositiveInt(customData.fileId);
			const showUrl = Type.isStringFilled(customData.showUrl) ? customData.showUrl : '';
			if (fileId === null || !Type.isStringFilled(showUrl))
			{
				return null;
			}

			const viewerAttrs = Type.isPlainObject(customData.viewerAttrs) ? customData.viewerAttrs : {};
			const downloadUrl = Type.isStringFilled(customData.downloadUrl) ? customData.downloadUrl : showUrl;

			return {
				assetKind: this.assetKind,
				name: file.getName?.() || '',
				size: Number(file.getSize?.() ?? 0) || 0,
				mimeType: file.getType?.() || '',
				fileId,
				documentId: this.documentId,
				showUrl,
				downloadUrl,
				previewUrl: Type.isStringFilled(file.getPreviewUrl?.()) ? file.getPreviewUrl() : showUrl,
				viewerAttrs,
			};
		},
	},
	// language=Vue
	template: `
		<div
			ref="container"
			class="note-editor-upload-asset-inner"
			:class="{ '--error': errorMessage !== '' && !isBuilding }"
		>
			<template v-if="!isBuilding">
				<div class="note-editor-upload-asset-title">{{ nodeTitle }}</div>
					<div
						v-if="showsProgressBar"
						class="note-editor-upload-asset-progress"
						role="progressbar"
						aria-valuemin="0"
						aria-valuemax="100"
						:aria-valuenow="progressPercent"
						:aria-label="nodeTitle"
					>
						<div class="note-editor-upload-asset-progress-bar" :style="{ width: progressWidth }"></div>
					</div>
					<component
						:is="tileWidgetComponent"
						v-else-if="tileWidgetComponent"
						ref="uploader"
						:uploader-adapter="uploaderAdapter"
						:widgetOptions="widgetOptions"
					/>
					<UploadAssetDropArea v-else-if="waitsForTileWidget"/>
			</template>
			<InteractiveBlockPrompt
				v-if="showsPrompt"
				:presets="interactiveBlock.presets"
				:product-name="interactiveBlock.productName"
				:state="promptState.status"
				:initial-text="promptState.text"
				@submit="submitPrompt"
			/>
			<div v-if="errorMessage && !isBuilding" class="note-editor-upload-asset-error" role="alert">{{ errorMessage }}</div>
			<div v-if="(canRetry || canRemove) && !isBuilding" class="note-editor-upload-asset-actions">
				<button
					v-if="canRetry"
					type="button"
					class="ui-btn ui-btn-xs ui-btn-light-border ui-btn-round"
					data-testid="note-editor-upload-asset-retry"
					@click="retryUpload"
				>{{ retryLabel }}</button>
				<button
					v-if="canRemove"
					type="button"
					class="ui-btn ui-btn-xs ui-btn-light-border ui-btn-round"
					data-testid="note-editor-upload-asset-remove"
					@click="removeTile"
				>{{ removeLabel }}</button>
			</div>
		</div>
	`,
};
