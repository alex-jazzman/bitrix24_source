import { Loc } from 'main.core';

import { RightsPopupMode } from '../../const/rights-popup';
import { mapGrantedLevels, mapRightsToMembers, mapTasksToLevels } from '../../infrastructure/service/rights/mappers';
import { rightsService } from '../../infrastructure/service/rights/rights';
import {
	type ObjectRightsDto,
	type RightsByAccessCodeDto,
	type RightsTasksDto,
	type StorageRightsDto,
} from '../../infrastructure/service/rights/types';
import { type RightsLevel, type RightsMember, type RightsSnapshot } from '../../model/rights/types';

export type RightsPopupClosedResult = {
	isExtendedRightsChanged: boolean,
};

export type RightsPopupParams =
	| {
		mode: typeof RightsPopupMode.Storage,
		storageId: number,
		isBitrix24: boolean,
		// called once the window is gone and its saves are answered
		onClosed?: (result: RightsPopupClosedResult) => void,
	}
	| {
		mode: typeof RightsPopupMode.Object,
		storageId: number,
		objectId: number,
		objectName: string,
		isFolder: boolean,
		isBitrix24: boolean,
	};

export type LoadRightsResult =
	| { isLoaded: true, snapshot: RightsSnapshot }
	| { isLoaded: false, errorMessage: string };

/**
 * A `denied` response and a transport failure may carry no text at all,
 * so every unsuccessful status keeps its own phrase to fall back on.
 */
const FallbackPhrase = Object.freeze({
	denied: 'JS_DISK_RIGHTS_POPUP_ERROR_ACCESS_DENIED',
	error: 'JS_DISK_RIGHTS_POPUP_ERROR_LOAD',
});

function getTitle(name: string): string
{
	return Loc.getMessage('JS_DISK_RIGHTS_POPUP_TITLE', { '#OBJECT#': name }) ?? '';
}

function toErrorMessage(status: 'error' | 'denied', errorMessage: string): string
{
	if (errorMessage !== '')
	{
		return errorMessage;
	}

	return Loc.getMessage(FallbackPhrase[status]) ?? '';
}

/**
 * The levels the server offers, followed by the ones of the granted rights it no longer offers.
 */
function getLevels(tasks: RightsTasksDto, rights: RightsByAccessCodeDto): RightsLevel[]
{
	const assignable = mapTasksToLevels(tasks);

	return [...assignable, ...mapGrantedLevels(rights, assignable)];
}

function toStorageSnapshot(data: StorageRightsDto, isBitrix24: boolean): RightsSnapshot
{
	return {
		mode: RightsPopupMode.Storage,
		title: getTitle(data.storage.name),
		objectName: data.storage.name,
		isFolder: false,
		levels: getLevels(data.tasks, data.rights),
		members: mapRightsToMembers(data.rights, data.accessCodeNames, isBitrix24),
		showExtendedRights: Boolean(data.showExtendedRights),
		systemFolderNames: data.systemFolders?.show ? [...data.systemFolders.names] : [],
	};
}

/**
 * The legacy popup of an object never locked a row, so the read-only flag counts for the storage only.
 * The success message names the object as the caller knows it, the title takes the name from the server.
 */
function toObjectSnapshot(
	data: ObjectRightsDto,
	params: Extract<RightsPopupParams, { mode: typeof RightsPopupMode.Object }>,
): RightsSnapshot
{
	const members = mapRightsToMembers(data.rights, data.accessCodeNames, params.isBitrix24)
		.map((member: RightsMember): RightsMember => ({ ...member, isReadOnly: false }));

	return {
		mode: RightsPopupMode.Object,
		title: getTitle(data.object.name),
		objectName: params.objectName,
		isFolder: params.isFolder,
		levels: getLevels(data.tasks, data.rights),
		members,
		showExtendedRights: false,
		systemFolderNames: [],
	};
}

export async function loadRights(params: RightsPopupParams): Promise<LoadRightsResult>
{
	if (params.mode === RightsPopupMode.Storage)
	{
		const result = await rightsService.loadStorage(params.storageId);

		if (result.status === 'success')
		{
			return { isLoaded: true, snapshot: toStorageSnapshot(result.data, params.isBitrix24) };
		}

		return { isLoaded: false, errorMessage: toErrorMessage(result.status, result.errorMessage) };
	}

	const result = await rightsService.loadObject(params.objectId, params.storageId);

	if (result.status === 'success')
	{
		return { isLoaded: true, snapshot: toObjectSnapshot(result.data, params) };
	}

	return { isLoaded: false, errorMessage: toErrorMessage(result.status, result.errorMessage) };
}
