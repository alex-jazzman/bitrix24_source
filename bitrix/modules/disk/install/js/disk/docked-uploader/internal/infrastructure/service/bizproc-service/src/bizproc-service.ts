import { ajax, Type } from 'main.core';

import {
	type AutoStartParameters,
	type BizProcParameterDescriptor,
	type BizProcServiceError,
	type BizProcServiceResult,
	type BizProcTarget,
	type BizProcTemplate,
	type BizProcValidationResult,
	type GetAutoStartParametersParams,
	type ValidateParametersParams,
} from './types';

const CONTROLLER = 'disk.dockeduploader.bizproc';
const UNKNOWN_ERROR_CODE = 'DISK_DOCKED_UNKNOWN';

/**
 * The target travels as the element's own two fields, always both and always numeric: the
 * server binds them as ints and reads 0 as "not named", where it falls back to the storage
 * root. Every caller of this service names the target of the very commit it is preparing.
 */
function targetPayload(target?: BizProcTarget): { targetFolderId: number; targetFileId: number }
{
	return {
		targetFolderId: target?.targetFolderId ?? 0,
		targetFileId: target?.targetFileId ?? 0,
	};
}

function normalizeError(response: unknown): BizProcServiceError
{
	const errors = (response as { errors?: Array<{ code?: string; message?: string }> })?.errors;
	if (Type.isArrayFilled<{ code?: string; message?: string }>(errors))
	{
		const [first] = errors;

		return {
			code: Type.isStringFilled(first.code) ? first.code : UNKNOWN_ERROR_CODE,
			message: Type.isStringFilled(first.message) ? first.message : '',
		};
	}

	return { code: UNKNOWN_ERROR_CODE, message: '' };
}

function normalizeDescriptor(raw: unknown): BizProcParameterDescriptor
{
	const property = (raw ?? {}) as Record<string, unknown>;

	return {
		id: Type.isStringFilled(property.id) ? (property.id as string) : '',
		paramId: Type.isStringFilled(property.paramId) ? (property.paramId as string) : '',
		name: Type.isString(property.name) ? (property.name as string) : '',
		description: Type.isString(property.description) ? (property.description as string) : '',
		type: Type.isString(property.type) ? (property.type as string) : '',
		required: property.required === true,
		multiple: property.multiple === true,
		default: property.default ?? null,
		options: property.options ?? null,
	};
}

function normalizeTemplate(raw: unknown): BizProcTemplate
{
	const template = (raw ?? {}) as Record<string, unknown>;

	return {
		templateId: Type.isNumber(template.templateId) ? (template.templateId as number) : 0,
		name: Type.isString(template.name) ? (template.name as string) : '',
		documentModule: Type.isStringFilled(template.documentModule) ? (template.documentModule as string) : '',
		documentType: Type.isStringFilled(template.documentType) ? (template.documentType as string) : '',
		signedDocumentType: Type.isStringFilled(template.signedDocumentType)
			? (template.signedDocumentType as string)
			: '',
		parameters: Array.isArray(template.parameters) ? template.parameters.map(normalizeDescriptor) : [],
	};
}

function normalizeAutoStartParameters(data: unknown): AutoStartParameters
{
	const payload = (data ?? {}) as Partial<{ hasParameters: boolean; required: unknown[]; templates: unknown[] }>;

	return {
		hasParameters: payload.hasParameters === true,
		required: Array.isArray(payload.required)
			? payload.required.filter((id): id is string => Type.isStringFilled(id))
			: [],
		templates: Array.isArray(payload.templates) ? payload.templates.map(normalizeTemplate) : [],
	};
}

/**
 * Wrapper over the docked-uploader bizproc controller (API-03). HTTP lives only here.
 * validateParameters is a read-path server verdict on whether a workflow parameter set
 * is complete for a (storageId, scenario) pair - the client never decides validity
 * itself (updateItem hardcodes bizProcParametersAreSigned=false; validation is
 * unconditional server-side).
 *
 * Both methods carry the target of the commit they are preparing ({@see targetPayload}): the
 * server authorizes them by the write right on it, so a caller that names none is answered
 * against the storage root instead.
 */
export const BizProcService = {
	async validateParameters(params: ValidateParametersParams): Promise<BizProcServiceResult<BizProcValidationResult>>
	{
		try
		{
			const response = await ajax.runAction(`${CONTROLLER}.validateParameters`, {
				data: {
					storageId: params.storageId,
					scenario: params.scenario,
					parameters: params.parameters ?? {},
					required: params.required ?? [],
					...targetPayload(params.target),
				},
			});
			const data = response.data as Partial<BizProcValidationResult> | null;

			return [null, {
				valid: data?.valid === true,
				storageId: Type.isNumber(data?.storageId) ? (data.storageId as number) : params.storageId,
				scenario: Type.isStringFilled(data?.scenario) ? (data.scenario as string) : params.scenario,
				errors: Array.isArray(data?.errors) ? data.errors : [],
			}];
		}
		catch (response)
		{
			return [normalizeError(response), null];
		}
	},

	/**
	 * Returns the autostart BizProc parameter descriptors for the (storageId, scenario)
	 * pair (API-05), so the widget's own drawer knows what to collect before the deferred
	 * commit. Read-path. hasParameters=false (a disabled/absent BizProc or no parameterized
	 * template) is a normal empty answer, not an error - the commit then runs without a drawer.
	 */
	async getAutoStartParameters(
		params: GetAutoStartParametersParams,
	): Promise<BizProcServiceResult<AutoStartParameters>>
	{
		try
		{
			const response = await ajax.runAction(`${CONTROLLER}.getAutoStartParameters`, {
				data: {
					storageId: params.storageId,
					scenario: params.scenario,
					...targetPayload(params.target),
				},
			});

			return [null, normalizeAutoStartParameters(response.data)];
		}
		catch (response)
		{
			return [normalizeError(response), null];
		}
	},
};
