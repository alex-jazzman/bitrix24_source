import { IBaseRecentService } from '../base/type';
import {RefreshModeType} from "../../../../application/lib/refresher/types";

export type ServerLoadRequestContext = {
	currentFilterId?: string,
	forceFullList?: boolean,
	// written by the loader while it builds the options: the request went out in the short form
	isLightRequested?: boolean,
};

export type FullListFallbackReason = 'missing' | 'malformed' | 'apply-error' | 'empty-shape';

export type FullListFallbackOutcome = {
	isFullListRequired: true,
	reason: FullListFallbackReason,
};

export interface IServerLoadService extends IBaseRecentService
{
	handleInitResult(mode: RefreshModeType, initResult: any): Promise<FullListFallbackOutcome | void>;
	getInitRequestMethod(mode: RefreshModeType, ctx?: { forceFullList?: boolean }): string | string[] | null;
	getInitRequestOptions(mode: RefreshModeType, ctx?: ServerLoadRequestContext): object;
	loadNextPage(): Promise<LoadNextPageResult>;
	setLastItem(lastItem: object | null): void;
}

export type RecentListRestOptions = {
	skipOpenlines: boolean,
	onlyCopilot: boolean,
	lastActivityDate: string,
}
export type LoadNextPageResult = {
	lastItem: object,
	hasMore: boolean,
};
