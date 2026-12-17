/* eslint-disable */
type ProductPropertyGridOptions = {
	gridId: string;
	filterId: string;
	editUrl: string;
	scopeCount: number;
	filter: ProductPropertyFilter;
};

type ProductPropertyFilter = Partial<Record<'NAME' | 'ACTIVE' | 'FILTRABLE' | 'IS_REQUIRED' | 'MULTIPLE' | 'XML_ID' | 'PROPERTY_TYPE', string>>;

type DeleteRowResult = {
	result: 'done';
	processedItems: number;
};

type StartScope = {
	mode: 'deleteSelected';
	ids: number[];
} | {
	mode: 'editSelected';
	rows: EditedRow[];
} | {
	mode: 'deleteAll';
	filter: ProductPropertyFilter;
};

type EditedRow = {
	id: number;
	fields: PropertyUpdateFields;
};

type PropertyUpdateFields = Partial<Record<'NAME' | 'SORT' | 'ACTIVE' | 'IS_REQUIRED' | 'MULTIPLE' | 'FILTRABLE' | 'XML_ID', string | number>>;

type StartResult = {
	token: string;
	nextStepNo: number;
	totalItems: number;
	scopeCount: number;
};

type StepResult = {
	STATUS: 'PROGRESS' | 'COMPLETED';
	PROCESSED_ITEMS: number;
	TOTAL_ITEMS: number;
	NEXT_STEP_NO: number;
	result: 'running' | 'done' | 'failed';
	failedId?: number;
	errors?: Array<{
		id: number;
		message: string;
	}>;
	SUMMARY?: string;
};

type RetryResult = {
	nextStepNo: number;
	result: 'running';
};

type StatusResult = {
	nextStepNo: number;
	processedItems: number;
	totalItems: number;
	result: 'running' | 'done' | 'failed' | 'cancelled';
	failedId?: number;
	errors?: Array<{
		id: number;
		message: string;
	}>;
};

type CancelResult = {
	result: 'cancelled';
};

declare namespace BX.Crm {
	class ProductPropertyGrid {
		private constructor();
		static init(options: ProductPropertyGridOptions): ProductPropertyGrid;
		get scopeCount(): number;
		reload(): void;
		destroy(): void;
	}

	class ProductPropertyGridApi {
		deleteRow(id: number): Promise<DeleteRowResult>;
		start(scope: StartScope): Promise<StartResult>;
		step(token: string, stepNo: number): Promise<StepResult>;
		retry(token: string): Promise<RetryResult>;
		status(token: string): Promise<StatusResult>;
		cancel(token: string): Promise<CancelResult>;
	}

	const productPropertyGridApi: ProductPropertyGridApi;
}
