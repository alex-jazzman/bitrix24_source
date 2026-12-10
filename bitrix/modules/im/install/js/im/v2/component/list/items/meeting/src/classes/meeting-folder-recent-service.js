import { RestMethod } from 'im.v2.const';
import { CalendarRecentService, type BaseRecentQueryParams } from 'im.v2.provider.service.recent';

// Tail loader of the Meetings tab once its folder is resolved: pins are kept per folder, and the
// folder set arrives with the folder tail only.
export class MeetingFolderRecentService extends CalendarRecentService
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
}
