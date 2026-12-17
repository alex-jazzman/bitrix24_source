export type Metric = {
	code: string,
	name: string,
	present: boolean,
	total: number | null,
	isSuper: boolean,
	coefficient: { total: number, max: number, displayValue: string } | null,
	details: Metric[],
};

export type SavedCard = {
	type: string,
	title: string | null,
	statistic: string | null,
	description: string | null,
	theme: string | null,
};

export type UserSummary = {
	user: { id: number, name: string },
	region: string,
	metrics: Metric[],
	winnerCodes: string[],
	cards: SavedCard[],
};

export type SummaryState =
	| { status: 'closed' | 'loading' | 'error', summary: null }
	| { status: 'ready', summary: UserSummary }
;
