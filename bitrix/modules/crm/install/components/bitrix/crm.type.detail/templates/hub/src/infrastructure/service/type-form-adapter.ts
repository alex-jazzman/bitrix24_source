/* eslint-disable max-classes-per-file -- HubTypeModel is the local extension of the model this adapter owns */
import { Type } from 'main.core';
import { TypeModel } from 'crm.type-model';

import {
	collectTypeFields,
	readPageCodeDraft,
	readSavedPageAddress,
	type SavedPageAddress,
	type TypeSeed,
} from '../../lib/collect-type-fields/collect-type-fields';
import { CustomSectionsSnapshotState } from '../../lib/custom-sections-snapshot/custom-sections-snapshot';
import { type TypeHubValues } from '../../model/type-hub-store';

export type TypeFormFieldError = {
	code: string,
	message: string,
	customData?: { field?: string },
};

// A refused save: `messages` is what TypeModel.extractErrorMessages made of the answer (or the local refusal of the
// model), `fieldErrors` the server errors of the same request with their codes and fields.
export type TypeFormSaveError = {
	messages: string[],
	fieldErrors: TypeFormFieldError[],
	savedPage?: SavedPageAddress,
	submittedPageCode?: string | null,
};

type SaveResponse = { data: Object };

// The stock model keeps only the texts of a refusal. This one also keeps the raw errors of the request in a buffer,
// which the adapter reads once the request is over; the texts, the request and the wire names stay the stock ones.
class HubTypeModel extends TypeModel
{
	#fieldErrors: TypeFormFieldError[] = [];
	#savedPage: SavedPageAddress | null = null;

	extractErrorMessages(response: { errors: unknown, data?: unknown }): string[]
	{
		this.#fieldErrors = Array.isArray(response.errors)
			? response.errors.map((raw: unknown) => normalizeFieldError(raw))
			: []
		;

		this.#savedPage = readSavedPageAddress(response.data);

		return super.extractErrorMessages(response);
	}

	takeSavedPage(): SavedPageAddress | null
	{
		const savedPage = this.#savedPage;
		this.#savedPage = null;

		return savedPage;
	}

	takeFieldErrors(): TypeFormFieldError[]
	{
		const fieldErrors = this.#fieldErrors;
		this.#fieldErrors = [];

		return fieldErrors;
	}
}

// Maps the store values onto a single reused TypeModel instance and performs the wire calls. Reusing
// crm.type-model gives the wire names (crm.api.type.update / crm.api.type.add) and the empty-collection
// collapse in TypeModel.getData() without reimplementation. One model instance is
// kept for the whole form lifetime so its id/state survive add -> subsequent operations (e.g. delete).
// The snapshot of the workplaces is the list of the opened form until a save re-seeds the form with a new one.
export class TypeFormAdapter
{
	#seed: TypeSeed;
	#hasCustomSection: boolean;
	#normalizeDescription: (value: string) => string;
	#model: HubTypeModel;
	#customSectionsSnapshot: CustomSectionsSnapshotState;
	#isSaving: boolean = false;

	constructor(seed: TypeSeed, hasCustomSection: boolean, normalizeDescription: (value: string) => string)
	{
		this.#seed = clone(seed);
		this.#hasCustomSection = hasCustomSection;
		this.#normalizeDescription = normalizeDescription;
		this.#model = new HubTypeModel(clone(seed) as any);
		this.#customSectionsSnapshot = new CustomSectionsSnapshotState(this.#seed.customSections);
	}

	getModel(): TypeModel
	{
		return this.#model;
	}

	isSaved(): boolean
	{
		return this.#model.isSaved();
	}

	// Rejects with TypeFormSaveError. The buffer of the model belongs to the request that started it: a submit made
	// while that request is still running is refused by the model locally and neither clears nor reads the buffer.
	save(values: TypeHubValues): Promise<SaveResponse>
	{
		const submittedPageCode = readPageCodeDraft(values.customSectionPageCode);
		this.#model.setData(collectTypeFields(
			this.#seed,
			values,
			this.#hasCustomSection,
			this.#normalizeDescription,
			this.#customSectionsSnapshot.get(),
		) as any);

		const ownsBuffer = !this.#isSaving;
		if (ownsBuffer)
		{
			this.#isSaving = true;
			this.#model.takeFieldErrors();
			this.#model.takeSavedPage();
		}

		return this.#model.save().then((response: SaveResponse) => {
			this.#finishSave(ownsBuffer);

			return response;
		}, (messages: string[]) => {
			const savedPage = ownsBuffer ? this.#model.takeSavedPage() : null;
			const error: TypeFormSaveError = {
				messages,
				fieldErrors: this.#finishSave(ownsBuffer),
				...(savedPage === null ? {} : { savedPage, submittedPageCode }),
			};

			throw error;
		});
	}

	#finishSave(ownsBuffer: boolean): TypeFormFieldError[]
	{
		if (!ownsBuffer)
		{
			return [];
		}

		this.#isSaving = false;
		this.#model.takeSavedPage();

		return this.#model.takeFieldErrors();
	}

	// Only together with the workplace list of the form re-seeded from the same answer: a snapshot ahead of
	// the list would delete or rename the workplaces the form does not show.
	takeCustomSectionsSnapshotFromSaveResponse(responseData: unknown): void
	{
		this.#customSectionsSnapshot.takeFromSaveResponse(responseData);
	}

	renameCustomSectionInSnapshot(id: number, title: string): void
	{
		this.#customSectionsSnapshot.rename(id, title);
	}

	delete(): Promise<{ data: Object }>
	{
		return this.#model.delete();
	}
}

function normalizeFieldError(raw: unknown): TypeFormFieldError
{
	if (!isRecord(raw))
	{
		return { code: '', message: String(raw ?? '') };
	}

	const message = isRecord(raw.message) ? raw.message.text : raw.message;
	const fieldError: TypeFormFieldError = {
		code: String(raw.code ?? ''),
		message: String(message ?? ''),
	};
	if (isRecord(raw.customData) && Type.isStringFilled(raw.customData.field))
	{
		fieldError.customData = { field: String(raw.customData.field) };
	}

	return fieldError;
}

function isRecord(value: unknown): value is Record<string, unknown>
{
	return Type.isPlainObject(value);
}

function clone<T>(value: T): T
{
	return JSON.parse(JSON.stringify(value)) as T;
}
