import { getNoteClient, type AjaxControllerClient } from 'note.client';

/**
 * A template is a document: it is renamed, deleted and brought back from the recycle bin by the
 * actions of an article.
 */
export class TemplateDocumentService
{
	#client: AjaxControllerClient;

	constructor(client: AjaxControllerClient | null = null)
	{
		this.#client = client ?? getNoteClient();
	}

	rename(templateId: number, title: string): Promise<unknown>
	{
		return this.#client.run('note.infrastructure.DocumentController.update', {
			id: Number(templateId),
			title,
		});
	}

	remove(templateId: number): Promise<unknown>
	{
		return this.#client.run('note.infrastructure.DocumentController.delete', { id: Number(templateId) });
	}

	async restore(templateId: number): Promise<void>
	{
		const access: { recycleBinId?: number | null } = await this.#client.run(
			'note.infrastructure.DocumentController.getMyAccess',
			{ id: Number(templateId) },
		);
		const recycleBinId = Number(access?.recycleBinId ?? 0);
		if (recycleBinId <= 0)
		{
			throw new Error('note.templates: the template is not in the recycle bin');
		}

		await this.#client.run('note.infrastructure.RecycleBinController.restoreDocument', { recycleBinId });
	}
}
