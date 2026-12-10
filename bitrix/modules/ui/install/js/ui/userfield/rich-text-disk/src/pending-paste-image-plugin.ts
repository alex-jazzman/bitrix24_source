import { BasePlugin, type BBCodeExportConversion } from 'ui.text-editor';

import { PendingPasteImageNode } from './pending-paste-image';

export class PendingPasteImagePlugin extends BasePlugin
{
	static getName(): string
	{
		return 'DiskPendingPasteImage';
	}

	static getNodes(): Array<typeof PendingPasteImageNode>
	{
		return [PendingPasteImageNode];
	}

	exportBBCode(): BBCodeExportConversion
	{
		return { 'disk-pending-image': () => ({ node: null }) };
	}
}
