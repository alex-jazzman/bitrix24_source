import { RecentModelState } from '../../../../../../model/recent/src/types';
import { UpsertOptions } from '../../types';

declare type RecentQueueOperation = 'setItems'
	| 'setPreparedItems'
	| 'removeItems'
	| 'removeItemsByIds'
	| 'upsertItems'
	| 'upsertPreparedItems'

declare type RecentQueueItem = {
	operation: RecentQueueOperation,
	items?: Array<RecentModelState>,
	preparedItems?: Array<RecentItem>,
	ids?: Array<string>,
	options?: UpsertOptions | object,
	// an operation of a call row or of the empty state row carried over a replaced queue: a pass skips it
	// once the native set has been replaced whole
	keptThroughReplace?: boolean,
};
