import { getNoteClient, type AjaxControllerClient } from 'note.client';

import {
	type CreatedFromTemplateDto,
	type CreatedTemplateDto,
	type PreparedApplyDto,
	type SaveTemplatePayload,
	type SaveTemplateResult,
	type TemplateItemDto,
	type TemplateListCursor,
	type TemplateListDto,
	type TemplateListScope,
	type TemplateSnapshot,
	type TemplateVisibilityDto,
} from './types';

const CONTROLLER = 'note.infrastructure.TemplateController';

function uniqueIds(ids: number[]): number[]
{
	const valid = ids
		.map((id: number): number => Number(id))
		.filter((id: number): boolean => Number.isInteger(id) && id > 0)
	;

	return [...new Set(valid)].sort((left: number, right: number): number => left - right);
}

// The attachment sets go as one JSON string, as for a duplicate: an urlencoded body of hundreds of keys
// is cut by max_input_vars.
function assetsOf(snapshot: { fileIds: number[], diskObjectIds: number[] }): string
{
	return JSON.stringify({
		fileIds: uniqueIds(snapshot.fileIds),
		diskObjectIds: uniqueIds(snapshot.diskObjectIds),
	});
}

/**
 * Thin calls of TemplateController. A refusal comes back as the NoteRequestError of the client,
 * untouched: its code is what the caller words the message by.
 */
export class TemplateService
{
	#client: AjaxControllerClient;

	constructor(client: AjaxControllerClient | null = null)
	{
		this.#client = client ?? getNoteClient();
	}

	// A page of the tab, or of the templates of the tab the query finds; the cursor of the page before
	// asks for the one after it.
	list(
		scope: TemplateListScope,
		query: string = '',
		cursor: TemplateListCursor | null = null,
	): Promise<TemplateListDto>
	{
		const data: Record<string, unknown> = { scope };
		const search = String(query ?? '').trim();
		if (search !== '')
		{
			data.query = search;
		}

		if (cursor !== null)
		{
			data.cursor = { updatedAt: String(cursor.updatedAt), id: Number(cursor.id) };
		}

		return this.#client.run(`${CONTROLLER}.list`, data);
	}

	// The template as an item of the lists, or null when the person does not see it there.
	async get(templateId: number): Promise<TemplateItemDto | null>
	{
		const answer: { template?: TemplateItemDto | null } | null = await this.#client.run(`${CONTROLLER}.get`, {
			templateId: Number(templateId),
		});

		return answer?.template ?? null;
	}

	save(payload: SaveTemplatePayload): Promise<SaveTemplateResult>
	{
		return this.#client.run(`${CONTROLLER}.save`, {
			sourceDocumentId: Number(payload.sourceDocumentId),
			markdown: payload.markdown,
			assets: assetsOf(payload),
			snapshotMode: payload.snapshotMode,
		});
	}

	create(): Promise<CreatedTemplateDto>
	{
		return this.#client.run(`${CONTROLLER}.create`, {});
	}

	setVisibility(templateId: number, isPublic: boolean): Promise<TemplateVisibilityDto>
	{
		return this.#client.run(`${CONTROLLER}.setVisibility`, {
			templateId: Number(templateId),
			isPublic: isPublic ? 1 : 0,
		});
	}

	undoSave(templateId: number): Promise<unknown>
	{
		return this.#client.run(`${CONTROLLER}.undoSave`, { templateId: Number(templateId) });
	}

	/**
	 * Without a snapshot the server takes the stored text, and refuses it while that text is behind the
	 * edits of the template.
	 */
	prepareApply(
		templateId: number,
		targetDocumentId: number,
		snapshot: TemplateSnapshot | null = null,
	): Promise<PreparedApplyDto>
	{
		const data: Record<string, unknown> = {
			templateId: Number(templateId),
			targetDocumentId: Number(targetDocumentId),
		};
		if (snapshot !== null)
		{
			data.markdown = snapshot.markdown;
			data.assets = assetsOf(snapshot);
			data.snapshotMode = snapshot.snapshotMode;
		}

		return this.#client.run(`${CONTROLLER}.prepareApply`, data);
	}

	/**
	 * An article under the parent (the root of the base without one), made by the server with the name, the
	 * icon and the text of the template, so it opens ready. The snapshot is taken as for prepareApply.
	 */
	createDocument(
		templateId: number,
		collectionId: number,
		parentId: number | null,
		snapshot: TemplateSnapshot | null = null,
	): Promise<CreatedFromTemplateDto>
	{
		const parent = Number(parentId ?? 0);
		const data: Record<string, unknown> = {
			templateId: Number(templateId),
			collectionId: Number(collectionId),
			parentId: parent > 0 ? parent : null,
		};
		if (snapshot !== null)
		{
			data.markdown = snapshot.markdown;
			data.assets = assetsOf(snapshot);
			data.snapshotMode = snapshot.snapshotMode;
		}

		return this.#client.run(`${CONTROLLER}.createDocument`, data);
	}
}
