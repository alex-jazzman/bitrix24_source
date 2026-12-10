import {
	type CompositionInput,
	type PreviewRequest,
	type PreviewResponse,
	type Selection,
} from 'sign.v2.api';

export type RecipientDocumentContext = {
	documentIds?: number[],
	templateIds?: number[],
};

export type RecipientState = {
	enabled: boolean,
	recipients: Selection[],
	includeExcluded: boolean,
	deliveryMethods: string[],
	preview: PreviewResponse | null,
	pending: boolean,
	error: unknown | null,
	generation: number,
};

export type RecipientPreviewTransport = {
	preview: (input: PreviewRequest) => Promise<PreviewResponse>,
};

export type RecipientPreviewScheduler = {
	schedule: (callback: () => void, delay: number) => unknown,
	cancel: (handle: unknown) => void,
};

export type RecipientStateModelOptions = {
	previewDebounceMs?: number,
	scheduler?: RecipientPreviewScheduler,
};

const defaultScheduler: RecipientPreviewScheduler = {
	schedule: (callback, delay) => setTimeout(callback, delay),
	cancel: (handle) => clearTimeout(handle as number),
};

function selectionsAreEqual(left: Selection[], right: Selection[]): boolean
{
	return left.length === right.length
		&& left.every((selection, index) => (
			selection.entityType === right[index].entityType
			&& selection.entityId === right[index].entityId
		))
	;
}

function contextsAreEqual(left: RecipientDocumentContext, right: RecipientDocumentContext): boolean
{
	return numberArraysAreEqual(left.documentIds, right.documentIds)
		&& numberArraysAreEqual(left.templateIds, right.templateIds)
	;
}

function numberArraysAreEqual(left: number[] | undefined, right: number[] | undefined): boolean
{
	if (left === undefined || right === undefined)
	{
		return left === right;
	}

	return left.length === right.length && left.every((value, index) => value === right[index]);
}

function copySelections(selections: Selection[]): Selection[]
{
	return selections.map((selection) => ({ ...selection }));
}

function copyDocumentContext(context: RecipientDocumentContext): RecipientDocumentContext
{
	return {
		documentIds: context.documentIds === undefined ? undefined : [...context.documentIds],
		templateIds: context.templateIds === undefined ? undefined : [...context.templateIds],
	};
}

export class RecipientStateModel
{
	readonly state: RecipientState = {
		enabled: false,
		recipients: [],
		includeExcluded: false,
		deliveryMethods: [],
		preview: null,
		pending: false,
		error: null,
		generation: 0,
	};

	#previewTransport: RecipientPreviewTransport;
	#signers: Selection[] = [];
	#excludeRejected: boolean = false;
	#documentContext: RecipientDocumentContext = {};
	#disposed: boolean = false;
	#previewDebounceMs: number;
	#scheduler: RecipientPreviewScheduler;
	#scheduledPreview: unknown | null = null;
	#resolveScheduledPreview: (() => void) | null = null;

	constructor(previewTransport: RecipientPreviewTransport, options: RecipientStateModelOptions = {})
	{
		this.#previewTransport = previewTransport;
		this.#previewDebounceMs = options.previewDebounceMs ?? 100;
		this.#scheduler = options.scheduler ?? defaultScheduler;
	}

	setContext(
		signers: Selection[],
		excludeRejected: boolean,
		documentContext: RecipientDocumentContext,
	): Promise<void>
	{
		const contextChanged = !selectionsAreEqual(this.#signers, signers)
			|| this.#excludeRejected !== excludeRejected
			|| !contextsAreEqual(this.#documentContext, documentContext)
		;
		if (!contextChanged || this.#disposed)
		{
			return Promise.resolve();
		}

		this.#signers = copySelections(signers);
		this.#excludeRejected = excludeRejected;
		this.#documentContext = copyDocumentContext(documentContext);
		if (!excludeRejected)
		{
			this.state.includeExcluded = false;
		}

		return this.#refreshPreview(false);
	}

	expand(): Promise<void>
	{
		if (this.#disposed || this.state.enabled)
		{
			return Promise.resolve();
		}

		this.state.enabled = true;
		this.state.recipients = [];
		this.state.includeExcluded = false;

		return this.#refreshPreview(true);
	}

	collapse(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.state.enabled = false;
		this.state.recipients = [];
		this.state.includeExcluded = false;
		this.state.deliveryMethods = [];
		this.#invalidatePreview();
	}

	transferExcluded(): Promise<void>
	{
		if (
			this.#disposed
			|| !this.#excludeRejected
			|| (this.state.enabled && this.state.includeExcluded)
		)
		{
			return Promise.resolve();
		}

		if (!this.state.enabled)
		{
			this.state.enabled = true;
			this.state.recipients = [];
			this.state.deliveryMethods = [];
		}

		this.state.includeExcluded = true;

		return this.#refreshPreview(true);
	}

	removeExcluded(): Promise<void>
	{
		if (this.#disposed || !this.state.includeExcluded)
		{
			return Promise.resolve();
		}

		this.state.includeExcluded = false;

		return this.#refreshPreview(true);
	}

	setRecipients(recipients: Selection[]): Promise<void>
	{
		if (this.#disposed || selectionsAreEqual(this.state.recipients, recipients))
		{
			return Promise.resolve();
		}

		this.state.recipients = copySelections(recipients);

		return this.#refreshPreview(false);
	}

	getCompositionInput(): CompositionInput
	{
		return {
			signers: copySelections(this.#signers),
			recipients: copySelections(this.state.recipients),
			excludeRejected: this.#excludeRejected,
			includeExcluded: this.state.includeExcluded,
			enabled: this.state.enabled,
		};
	}

	refresh(): Promise<void>
	{
		if (this.#disposed)
		{
			return Promise.resolve();
		}

		return this.#refreshPreview(true);
	}

	dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#invalidatePreview();
	}

	#refreshPreview(immediately: boolean): Promise<void>
	{
		const generation = this.#invalidatePreview();
		if (!this.state.enabled || this.#disposed || !this.#hasPreviewSubjects())
		{
			return Promise.resolve();
		}

		this.state.pending = true;
		if (immediately || this.#previewDebounceMs <= 0)
		{
			return this.#requestPreview(generation);
		}

		return new Promise((resolve) => {
			this.#resolveScheduledPreview = resolve;
			this.#scheduledPreview = this.#scheduler.schedule(() => {
				this.#scheduledPreview = null;
				this.#resolveScheduledPreview = null;
				void this.#requestPreview(generation).then(resolve);
			}, this.#previewDebounceMs);
		});
	}

	#hasPreviewSubjects(): boolean
	{
		return this.#signers.length > 0 || this.state.recipients.length > 0;
	}

	async #requestPreview(generation: number): Promise<void>
	{
		if (!this.#isCurrent(generation))
		{
			return;
		}

		const request: PreviewRequest = {
			...this.getCompositionInput(),
			...copyDocumentContext(this.#documentContext),
		};

		try
		{
			const preview = await this.#previewTransport.preview(request);
			if (!this.#isCurrent(generation))
			{
				return;
			}

			this.state.preview = preview;
			this.state.pending = false;
		}
		catch (error)
		{
			if (!this.#isCurrent(generation))
			{
				return;
			}

			this.state.error = error;
			this.state.pending = false;
		}
	}

	#invalidatePreview(): number
	{
		this.#cancelScheduledPreview();
		this.state.generation += 1;
		this.state.preview = null;
		this.state.pending = false;
		this.state.error = null;

		return this.state.generation;
	}

	#cancelScheduledPreview(): void
	{
		if (this.#scheduledPreview !== null)
		{
			this.#scheduler.cancel(this.#scheduledPreview);
			this.#scheduledPreview = null;
		}

		this.#resolveScheduledPreview?.();
		this.#resolveScheduledPreview = null;
	}

	#isCurrent(generation: number): boolean
	{
		return !this.#disposed && generation === this.state.generation;
	}
}
