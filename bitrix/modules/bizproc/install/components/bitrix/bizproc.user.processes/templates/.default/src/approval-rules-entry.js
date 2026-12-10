import { ajax, Runtime, Type } from 'main.core';

/** The editor of the rules of automatic approval; an extension of its own, and no part of this list. */
export const APPROVAL_RULES_EXTENSION = 'bizproc.approval-rules';

/** The list itself names the document types the rules may be written for: the editor signs none. */
export const DOCUMENT_TYPES_ACTION = 'getApprovalDocumentTypes';

const COMPONENT_NAME = 'bitrix:bizproc.user.processes';

export type DocumentTypeOption = {
	/** signed document type, as the actions of the editor take it */
	id: string,
	name: string,
};

/** What the server answered, kept only where it is a named type the editor could show. */
function readDocumentTypes(answer: mixed): DocumentTypeOption[]
{
	if (!Type.isArray(answer))
	{
		return [];
	}

	return answer
		.filter((type) => Type.isStringFilled(type?.id) && Type.isStringFilled(type?.name))
		.map((type) => ({ id: type.id, name: type.name }))
	;
}

/**
 * The way from the list of processes into the editor of the rules of automatic approval. The editor
 * lives in an extension of its own and the list carries none of it: the extension is asked for when the
 * editor is opened for the first time, so a page of a person who never opens it loads nothing extra, and
 * a page without the feature asks for nothing at all.
 *
 * The set of rules is not read here: the editor opens a slider of its own and reads the set of the
 * person itself, so the list has nothing of it to keep in step. The document types are the one thing
 * the list hands over: they are signed by the server, and the editor has no way of signing one.
 */
export class ApprovalRulesEntry
{
	#isEnabled: boolean;

	// The extension, asked for once. A load that failed is forgotten, so the next open asks again
	// instead of handing out the refusal of a network that has long recovered.
	#loading: ?Promise<Object> = null;

	// The document types, read once and the same way: a reading that failed is forgotten too.
	#documentTypes: ?Promise<DocumentTypeOption[]> = null;

	constructor(options: { isEnabled: boolean })
	{
		this.#isEnabled = options?.isEnabled === true;
	}

	get isEnabled(): boolean
	{
		return this.#isEnabled;
	}

	open(): Promise<void>
	{
		if (!this.#isEnabled)
		{
			return Promise.resolve();
		}

		const loading = this.#loading ?? Runtime.loadExtension(APPROVAL_RULES_EXTENSION);
		this.#loading = loading;

		const reading = this.#documentTypes ?? this.#readDocumentTypes();
		this.#documentTypes = reading;

		return Promise.all([loading, reading])
			.then(([{ ApprovalRules }, documentTypes]) => {
				ApprovalRules.open(documentTypes);
			})
			.catch((error) => {
				if (this.#loading === loading)
				{
					this.#loading = null;
				}

				console.error('Bizproc: the editor of the rules of automatic approval failed to open', error);
			})
		;
	}

	/**
	 * The document types of the list. A reading that failed leaves the editor without them rather than
	 * closed: the set is written all the same, only the fields of a type are not offered - and the next
	 * open asks anew.
	 */
	#readDocumentTypes(): Promise<DocumentTypeOption[]>
	{
		const reading = ajax
			.runComponentAction(COMPONENT_NAME, DOCUMENT_TYPES_ACTION, { mode: 'class' })
			.then((response) => readDocumentTypes(response?.data?.documentTypes))
			.catch(() => {
				if (this.#documentTypes === reading)
				{
					this.#documentTypes = null;
				}

				return [];
			})
		;

		return reading;
	}
}
