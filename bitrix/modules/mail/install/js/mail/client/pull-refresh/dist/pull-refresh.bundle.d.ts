/* eslint-disable */
type PullRefreshCoordinatorOptions = {
	isVisible: () => boolean;
	getContext: () => PullRefreshContext;
	syncCountersMailbox: (mailboxId: number) => Promise<void>;
	refreshCounters: (revision: number) => Promise<void>;
	reloadGrid: () => void;
	getSuppressedUntil: () => number;
};

type PullRefreshContext = {
	revision: number;
	mailboxIds: number[];
	folder: string;
	scope: 'physical' | 'aggregate' | 'scheduled';
};

type PullRefreshCommand = 'new_message_is_synchronized' | 'recovered_message_is_synchronized' | 'counters_updated';

type PullRefreshEventParams = {
	mailboxId?: number | string;
	dir?: string;
};

declare namespace BX.Mail.Client.PullRefresh {
	class PullRefreshCoordinator {
		constructor(options: PullRefreshCoordinatorOptions);
		enqueue(command: PullRefreshCommand, params: PullRefreshEventParams): void;
		invalidateSyncUi(mailboxId: number): void;
		onVisibilityChange(): void;
		contextChanged(): void;
		destroy(): void;
	}
}
