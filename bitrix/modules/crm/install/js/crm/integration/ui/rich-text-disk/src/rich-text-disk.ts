// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import 'crm.entity-editor';

import { getSaveGuard, RICH_TEXT_DISK_BLOCKING_EVENT } from './save-guard';

getSaveGuard({
	blockingEvent: RICH_TEXT_DISK_BLOCKING_EVENT,
	autoRegisterForms: true,
});

export {
	getSaveGuard,
	registerRichTextDiskSaveGuard,
	RICH_TEXT_DISK_BLOCKING_EVENT,
} from './save-guard';
