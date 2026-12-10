import { ajax, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import type { Store } from 'ui.vue3.vuex';
import type { RootState, ValidationError } from '../types/state';

const DEBOUNCE_MS = 1500;
const PREVIEW_ROWS_LIMIT = 300;
const TRIGGER_MUTATIONS: ReadonlySet<string> = new Set([
	'setFieldRowSettings',
	'setFieldsSettings',
	'setDataFormats',
	'setFileProperties',
]);

export const FILE_UPLOADED_EVENT = 'biconnector:dataset-import-v2:file-uploaded';

type CheckFileRawError = { message?: string, customData?: { field?: number } };

export type ValidationControllerOptions = {
	sourceCode: string,
};

export class ValidationController
{
	private readonly store: Store<RootState>;

	private readonly sourceCode: string;

	private unsubscribe: (() => void) | null = null;

	private debounceTimer: ReturnType<typeof setTimeout> | null = null;

	private currentRequestId: number = 0;

	private isFirstAfterUpload: boolean = false;

	private lastErrorCount: number | null = null;

	constructor(store: Store<RootState>, options: ValidationControllerOptions)
	{
		this.store = store;
		this.sourceCode = options.sourceCode;
		this.onFileUploaded = this.onFileUploaded.bind(this);
	}

	attach(): void
	{
		EventEmitter.subscribe(FILE_UPLOADED_EVENT, this.onFileUploaded);
		this.unsubscribe = (this.store as unknown as {
			subscribe: (cb: (mutation: { type: string, payload?: unknown }) => void) => () => void,
		}).subscribe((mutation) => {
			if (!TRIGGER_MUTATIONS.has(mutation.type))
			{
				return;
			}
			if (mutation.type === 'setFieldRowSettings' && this.isDescriptionOnly(mutation.payload))
			{
				return;
			}
			this.scheduleValidate();
		});
		this.scheduleValidate();
	}

	private isDescriptionOnly(payload: unknown): boolean
	{
		const settings = (payload as { settings?: Record<string, unknown> } | undefined)?.settings;
		if (!settings)
		{
			return false;
		}
		const keys = Object.keys(settings);

		return keys.length > 0 && keys.every((key) => key === 'description');
	}

	private onFileUploaded(): void
	{
		this.isFirstAfterUpload = true;
	}

	detach(): void
	{
		EventEmitter.unsubscribe(FILE_UPLOADED_EVENT, this.onFileUploaded);

		if (this.unsubscribe)
		{
			this.unsubscribe();
			this.unsubscribe = null;
		}
		if (this.debounceTimer !== null)
		{
			clearTimeout(this.debounceTimer);
			this.debounceTimer = null;
		}
	}

	/**
	 * Drops a validation planned by debounce. Used when the caller runs validation itself,
	 * right after the preview is reloaded.
	 */
	cancelScheduled(): void
	{
		if (this.debounceTimer !== null)
		{
			clearTimeout(this.debounceTimer);
			this.debounceTimer = null;
		}
	}

	private scheduleValidate(): void
	{
		this.cancelScheduled();
		this.debounceTimer = setTimeout(() => {
			this.debounceTimer = null;
			this.validate();
		}, DEBOUNCE_MS);
	}

	async validate(): Promise<void>
	{
		const state = this.store.state.config;

		const hasFile = Boolean(state.fileProperties.fileToken) || state.datasetProperties.id > 0;
		if (this.sourceCode !== 'csv' || state.fieldsSettings.length === 0 || !hasFile)
		{
			this.store.commit('setValidationErrors', []);
			this.store.commit('setValidationLoading', false);

			return;
		}

		const requestId = ++this.currentRequestId;
		const requestFileToken = state.fileProperties.fileToken;
		this.store.commit('setValidationLoading', true);

		try
		{
			const response = await ajax.runAction('biconnector.externalsource.dataset.checkFile', {
				data: {
					type: this.sourceCode,
					rowsLimit: PREVIEW_ROWS_LIMIT,
					fields: {
						fileProperties: state.fileProperties,
						datasetProperties: state.datasetProperties,
						fieldsSettings: state.fieldsSettings,
						dataFormats: state.dataFormats,
					},
				},
			}) as { data?: { checkFileErrors?: Record<string, Array<CheckFileRawError>> } };

			if (requestId !== this.currentRequestId || state.fileProperties.fileToken !== requestFileToken)
			{
				return;
			}

			const raw = response?.data?.checkFileErrors ?? {};
			const firstLineHeader = Boolean(state.fileProperties.firstLineHeader);
			const offset = firstLineHeader ? 2 : 1;
			const errors: Array<ValidationError> = [];
			Object.entries(raw).forEach(([line, errs]) => {
				const rowIndex = Number(line) - offset;
				(errs || []).forEach((e) => {
					errors.push({
						rowIndex,
						fieldIndex: e?.customData?.field ?? -1,
						message: e?.message ?? '',
					});
				});
			});

			this.store.commit('setValidationErrors', errors);
			this.announceResult(errors);
		}
		catch
		{
			// A failed request is not a check: the result is not announced and the last count is kept.
			if (requestId === this.currentRequestId && state.fileProperties.fileToken === requestFileToken)
			{
				this.store.commit('setValidationErrors', []);
			}
		}
		finally
		{
			if (requestId === this.currentRequestId)
			{
				this.store.commit('setValidationLoading', false);
			}
		}
	}

	/**
	 * Announces the result of a completed check once: the first check after a file upload or replacement,
	 * or a check whose error count differs from the previous one. Opening a table stays silent.
	 */
	private announceResult(errors: Array<ValidationError>): void
	{
		const visibleIndexes = new Set<number>();
		this.store.state.config.fieldsSettings.forEach((field, index) => {
			if (field.visible)
			{
				visibleIndexes.add(index);
			}
		});
		const count = errors.filter((error) => visibleIndexes.has(error.fieldIndex)).length;
		const isAnnounced = this.isFirstAfterUpload || (this.lastErrorCount !== null && count !== this.lastErrorCount);
		this.isFirstAfterUpload = false;
		this.lastErrorCount = count;
		if (!isAnnounced)
		{
			return;
		}

		const text = count > 0
			? (Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATION_ERRORS_ARIA') ?? '').replace('#COUNT#', String(count))
			: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATION_OK_ARIA');
		if (text)
		{
			LiveAnnouncer.announce(text, 'polite');
		}
	}
}
