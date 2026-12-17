import { defineStore } from 'ui.vue3.pinia';

import { FILE_TYPE_ALIASES } from '../../const/picker';
import { type FileTypeFilterValue } from '../../const/types';
import { type CloudCatalogue, type CloudItem, type CloudService } from '../../infrastructure/service/cloud/cloud';
import { resolveIconType } from '../../lib/icon-type/icon-type';
import { type PickerItem } from '../item/types';
import { type PickerCloudSelectionItem } from '../session/types';

export type CloudStatus = 'idle' | 'loading' | 'ready' | 'auth_required' | 'not_configured' | 'error';

export type CloudLevel = {
	path: string,
	folderId: string,
	name: string,
};

export type CloudActive = {
	serviceId: string,
	levels: CloudLevel[],
};

type CloudKey = {
	serviceId: string,
	id: string,
};

type CloudState = {
	services: CloudService[],
	connectServices: CloudService[],
	knownServices: CloudService[],
	servicesLoaded: boolean,
	active: CloudActive | null,
	status: CloudStatus,
	items: CloudItem[],
	authUrl: string | null,
	errorCode: string | null,
	selectionIds: { [key: string]: number },
	selectionKeys: { [selectionId: number]: CloudKey },
	files: { [selectionId: number]: PickerCloudSelectionItem },
	lastSelectionId: number,
};

function initialState(): CloudState
{
	return {
		services: [],
		connectServices: [],
		knownServices: [],
		servicesLoaded: false,
		active: null,
		status: 'idle',
		items: [],
		authUrl: null,
		errorCode: null,
		selectionIds: {},
		selectionKeys: {},
		files: {},
		lastSelectionId: 0,
	};
}

// The pair is encoded as JSON so that no separator inside a handler id can make two
// different files share one key.
function keyOf(serviceId: string, id: string): string
{
	return JSON.stringify([serviceId, id]);
}

function fileTypeOf(item: CloudItem): FileTypeFilterValue | null
{
	if (item.isFolder || item.fileType === null || !FILE_TYPE_ALIASES.includes(item.fileType))
	{
		return null;
	}

	return item.fileType as FileTypeFilterValue;
}

function toSelectionItem(serviceId: string, item: CloudItem): PickerCloudSelectionItem
{
	return {
		serviceId,
		id: item.id,
		name: item.name,
		size: item.size ?? 0,
		extension: item.extension === null ? null : item.extension.toLowerCase(),
	};
}

function mapPickerItem(item: CloudItem, selectionId: number, sourceTitle: string): PickerItem
{
	const fileType = fileTypeOf(item);

	return {
		objectId: selectionId,
		isFolder: item.isFolder,
		name: item.name,
		extension: item.extension,
		size: item.size,
		updateTime: item.updateTime,
		createTime: null,
		recentTime: null,
		selectable: !item.isFolder && item.selectable,
		fileType,
		iconType: resolveIconType({ isFolder: item.isFolder, extension: item.extension, fileType }),
		previewUrl: null,
		previewable: false,
		sourceTitle,
		sourceId: 0,
	};
}

export function isCloudSelectionId(selectionId: number): boolean
{
	return selectionId < 0;
}

// State of the external drive branch of the picker. A file of a drive is picked through
// the ordinary selection store under a negative selection id: Disk object ids start at
// one, so the two kinds never share a key and neither the selection store nor the toggle
// feature has to know about drives. Drive files never reach the Disk item store or the
// recent snapshot. The store never touches the network.
export const useCloudStore = defineStore('diskPickerCloud', {
	state: (): CloudState => initialState(),
	getters: {
		// A drive can be opened before it is connected, so its name may live in any of the lists.
		serviceTitle(): (serviceId: string) => string
		{
			return (serviceId: string): string => {
				const service = [...this.services, ...this.connectServices, ...this.knownServices]
					.find((candidate) => candidate.serviceId === serviceId);

				return service?.title ?? '';
			};
		},
		activeService(): CloudService | null
		{
			const serviceId = this.active?.serviceId ?? null;
			if (serviceId === null)
			{
				return null;
			}

			const title = this.serviceTitle(serviceId);

			return title === '' ? null : { serviceId, title };
		},
		// Describes a file of the shown level of the active drive for the side panel. A pure
		// read: an id that is not registered yet is not given one.
		fileBySelectionId(): (selectionId: number) => PickerItem | null
		{
			return (selectionId: number): PickerItem | null => {
				const serviceId = this.active?.serviceId ?? null;
				const key = this.selectionKeys[selectionId];
				if (serviceId === null || key === undefined || key.serviceId !== serviceId)
				{
					return null;
				}

				const item = this.items.find((row) => row.id === key.id && !row.isFolder);
				if (item === undefined)
				{
					return null;
				}

				return mapPickerItem(item, selectionId, this.activeService?.title ?? '');
			};
		},
	},
	actions: {
		// Stable for the whole session: the same file of the same drive always gets the
		// same id, so a pick survives leaving the folder and coming back.
		selectionIdFor(serviceId: string, id: string): number
		{
			const key = keyOf(serviceId, id);
			const known = this.selectionIds[key];
			if (known !== undefined)
			{
				return known;
			}

			const selectionId = this.lastSelectionId - 1;
			this.lastSelectionId = selectionId;
			// Keys are added in place: a level registers every row, and copying the maps per row
			// would cost the square of the number of files seen in the session.
			this.selectionIds[key] = selectionId;
			this.selectionKeys[selectionId] = { serviceId, id };

			return selectionId;
		},
		// Maps a listing row of the active drive to the shared row shape. Whether a file
		// can be picked is decided by the listing (allowed types are applied there); the
		// standard viewer never opens a drive file.
		toPickerItem(item: CloudItem, serviceId: string | null = null): PickerItem
		{
			const owner = serviceId ?? this.active?.serviceId ?? null;
			if (owner === null)
			{
				throw new Error('DiskPicker: no active external drive');
			}

			const selectionId = this.selectionIdFor(owner, item.id);
			if (!item.isFolder)
			{
				this.files[selectionId] = toSelectionItem(owner, item);
			}

			return mapPickerItem(item, selectionId, this.serviceTitle(owner));
		},
		rememberSelected(selectionId: number, item: CloudItem): void
		{
			const key = this.selectionKeys[selectionId];
			if (key === undefined || key.id !== item.id || item.isFolder)
			{
				return;
			}

			this.files[selectionId] = toSelectionItem(key.serviceId, item);
		},
		selectedFile(selectionId: number): PickerCloudSelectionItem | null
		{
			return this.files[selectionId] ?? null;
		},
		setServices(services: CloudService[]): void
		{
			this.services = [...services];
			this.servicesLoaded = true;
		},
		setCatalogue(catalogue: CloudCatalogue): void
		{
			this.services = [...catalogue.sources];
			this.connectServices = [...catalogue.connectable];
			this.knownServices = [...catalogue.allServices];
			this.servicesLoaded = true;
		},
		setActive(active: CloudActive | null): void
		{
			this.active = active === null ? null : { serviceId: active.serviceId, levels: [...active.levels] };
		},
		setLoading(): void
		{
			this.status = 'loading';
			this.authUrl = null;
			this.errorCode = null;
		},
		setItems(items: CloudItem[]): void
		{
			this.items = [...items];
			this.status = 'ready';
			this.authUrl = null;
			this.errorCode = null;
		},
		setAuthRequired(authUrl: string | null): void
		{
			this.items = [];
			this.status = 'auth_required';
			this.authUrl = authUrl;
			this.errorCode = null;
		},
		setNotConfigured(): void
		{
			this.items = [];
			this.status = 'not_configured';
			this.authUrl = null;
			this.errorCode = null;
		},
		setError(code: string): void
		{
			this.items = [];
			this.status = 'error';
			this.authUrl = null;
			this.errorCode = code;
		},
		// Called when the picker closes: selection ids are scoped to one opening.
		reset(): void
		{
			this.$reset();
		},
	},
});
