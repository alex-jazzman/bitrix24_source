import { getNoteClient } from 'note.client';
import {
	normalizeCheckConnectionResponse,
	normalizeCheckOverlapResponse,
	normalizeGetCollectionsResponse,
	normalizeGetDocumentTreeResponse,
	normalizeStartResponse,
	normalizeGetStatusResponse,
	normalizeGetConvertedCollectionsResponse,
} from './import-normalizer';
import type {
	CheckConnectionRequest,
	CheckConnectionResponse,
	CheckOverlapResponse,
	GetCollectionsRequest,
	GetCollectionsResponse,
	GetDocumentTreeRequest,
	GetDocumentTreeResponse,
	StartRequest,
	StartResponse,
	GetStatusRequest,
	GetStatusResponse,
	CancelRequest,
	GetConvertedCollectionsRequest,
	GetConvertedCollectionsResponse,
} from '../type';

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

export class ImportApi
{
	#controller: string;

	// The wizard builds the api itself, so the client comes from the module point of note.client.
	#client: ApiClient = getNoteClient();

	constructor(controller: string = 'note.infrastructure.ImportController')
	{
		this.#controller = controller;
	}

	async getActiveSession(): Promise<Object>
	{
		return this.#call('getActiveSession', {});
	}

	async checkOverlap(payload: Object): Promise<CheckOverlapResponse>
	{
		const response = await this.#call('checkOverlap', payload);

		return normalizeCheckOverlapResponse(response);
	}

	async checkConnection(payload: CheckConnectionRequest): Promise<CheckConnectionResponse>
	{
		const response = await this.#call('checkConnection', payload);

		return normalizeCheckConnectionResponse(response);
	}

	async getCollections(payload: GetCollectionsRequest): Promise<GetCollectionsResponse>
	{
		const response = await this.#call('getCollections', payload);

		return normalizeGetCollectionsResponse(response);
	}

	async getDocumentTree(payload: GetDocumentTreeRequest): Promise<GetDocumentTreeResponse>
	{
		const response = await this.#call('getDocumentTree', payload);

		return normalizeGetDocumentTreeResponse(response);
	}

	async start(payload: StartRequest): Promise<StartResponse>
	{
		const response = await this.#call('start', payload);

		return normalizeStartResponse(response);
	}

	async getStatus(payload: GetStatusRequest): Promise<GetStatusResponse>
	{
		const response = await this.#call('getStatus', payload);

		return normalizeGetStatusResponse(response);
	}

	async cancel(payload: CancelRequest): Promise<boolean>
	{
		const response = await this.#call('cancel', payload);

		return response === true;
	}

	async acknowledgeFinish(payload: { sessionId: number }): Promise<boolean>
	{
		const response = await this.#call('acknowledgeFinish', payload);

		return response === true;
	}

	async getConvertedCollections(payload: GetConvertedCollectionsRequest): Promise<GetConvertedCollectionsResponse>
	{
		const response = await this.#call('getConvertedCollections', payload);

		return normalizeGetConvertedCollectionsResponse(response);
	}

	// The client takes the action name whole, so the controller name is glued here, where it is known.
	#call(action: string, data: Object): Promise<mixed>
	{
		return this.#client.run(`${this.#controller}.${action}`, data);
	}
}
