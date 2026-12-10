import { DialogId } from '../../../../types/common';
import { RecentCallData, RecentCallStatus } from '../../../element/recent/types/call';

export type ActiveCall = {
	keys: Array<string>,
	dialogId: DialogId,
	call: RecentCallData,
	callStatus: RecentCallStatus,
};
