import { ajax as Ajax, Loc, Type } from 'main.core';

import { type DocumentState } from '../../../model/page-state/types';
import {
	createNetworkError,
	mapDocumentStateDtoToModel,
	mapErrorResponseToModel,
	mapReadinessDtoToModel,
	mapRevisionDtoToModel,
	mapSessionStateDtoToModel,
	mapTargetToDto,
} from './mappers';
import {
	type AcquireResponseDto,
	type EditTarget,
	type PreviewData,
	type PreviewResponseDto,
	type ReadinessModel,
	type ReleaseResponseDto,
	type SavedRevisionModel,
	type SaveResponseDto,
	type ServiceResult,
	type SessionStateModel,
} from './types';

export type AcquireData = {
	state: SessionStateModel,
	contentBase64: string,
	// the session id after the guest has been logged in; null - the current one stays
	sessid: string | null,
};

export type HeartbeatData = {
	state: SessionStateModel,
};

export type SaveData = {
	state: SessionStateModel,
	revision: SavedRevisionModel,
};

export type WatchTarget = {
	fileId: number,
	uniqueCode: string | null,
};

export type WatchData = {
	watching: boolean,
};

export type ReleaseData = {
	released: boolean,
	document: DocumentState,
	// the newest revision of the file; null - the page keeps its own address (a public link)
	contentUrl: string | null,
};

const ActionPrefix = 'disk.markdownEditor.';
const ReleaseBeaconUrl = '/bitrix/services/main/ajax.php?action=disk.markdownEditor.release';

/**
 * API-01 client: the actions of the editing session of a Markdown file. Never rejects: every way an
 * action fails ends in `{success: false, error}`; no answer or an empty one is the `network` code.
 */
export const markdownEditorService = Object.freeze({
	async acquire(target: EditTarget): Promise<ServiceResult<AcquireData>>
	{
		return runAction('acquire', mapTargetToDto(target), (data: AcquireResponseDto): AcquireData | null => {
			const state = mapSessionStateDtoToModel(data.state);
			if (state === null || !Type.isString(data.contentBase64))
			{
				return null;
			}

			const sessid = Type.isStringFilled(data.sessid) ? data.sessid : null;
			if (sessid !== null)
			{
				// Q1: a guest gets the session of the editor user; the next calls and the beacon must carry it.
				Loc.setMessage('bitrix_sessid', sessid);
			}

			return { state, contentBase64: data.contentBase64, sessid };
		});
	},

	async heartbeat(target: EditTarget, sessionHash: string, idleSeconds: number): Promise<ServiceResult<HeartbeatData>>
	{
		const payload = { ...mapTargetToDto(target), sessionHash, idleSeconds };

		return runAction('heartbeat', payload, (data: { state?: unknown }): HeartbeatData | null => {
			const state = mapSessionStateDtoToModel(data.state);

			return state === null ? null : { state };
		});
	},

	async save(
		target: EditTarget,
		sessionHash: string,
		baseVersion: number,
		contentBase64: string,
	): Promise<ServiceResult<SaveData>>
	{
		const payload = { ...mapTargetToDto(target), sessionHash, baseVersion, contentBase64 };

		return runAction('save', payload, (data: SaveResponseDto): SaveData | null => {
			const state = mapSessionStateDtoToModel(data.state);
			const revision = mapRevisionDtoToModel(data.revision);

			return state === null || revision === null ? null : { state, revision };
		});
	},

	async release(target: EditTarget, sessionHash: string): Promise<ServiceResult<ReleaseData>>
	{
		const payload = { ...mapTargetToDto(target), sessionHash };

		return runAction('release', payload, (data: ReleaseResponseDto): ReleaseData | null => {
			if (!Type.isPlainObject(data.document))
			{
				return null;
			}

			return {
				released: data.released === true,
				document: mapDocumentStateDtoToModel(data.document),
				contentUrl: Type.isStringFilled(data.contentUrl) ? data.contentUrl : null,
			};
		});
	},

	/** Read-only: whether the file may be edited now, asked by a page waiting for it to be let go of. */
	async checkReadiness(target: EditTarget): Promise<ServiceResult<ReadinessModel>>
	{
		return runAction('checkReadiness', mapTargetToDto(target), mapReadinessDtoToModel);
	},

	/** API-PREVIEW: the render of the unsaved text; needs no editing session (AC-013: a guest of a link too). */
	async preview(target: EditTarget, contentBase64: string): Promise<ServiceResult<PreviewData>>
	{
		const payload = { ...mapTargetToDto(target), contentBase64 };

		return runAction('preview', payload, (data: PreviewResponseDto): PreviewData | null => {
			if (!Type.isString(data.html))
			{
				return null;
			}

			const diagrams = Type.isArray(data.diagrams)
				? data.diagrams.filter((source: unknown): boolean => Type.isString(source)) as string[]
				: [];

			return { html: data.html, diagrams };
		});
	},

	/** The release of a closing page: the form of AC-030 the server takes without JSON. */
	sendReleaseBeacon(target: EditTarget, sessionHash: string): boolean
	{
		if (!Type.isFunction(globalThis.navigator?.sendBeacon))
		{
			return false;
		}

		const form = new FormData();
		form.append('sessid', Loc.getMessage('bitrix_sessid') ?? '');
		Object.entries(mapTargetToDto(target)).forEach(([name, value]) => {
			form.append(name, String(value));
		});
		form.append('sessionHash', sessionHash);

		try
		{
			return navigator.sendBeacon(ReleaseBeaconUrl, form);
		}
		catch
		{
			return false;
		}
	},

	/**
	 * PULL-01: renews the subscription to the tag of the object; the server checks the right to read the file
	 * and answers whether the viewer is still watched.
	 */
	async watch(target: WatchTarget): Promise<ServiceResult<WatchData>>
	{
		const payload = { fileId: target.fileId, uniqueCode: target.uniqueCode };

		return runAction('watch', payload, (data: { watching?: unknown }): WatchData | null => {
			return Type.isBoolean(data.watching) ? { watching: data.watching } : null;
		});
	},
});

async function runAction<Dto, Data>(
	name: string,
	data: Record<string, unknown>,
	map: (dto: Dto) => Data | null,
): Promise<ServiceResult<Data>>
{
	let response: unknown = null;
	try
	{
		response = await Ajax.runAction(`${ActionPrefix}${name}`, { data });
	}
	catch (failure)
	{
		return { success: false, error: mapErrorResponseToModel(failure) };
	}

	const dto = Type.isPlainObject(response) ? (response as Record<string, unknown>).data : null;
	const mapped = Type.isPlainObject(dto) ? map(dto as Dto) : null;
	if (mapped === null)
	{
		return { success: false, error: createNetworkError() };
	}

	return { success: true, data: mapped };
}
