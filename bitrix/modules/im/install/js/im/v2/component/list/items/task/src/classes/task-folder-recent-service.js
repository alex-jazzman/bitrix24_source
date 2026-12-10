import { RestMethod } from 'im.v2.const';
import { TaskRecentService, type BaseRecentQueryParams } from 'im.v2.provider.service.recent';

// Tail loader of the Tasks tab, used only where the folder of the tab has been resolved: pins are
// kept per folder, and the folder set arrives with the folder tail. The shared TaskRecentService is
// left alone on purpose - the nested task sections of a project have no folder, and a folder request
// with an empty folder is exactly what they must not make.
export class TaskFolderRecentService extends TaskRecentService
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
