import { RecentType, RestMethod, type RecentTypeItem } from 'im.v2.const';
import { BaseRecentService, type BaseRecentQueryParams } from 'im.v2.provider.service.recent';

// Tail loader for the system "Applications" folder - of its regular list and of its unread filter alike.
// The folder holds exactly one recent section, so the pages are written and read by the common path of the base class.
export class VibecodeAppRecentService extends BaseRecentService
{
	getRestMethodName(firstPage: boolean): string
	{
		return RestMethod.imV2FolderRecentTail;
	}

	getQueryParams(firstPage: boolean = false): BaseRecentQueryParams
	{
		return {
			folderId: this.getFolderId(),
			limit: this.getItemsPerPage(),
			filter: this.getRequestFilter(firstPage),
		};
	}

	getRecentType(): RecentTypeItem
	{
		return RecentType.vibecodeApp;
	}
}
