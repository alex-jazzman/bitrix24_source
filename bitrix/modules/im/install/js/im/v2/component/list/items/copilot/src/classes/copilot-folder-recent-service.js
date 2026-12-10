import { RestMethod } from 'im.v2.const';
import { CopilotRecentV2Service, type BaseRecentQueryParams } from 'im.v2.provider.service.recent';

// Tail loader of the Copilot tab, used only where the folder of the tab has been resolved: pins are
// kept per folder, and the folder set arrives with the folder tail. The shared CopilotRecentV2Service
// is left alone on purpose - the nested copilot section of a collab has no folder, and a folder
// request with an empty folder is exactly what it must not make.
export class CopilotFolderRecentService extends CopilotRecentV2Service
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
