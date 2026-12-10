import { ajax } from 'main.core';
import {
	type KnowledgeBase,
	type KnowledgeBaseModifyResult,
	type KnowledgeBaseUid,
	type NoteKnowledgeBaseModifyResult,
} from './types';

const post = async (action: string, data: Object): Promise<?Array> => {
	const response = await ajax.runAction(`bizproc.v2.Integration.Rag.${action}`, {
		method: 'POST',
		json: data || {},
	});

	if (response.status === 'success')
	{
		return response.data;
	}

	return null;
};

/**
 * Every action names the agent the base belongs to: a uid alone answers for nothing on the server,
 * the right to a base is the right to its agent.
 */
export class KnowledgeBaseApi
{
	static create(
		templateId: number,
		name: string,
		description: string,
		fileIds: Array<string>,
	): Promise<KnowledgeBaseModifyResult>
	{
		return post('KnowledgeBase.create', { templateId, name, description, fileIds });
	}

	static update(
		uid: KnowledgeBaseUid,
		templateId: number,
		name: string,
		description: string,
		fileIds: Array<string | number>,
	): Promise<KnowledgeBaseModifyResult>
	{
		return post('KnowledgeBase.update', { uid, templateId, name, description, fileIds });
	}

	static get(uid: KnowledgeBaseUid, templateId: number): Promise<KnowledgeBase>
	{
		return post('KnowledgeBase.get', { uid, templateId });
	}

	static createFromNote(collectionId: number, templateId: number): Promise<NoteKnowledgeBaseModifyResult>
	{
		return post('KnowledgeBase.createFromNote', { collectionId, templateId });
	}
}
