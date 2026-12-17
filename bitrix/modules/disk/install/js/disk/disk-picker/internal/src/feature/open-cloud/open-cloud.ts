import { CLOUD_STAGE, ErrorCode } from '../../const/picker';
import {
	CloudRequestError,
	getCloudSources,
	listCloudFolder,
	type CloudCatalogue,
	type CloudItem,
} from '../../infrastructure/service/cloud/cloud';
import { pickerErrorCode } from '../../infrastructure/service/file-picker/file-picker';
import { type CloudLevel, useCloudStore } from '../../model/cloud/cloud';
import { useItemStore } from '../../model/item/item';
import { useSelectionStore } from '../../model/selection/selection';
import { useSessionStore } from '../../model/session/session';
import { type PickerFeed } from '../../model/session/types';
import { releaseNavigationHold } from '../open-folder/open-folder';

const CLOUD_FEED: PickerFeed = { stageType: CLOUD_STAGE, storageId: null, folderId: null };
const ROOT_PATH = '/';
const ROOT_FOLDER_ID = '';

function isCloudFeed(): boolean
{
	return useSessionStore().stageType === CLOUD_STAGE;
}

// The level below is addressed both ways, as the old dialog did: drives addressed by path
// read `path`, the others read the folder id.
function childPath(parentPath: string, name: string): string
{
	return `${parentPath.replace(/\/+$/, '')}/${name}`;
}

// Loads the last level of the active drive. The token is the session one: any later
// navigation, of a drive or of Disk, makes this answer stale.
async function loadActiveLevel(): Promise<void>
{
	const session = useSessionStore();
	const cloud = useCloudStore();
	const active = cloud.active;
	if (active === null || active.levels.length === 0 || !session.isSessionActive())
	{
		return;
	}

	const serviceId = active.serviceId;
	const level = active.levels[active.levels.length - 1];
	const token = session.nextRequestToken();
	cloud.setLoading();

	try
	{
		const items = await listCloudFolder({
			serviceId,
			path: level.path,
			folderId: level.folderId,
			allowedFileTypes: session.constraints.allowedFileTypes,
		});
		if (!session.isCurrentRequest(token))
		{
			return;
		}

		// Every row gets its selection id and pickable file here, once per answer, so that
		// rendering only reads them.
		items.forEach((item) => cloud.toPickerItem(item, serviceId));
		cloud.setItems(items);
	}
	catch (error)
	{
		if (!session.isCurrentRequest(token))
		{
			return;
		}

		if (error instanceof CloudRequestError && error.code === ErrorCode.AuthRequired)
		{
			cloud.setAuthRequired(error.authUrl);

			return;
		}

		if (error instanceof CloudRequestError && error.code === ErrorCode.ServiceNotConfigured)
		{
			cloud.setNotConfigured();

			return;
		}

		cloud.setError(pickerErrorCode(error));
	}
}

function openLevels(serviceId: string, levels: CloudLevel[]): Promise<void>
{
	useCloudStore().setActive({ serviceId, levels });

	return loadActiveLevel();
}

async function requestCatalogue(onFailure: CloudCatalogue | null): Promise<void>
{
	const session = useSessionStore();
	if (!session.isSessionActive())
	{
		return;
	}

	const catalogue = await getCloudSources().catch(() => onFailure);
	if (catalogue !== null && session.isSessionActive())
	{
		useCloudStore().setCatalogue(catalogue);
	}
}

// A failure only costs the sidebar group: without services it is not shown.
export function loadCloudSources(): Promise<void>
{
	return requestCatalogue({ sources: [], connectable: [], allServices: [] });
}

// Re-reads the catalogue of an opened picker: a failure leaves the shown list as it was.
export function refreshCloudSources(): Promise<void>
{
	return requestCatalogue(null);
}

// Switches the main feed to the root of a drive. Like any feed change it drops the visible
// list, the active row and the FIND of the standard filter; the picked set survives.
export function openCloudService(serviceId: string): Promise<void>
{
	const session = useSessionStore();
	if (!session.isSessionActive())
	{
		return Promise.resolve();
	}

	releaseNavigationHold();
	session.setFeed(CLOUD_FEED);
	useSelectionStore().setActive(null);
	session.callbacks.suppressFilterFind();
	session.setFilterFind('');
	session.resetSearchQuery();
	useItemStore().clear();
	session.setBreadcrumbs([]);
	session.setHasMore(false);
	session.clearContentError();
	session.setEmptyReason(null);
	session.setLoading(false);
	session.markInitialized();

	const title = useCloudStore().serviceTitle(serviceId);

	return openLevels(serviceId, [{ path: ROOT_PATH, folderId: ROOT_FOLDER_ID, name: title }]);
}

export function openCloudFolder(item: CloudItem): Promise<void>
{
	const active = useCloudStore().active;
	if (!isCloudFeed() || active === null || active.levels.length === 0 || !item.isFolder)
	{
		return Promise.resolve();
	}

	const parent = active.levels[active.levels.length - 1];

	return openLevels(active.serviceId, [
		...active.levels,
		{ path: childPath(parent.path, item.name), folderId: item.id, name: item.name },
	]);
}

// A breadcrumb step back to an ancestor level; the current level is not reopened.
export function openCloudLevel(index: number): Promise<void>
{
	const active = useCloudStore().active;
	if (!isCloudFeed() || active === null || index < 0 || index >= active.levels.length - 1)
	{
		return Promise.resolve();
	}

	return openLevels(active.serviceId, active.levels.slice(0, index + 1));
}

// Reloads the current level: the retry after an error and the return from a sign-in.
export function reloadCloudLevel(): Promise<void>
{
	if (!isCloudFeed())
	{
		return Promise.resolve();
	}

	return loadActiveLevel();
}
