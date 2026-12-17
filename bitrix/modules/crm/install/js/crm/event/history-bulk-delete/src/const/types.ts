export type Bootstrap = {
	enabled: boolean;
	version: number;
	renderRef?: string;
	gridId?: string;
	serviceUrl?: string;
};

export type SelectionMode = 'explicit' | 'filter';

export type Scope = {
	mode: SelectionMode;
	count: number;
	allPages: boolean;
	protectedMayRemain: true;
};

export type Selection = {
	selectionRef: string;
	scope: Scope;
};

export type Prepared = {
	done: true;
	operationRef: string;
	scope: Scope;
};

export type Preparation = Prepared | {
	done: false;
	selectionRef: string;
	processed: number;
	total: number;
};

export type Progress = {
	operationRef: string;
	state: 'running' | 'completed' | 'failed' | 'cancelled';
	done: boolean;
	processed: number;
	deleted: number;
	skipped: number;
	failed: number;
	reasons: { code: string; count: number }[];
	nextStepRef?: string;
	uncertain?: boolean;
};

export type ApiError = {
	code: string;
};
