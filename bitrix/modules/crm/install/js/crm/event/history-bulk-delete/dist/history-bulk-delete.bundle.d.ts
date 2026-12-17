/* eslint-disable */
type Bootstrap = {
	enabled: boolean;
	version: number;
	renderRef?: string;
	gridId?: string;
	serviceUrl?: string;
};

type HistoryGrid = {
	getId(): string;
	getContainer(): HTMLElement;
	getData(): HistoryGridData;
	tableUnfade(): void;
	getRows(): {
		getSelectedIds(): string[];
		getBodyChild(): unknown[];
		unselectAll(): void;
	};
	getActionsPanel(): {
		getForAllCheckbox(): HTMLInputElement | null;
	};
	enableActionsPanel(): void;
	disableActionsPanel(): void;
	disableForAllCounter(): void;
	adjustCheckAllCheckboxes(): void;
	updateCounterSelected(): void;
	reloadTable(method: string, data: Record<string, string>): void;
};

type HistoryGridData = {
	parent: HistoryGrid;
	getResponse(): Element | null;
	request?: (url: string, method: string, data: unknown, action: unknown, then: unknown, error?: ((...args: unknown[]) => void) | null, urlParams?: unknown) => unknown;
};

type Scope = {
	mode: SelectionMode;
	count: number;
	allPages: boolean;
	protectedMayRemain: true;
};

type SelectionMode = 'explicit' | 'filter';

type Progress = {
	operationRef: string;
	state: 'running' | 'completed' | 'failed' | 'cancelled';
	done: boolean;
	processed: number;
	deleted: number;
	skipped: number;
	failed: number;
	reasons: {
		code: string;
		count: number;
	}[];
	nextStepRef?: string;
	uncertain?: boolean;
};

type ApiError = {
	code: string;
};

declare namespace BX.Crm.Event {
	class HistoryBulkDelete {
		static mount(options: Bootstrap, grid?: HistoryGrid, presentationContainer?: HTMLElement): HistoryBulkDelete;
		static apply(gridId: string): void;
		private constructor();
		isMounted(): boolean;
		destroy(): void;
		apply(): Promise<void>;
		whenIdle(): Promise<void>;
	}
}
