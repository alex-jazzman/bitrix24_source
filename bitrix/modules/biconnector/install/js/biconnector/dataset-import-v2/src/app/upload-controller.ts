import { Event, Loc, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { nextTick } from 'ui.vue3';
import type { Store } from 'ui.vue3.vuex';
import type { FileProperties, RootState } from '../types/state';
import { captureOpener, isFocusTarget } from '../lib/focus-return';
import { showErrorPopup, type ErrorPopupFocus } from './error-popup';
import { FILE_UPLOADED_EVENT } from './validation-controller';
import {
	extractPreviewRows,
	hasPreviewSchemaMismatch,
	isParsingSettingsError,
	mapHeadersToFieldsSettings,
	requestDatasetView,
} from './dataset-view';
import type { DatasetViewResponse } from './dataset-view';

const STEP_FILE = 1;
const STEP_PARSE = 2;
const STEP_REPORT = 3;
const STEP_3_HOLD_MS = 600;
const MAX_FILE_SIZE = 60 * 1024 * 1024;
const FILE_BROWSE_SELECTOR = '.biconnector-dataset-import-v2-file-section__browse';
const FILE_REPLACE_SELECTOR = '.biconnector-dataset-import-v2-file-section__replace';
const FILE_SECTION_SELECTOR = '.biconnector-dataset-import-v2-file-section';
const PREVIEW_SECTION_SELECTOR = '.biconnector-dataset-import-v2-preview';
const FORMATS_LINK_SELECTOR = '.biconnector-dataset-import-v2-card[data-card-id="file-settings"]'
	+ ' .biconnector-dataset-import-v2-card__header-link';

type UploaderFile = {
	isComplete?: () => boolean,
	getServerFileId: () => string,
	getName: () => string,
};

type UploaderInstance = {
	addFiles: (files: Array<File>) => void,
	getFiles: () => Array<UploaderFile>,
	destroy: () => void,
};

export class UploadController
{
	private readonly store: Store<RootState>;

	private readonly sourceCode: string;

	private uploader: UploaderInstance | null = null;

	private currentUploadId: number = 0;

	private unbindWindowFocus: (() => void) | null = null;

	constructor(store: Store<RootState>, options: { sourceCode: string })
	{
		this.store = store;
		this.sourceCode = options.sourceCode;
	}

	destroy(): void
	{
		this.cancelPending();
		this.disposeUploader();
	}

	cancelPending(): void
	{
		this.currentUploadId++;
		this.stopWaitingWindowFocus();
	}

	async upload(file: File): Promise<void>
	{
		const uploadId = ++this.currentUploadId;
		this.stopWaitingWindowFocus();
		const focus = this.makeErrorFocus(captureOpener());
		this.announceReplacement();
		this.store.commit('setUploadStatus', { isUploading: true, step: STEP_FILE });

		try
		{
			const { token, name } = await this.runUpload(file);
			if (uploadId !== this.currentUploadId)
			{
				return;
			}
			this.store.commit('setFileProperties', { fileToken: token, fileName: name });

			const datasetName = this.store.state.config.datasetProperties.name;
			if (!datasetName || datasetName.length === 0)
			{
				const autoName = this.makeDatasetName(name);
				if (autoName)
				{
					this.store.commit('setDatasetProperties', { name: autoName });
				}
			}

			this.store.commit('setUploadStatus', { step: STEP_PARSE });
			const parsingProperties = this.getParsingProperties();
			let response: DatasetViewResponse;
			try
			{
				response = await requestDatasetView(this.store, this.sourceCode, {
					skipExistingSchemaCheck: true,
				});
			}
			catch (error)
			{
				if (uploadId !== this.currentUploadId)
				{
					return;
				}

				if (!isParsingSettingsError(error) || !this.store.getters.isEditMode)
				{
					throw error;
				}

				if (this.areParsingPropertiesCurrent(parsingProperties))
				{
					this.store.commit('setPreviewData', []);
					this.store.commit('setPreviewSchemaMismatch', false);
				}

				return;
			}

			if (uploadId !== this.currentUploadId || !this.areParsingPropertiesCurrent(parsingProperties))
			{
				return;
			}
			this.store.commit('setUploadStatus', { step: STEP_REPORT });

			if (this.store.getters.isEditMode)
			{
				await this.applyEditResponse(response, parsingProperties, uploadId, focus);
			}
			else
			{
				this.applyResponse(response);
				EventEmitter.emit(FILE_UPLOADED_EVENT);
				await this.focusAfterUpload(uploadId);
			}

			await new Promise((resolve) => setTimeout(resolve, STEP_3_HOLD_MS));
		}
		catch (error)
		{
			if (uploadId === this.currentUploadId)
			{
				showErrorPopup(error, Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_UPLOAD'), null, focus);
			}
		}
		finally
		{
			if (uploadId === this.currentUploadId)
			{
				this.store.commit('setUploadStatus', { isUploading: false, step: 0 });
			}
		}
	}

	// The empty file section says the upload by its own live region; a file replaced over a filled one has none.
	private announceReplacement(): void
	{
		const { fileToken, fileName } = this.store.state.config.fileProperties;
		const hasFile = Boolean(fileToken) || Boolean(fileName) || this.store.getters.isEditMode;
		if (hasFile)
		{
			LiveAnnouncer.announce(Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_LOADING_1') ?? '', 'polite');
		}
	}

	private async applyEditResponse(
		response: DatasetViewResponse,
		parsingProperties: Pick<FileProperties, 'fileToken' | 'encoding' | 'separator' | 'firstLineHeader'>,
		uploadId: number,
		focus: ErrorPopupFocus,
	): Promise<void>
	{
		const hasMismatch = hasPreviewSchemaMismatch(this.store, response);
		this.store.commit('setPreviewSchemaMismatch', hasMismatch);
		this.store.commit('setPreviewData', hasMismatch ? [] : extractPreviewRows(response));
		if (hasMismatch)
		{
			await this.showSchemaMismatchError(parsingProperties, uploadId, focus);

			return;
		}

		EventEmitter.emit(FILE_UPLOADED_EVENT);
		await this.focusAfterUpload(uploadId);
	}

	/**
	 * "Set up data formats" appears in the file settings card only after the new columns are drawn.
	 * The upload redraws the file section and the preview, so the focus left there (or lost) is moved;
	 * a control the user went to elsewhere keeps it.
	 * A file picked in the file dialog of the system may finish uploading before the window gets its focus back.
	 * Until then the focus of the document may still be moved by the browser and the platform, so the same
	 * choice is made again when the window is focused.
	 */
	private async focusAfterUpload(uploadId: number): Promise<void>
	{
		await nextTick();
		if (uploadId !== this.currentUploadId)
		{
			return;
		}

		this.moveFocusLeftToUpload();
		if (!document.hasFocus())
		{
			this.waitWindowFocus(() => this.moveFocusLeftToUpload());
		}
	}

	private moveFocusLeftToUpload(): void
	{
		if (!this.isFocusLeftToUpload())
		{
			return;
		}

		const target = [FORMATS_LINK_SELECTOR, FILE_REPLACE_SELECTOR]
			.map((selector) => document.querySelector<HTMLElement>(selector))
			.find((node) => isFocusTarget(node));
		target?.focus();
	}

	private waitWindowFocus(callback: () => void): void
	{
		this.stopWaitingWindowFocus();
		const onFocus = (): void => {
			this.stopWaitingWindowFocus();
			callback();
		};
		Event.bind(window, 'focus', onFocus);
		this.unbindWindowFocus = () => Event.unbind(window, 'focus', onFocus);
	}

	private stopWaitingWindowFocus(): void
	{
		this.unbindWindowFocus?.();
		this.unbindWindowFocus = null;
	}

	private isFocusLeftToUpload(): boolean
	{
		const active = document.activeElement;
		if (active === null || active === document.body || active === document.documentElement)
		{
			return true;
		}

		return active.closest(`${FILE_SECTION_SELECTOR}, ${PREVIEW_SECTION_SELECTOR}`) !== null;
	}

	private async showSchemaMismatchError(
		parsingProperties: Pick<FileProperties, 'fileToken' | 'encoding' | 'separator' | 'firstLineHeader'>,
		uploadId: number,
		focus: ErrorPopupFocus,
	): Promise<void>
	{
		try
		{
			await requestDatasetView(this.store, this.sourceCode);
		}
		catch (error)
		{
			if (uploadId === this.currentUploadId && this.areParsingPropertiesCurrent(parsingProperties))
			{
				showErrorPopup(error, Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_UPLOAD'), null, focus);
			}
		}
	}

	/**
	 * The fallback is resolved when the popup closes: a filled section shows "Replace", an empty one "Browse".
	 */
	private makeErrorFocus(opener: HTMLElement | null): ErrorPopupFocus
	{
		return {
			opener,
			fallback: (): HTMLElement | null => (
				document.querySelector<HTMLElement>(FILE_REPLACE_SELECTOR)
				?? document.querySelector<HTMLElement>(FILE_BROWSE_SELECTOR)
			),
		};
	}

	private getParsingProperties(): Pick<FileProperties, 'fileToken' | 'encoding' | 'separator' | 'firstLineHeader'>
	{
		const { fileToken, encoding, separator, firstLineHeader } = this.store.state.config.fileProperties;

		return { fileToken, encoding, separator, firstLineHeader };
	}

	private areParsingPropertiesCurrent(
		properties: Pick<FileProperties, 'fileToken' | 'encoding' | 'separator' | 'firstLineHeader'>,
	): boolean
	{
		const current = this.getParsingProperties();

		return Object.keys(properties).every((key) => {
			const property = key as keyof typeof properties;

			return properties[property] === current[property];
		});
	}

	private async runUpload(file: File): Promise<{ token: string, name: string }>
	{
		const { Uploader } = await Runtime.loadExtension('ui.uploader.core') as unknown as {
			Uploader: new (options: Record<string, unknown>) => UploaderInstance,
		};
		this.disposeUploader();

		return new Promise((resolve, reject) => {
			const uploader: UploaderInstance = new Uploader({
				controller: 'biconnector.integration.ui.fileUploaderController.datasetUploaderController',
				controllerOptions: {},
				multiple: false,
				autoUpload: true,
				maxFileSize: MAX_FILE_SIZE,
				acceptedFileTypes: ['.csv'],
				events: {
					'File:onUploadComplete': () => {
						const f = uploader.getFiles()[0];
						if (f && (!f.isComplete || f.isComplete()))
						{
							resolve({
								token: f.getServerFileId(),
								name: f.getName(),
							});
						}
					},
					'File:onError': (event: unknown) => {
						reject(this.normalizeError(event));
					},
					onError: (event: unknown) => {
						reject(this.normalizeError(event));
					},
				},
			});
			this.uploader = uploader;
			uploader.addFiles([file]);
		});
	}

	private disposeUploader(): void
	{
		this.uploader?.destroy();
		this.uploader = null;
	}

	private applyResponse(response: DatasetViewResponse): void
	{
		const headers = response?.data?.headers ?? [];
		const currentFields = this.store.state.config.fieldsSettings;

		this.store.commit('setFieldsSettings', mapHeadersToFieldsSettings(headers, currentFields));
		this.store.commit('setPreviewData', extractPreviewRows(response));
	}

	private normalizeError(event: unknown): Error
	{
		const data = (event as { getData?: () => Array<unknown> })?.getData?.()?.[0];
		const message = (data as { message?: string })?.message
			|| (event as { message?: string })?.message
			|| Loc.getMessage('DATASET_IMPORT_V2_UPLOAD_ERROR')
			|| '';

		return new Error(message);
	}

	private makeDatasetName(fileName: string): string
	{
		const base = String(fileName ?? '').replace(/\.[^./\\]+$/, '');
		const cleaned = base
			.replace(/[^A-Za-z0-9_]/g, '_')
			.replace(/_+/g, '_')
			.replace(/^_+|_+$/g, '');

		if (cleaned.length === 0)
		{
			return '';
		}

		const prefixed = /^[A-Za-z]/.test(cleaned) ? cleaned : `D_${cleaned}`;

		return prefixed.slice(0, 30).toLowerCase();
	}
}
