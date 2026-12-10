import { RecentType, RestMethod, type RecentTypeItem } from 'im.v2.const';
import { BaseRecentService, type BaseRecentQueryParams } from 'im.v2.provider.service.recent';

// Tail loader of the Collabs tab. Both of its consumers - the plain list and the unread one - belong
// to the folder of the tab, so the folder tail is the normal path here. A run without a folder is the
// fallback of an unresolved folder: it keeps the plain recent tail of the base class, because a folder
// request with an empty folder would fetch nothing at all.
export class CollabService extends BaseRecentService
{
	getRestMethodName(firstPage: boolean): string
	{
		if (!this.#loadsFolder())
		{
			return super.getRestMethodName(firstPage);
		}

		return RestMethod.imV2FolderRecentTail;
	}

	getQueryParams(firstPage: boolean = false): BaseRecentQueryParams
	{
		if (!this.#loadsFolder())
		{
			return super.getQueryParams(firstPage);
		}

		return {
			folderId: this.getFolderId(),
			limit: this.getItemsPerPage(),
			filter: this.getRequestFilter(firstPage),
		};
	}

	getRecentType(): RecentTypeItem
	{
		return RecentType.collab;
	}

	#loadsFolder(): boolean
	{
		return this.getFolderId() !== null;
	}
}
