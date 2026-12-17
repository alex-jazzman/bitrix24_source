export type ProductPropertyFilter = Partial<Record<
	'NAME' | 'ACTIVE' | 'FILTRABLE' | 'IS_REQUIRED' | 'MULTIPLE' | 'XML_ID' | 'PROPERTY_TYPE',
	string
>>;

export type PropertyUpdateFields = Partial<Record<
	'NAME' | 'SORT' | 'ACTIVE' | 'IS_REQUIRED' | 'MULTIPLE' | 'FILTRABLE' | 'XML_ID',
	string | number
>>;

export type EditedRow = { id: number, fields: PropertyUpdateFields };

export type StartScope =
	| { mode: 'deleteSelected', ids: number[] }
	| { mode: 'editSelected', rows: EditedRow[] }
	| { mode: 'deleteAll', filter: ProductPropertyFilter };

export type StartResult = {
	token: string,
	nextStepNo: number,
	totalItems: number,
	scopeCount: number,
};

export type StepResult = {
	STATUS: 'PROGRESS' | 'COMPLETED',
	PROCESSED_ITEMS: number,
	TOTAL_ITEMS: number,
	NEXT_STEP_NO: number,
	result: 'running' | 'done' | 'failed',
	failedId?: number,
	errors?: Array<{ id: number, message: string }>,
	SUMMARY?: string,
};

export type StatusResult = {
	nextStepNo: number,
	processedItems: number,
	totalItems: number,
	result: 'running' | 'done' | 'failed' | 'cancelled',
	failedId?: number,
	errors?: Array<{ id: number, message: string }>,
};

export type RetryResult = { nextStepNo: number, result: 'running' };
export type CancelResult = { result: 'cancelled' };
export type DeleteRowResult = { result: 'done', processedItems: number };
