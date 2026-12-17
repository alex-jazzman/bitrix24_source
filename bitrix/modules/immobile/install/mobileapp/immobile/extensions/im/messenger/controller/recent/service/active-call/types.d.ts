import { IBaseRecentService } from '../base/type';
import { CallItemData } from '../render/types';

export interface IActiveCallService extends IBaseRecentService
{
	subscribeEvents: () => void;
	// the source of Sync loads its entry only after the first server page of the list
	requestSyncEntry: () => void;
	unsubscribeEvents: () => void;
	// brings the list to the calls of the given set this tab shows - all of them in a global
	// tab, the project ones plus the own one in a project list
	redraw: (callList: Array<CallItemData>) => void;
}
