import {
	type CardDraft,
	type CardRecord,
	type CardSaveResult,
	type ContractError,
	type ContractResponse,
} from '../types/contracts';

export type CatalogSnapshot = {
	documentId: number | null;
	versionId: number | null;
	revision: number | null;
	draft: CardDraft;
	errors: Record<string, string>;
	error: string | null;
	loading: boolean;
};

export class CatalogState
{
	#requestGeneration = 0;
	#pendingSaveGeneration: number | null = null;
	#state: CatalogSnapshot = {
		documentId: null,
		versionId: null,
		revision: null,
		draft: {},
		errors: {},
		error: null,
		loading: false,
	};

	get snapshot(): CatalogSnapshot
	{
		return { ...this.#state, draft: { ...this.#state.draft }, errors: { ...this.#state.errors } };
	}

	setDraftField(field: string, value: unknown): void
	{
		if (this.#pendingSaveGeneration === null)
		{
			this.#requestGeneration++;
		}

		this.#state.draft = { ...this.#state.draft, [field]: value };
		delete this.#state.errors[field];
		this.#state.loading = this.#pendingSaveGeneration !== null;
	}

	beginLoad(): number
	{
		this.#pendingSaveGeneration = null;

		return this.#beginRequest();
	}

	applyLoad(generation: number, response: ContractResponse<CardRecord>): void
	{
		if (generation !== this.#requestGeneration)
		{
			return;
		}

		if (response.data !== null && response.errors.length === 0)
		{
			const { documentId, versionId, revision, draft } = response.data;
			this.#state = {
				documentId,
				versionId,
				revision,
				draft: { ...draft },
				errors: {},
				error: null,
				loading: false,
			};
		}
		else
		{
			this.#applyErrors(response.errors);
			this.#state.loading = false;
		}
	}

	beginSave(): {
		generation: number;
		request: {
			documentId: number | null;
			versionId: number | null;
			expectedRevision: number | null;
			draft: CardDraft;
		};
		}
	{
		const generation = this.#beginRequest();
		this.#pendingSaveGeneration = generation;
		this.#state.errors = {};

		return {
			generation,
			request: {
				documentId: this.#state.documentId,
				versionId: this.#state.versionId,
				expectedRevision: this.#state.revision,
				draft: { ...this.#state.draft },
			},
		};
	}

	applySave(generation: number, response: ContractResponse<CardSaveResult>): void
	{
		if (generation === this.#pendingSaveGeneration)
		{
			this.#pendingSaveGeneration = null;
		}

		if (generation !== this.#requestGeneration)
		{
			return;
		}

		if (response.data !== null && response.errors.length === 0)
		{
			this.#state.documentId = response.data.documentId;
			this.#state.versionId = response.data.versionId;
			this.#state.revision = response.data.revision;
		}
		else
		{
			this.#applyErrors(response.errors);
		}

		this.#state.loading = false;
	}

	fail(generation: number, error: unknown): void
	{
		if (generation === this.#pendingSaveGeneration)
		{
			this.#pendingSaveGeneration = null;
		}

		if (generation !== this.#requestGeneration)
		{
			return;
		}

		this.#state.error = error instanceof Error ? error.message : String(error);
		this.#state.loading = false;
	}

	#beginRequest(): number
	{
		this.#state.loading = true;
		this.#state.error = null;

		return ++this.#requestGeneration;
	}

	#applyErrors(errors: ContractError[]): void
	{
		for (const error of errors)
		{
			if (error.field)
			{
				this.#state.errors[error.field] = error.message;
			}
			else
			{
				this.#state.error = error.message;
			}
		}
	}
}
