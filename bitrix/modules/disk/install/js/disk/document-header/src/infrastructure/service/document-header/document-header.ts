import { ajax, Type, type AjaxError, type AjaxResponse } from 'main.core';

import { type CompositionModel } from '../../../model/composition/types';
import { type PresenceRoster } from '../../../model/presence/types';
import { mapCompositionDtoToModel, mapPresenceDtoToModel, mapRenameDto, mapUnifiedLinkRenameDto } from './mappers';
import {
	type CompositionRequest,
	type HeaderServiceError,
	type HeaderServiceResult,
	type PresenceRequest,
	type RenameDto,
	type RenameRequest,
	type UnifiedLinkRenameRequest,
} from './types';

/** Codes the service produces itself; every other code comes from the controller as is. */
export const HeaderServiceErrorCode = Object.freeze({
	Unexpected: 'UNEXPECTED',
	InvalidResponse: 'INVALID_RESPONSE',
} as const);

/** The actions of the Disk on an object named by its unified link. */
const UnifiedLinkActionPrefix = 'disk.api.unifiedlinkactions';

/**
 * The `disk.api.documentHeader` controller. A refusal is returned to the caller instead of being
 * thrown: a header that cannot be described must not take the opened object down with it.
 */
class DocumentHeaderService
{
	#actionPrefix: string = 'disk.api.documentHeader';

	async getComposition(
		documentSessionHash: string,
		unifiedLinkSignature?: string,
		shortLinkCode?: string,
	): Promise<HeaderServiceResult<CompositionModel>>
	{
		const request: CompositionRequest = {
			documentSessionHash,
			...signatureField(unifiedLinkSignature),
			...(Type.isStringFilled(shortLinkCode) ? { shortLinkCode } : {}),
		};
		const response = await this.#runAction('getComposition', request);
		if (!response.success)
		{
			return response;
		}

		const composition = mapCompositionDtoToModel(response.data);

		return composition === null ? refuseInvalidResponse() : { success: true, data: composition };
	}

	async getPresence(
		documentSessionHash: string,
		unifiedLinkSignature?: string,
	): Promise<HeaderServiceResult<PresenceRoster>>
	{
		const request: PresenceRequest = { documentSessionHash, ...signatureField(unifiedLinkSignature) };
		const response = await this.#runAction('getPresence', request);
		if (!response.success)
		{
			return response;
		}

		const roster = mapPresenceDtoToModel(response.data);

		return roster === null ? refuseInvalidResponse() : { success: true, data: roster };
	}

	async rename(documentSessionHash: string, newName: string): Promise<HeaderServiceResult<RenameDto>>
	{
		const request: RenameRequest = { documentSessionHash, newName };
		const response = await this.#runAction('rename', request);

		return mapRenameResponse(response);
	}

	/**
	 * The renaming of an opening which holds no session of a document: the object is renamed by its unified
	 * link, as the Disk renames it, so the rights of the link count as well as the rights on the object.
	 *
	 * @param newName the whole name, the extension included
	 */
	async renameByUnifiedLink(uniqueCode: string, newName: string): Promise<HeaderServiceResult<RenameDto>>
	{
		const request: UnifiedLinkRenameRequest = {
			uniqueCode,
			newName,
			autoCorrect: true,
			generateUniqueName: true,
		};
		const response = await this.#runAction('rename', request, UnifiedLinkActionPrefix);
		if (!response.success)
		{
			return response;
		}

		const renamed = mapUnifiedLinkRenameDto(response.data);

		return renamed === null ? refuseInvalidResponse() : { success: true, data: renamed };
	}

	async #runAction(
		action: string,
		data: CompositionRequest | PresenceRequest | RenameRequest | UnifiedLinkRenameRequest,
		actionPrefix: string = this.#actionPrefix,
	): Promise<HeaderServiceResult<unknown>>
	{
		try
		{
			const response = await ajax.runAction(`${actionPrefix}.${action}`, { data });

			return { success: true, data: response.data };
		}
		catch (rejection)
		{
			return { success: false, error: extractError(rejection) };
		}
	}
}

/**
 * The signature travels in the body of the request, next to the session, and the server reads it from
 * the parameters of the request by its own name. An opening which holds no unified link asks exactly
 * the way it asked before: an empty field is a different request, not an absent one.
 */
function signatureField(unifiedLinkSignature: string | undefined): { _uls?: string }
{
	return Type.isStringFilled(unifiedLinkSignature) ? { _uls: unifiedLinkSignature } : {};
}

function mapRenameResponse(response: HeaderServiceResult<unknown>): HeaderServiceResult<RenameDto>
{
	if (!response.success)
	{
		return response;
	}

	const renamed = mapRenameDto(response.data);

	return renamed === null ? refuseInvalidResponse() : { success: true, data: renamed };
}

function refuseInvalidResponse(): HeaderServiceResult<never>
{
	return { success: false, error: { code: HeaderServiceErrorCode.InvalidResponse, message: '' } };
}

/**
 * `ajax.runAction` rejects with the answer itself when the controller reported errors, and with
 * anything at all when the request never reached it.
 */
function extractError(rejection: unknown): HeaderServiceError
{
	const errors = Type.isPlainObject(rejection)
		? (rejection as AjaxResponse<unknown>).errors
		: null
	;

	if (!Type.isArrayFilled(errors))
	{
		return { code: HeaderServiceErrorCode.Unexpected, message: '' };
	}

	const [error] = errors as AjaxError[];

	return {
		code: Type.isNil(error.code) || error.code === '' ? HeaderServiceErrorCode.Unexpected : String(error.code),
		message: Type.isString(error.message) ? error.message : '',
	};
}

export const documentHeaderService: DocumentHeaderService = new DocumentHeaderService();
