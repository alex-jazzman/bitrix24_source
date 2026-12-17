export type ImportSource = 'remote' | 'file';
export type ImportMode = 'import' | 'cleanup';
export type ImportStatus = 'idle' | 'confirm' | 'running' | 'stopping' | 'stopped' | 'done' | 'error';

export type ImportSnapshot = Readonly<{
	source: ImportSource;
	locationSets: readonly string[];
	depthLimit: string;
	pack: string;
	timeLimit: number;
	additional: readonly string[];
	dropAll: boolean;
	onlyDeleteAll: boolean;
	integrityPreserve: boolean;
	excludeCountryDistrict: boolean;
}>;

export type SaleStatistic = { CODE?: string; NAME?: string; CNT?: number | string };
export type SaleStatistics = Record<string, SaleStatistic>;
export type StepResult = {
	percent: number;
	executedStage: string;
	nextStage: string;
	done: boolean;
	statistics: SaleStatistics;
};

export function shouldMarkChanged(executedStage: string, percent: number): boolean
{
	return executedStage === 'DELETE_ALL' || executedStage === 'PROCESS_FILES' || percent >= 100;
}

export function makeSnapshot(input: ImportSnapshot): ImportSnapshot
{
	return Object.freeze({
		source: input.source,
		locationSets: Object.freeze([...input.locationSets]),
		depthLimit: input.depthLimit,
		pack: input.pack,
		timeLimit: input.timeLimit,
		additional: Object.freeze([...input.additional]),
		dropAll: input.dropAll,
		onlyDeleteAll: input.onlyDeleteAll,
		integrityPreserve: input.integrityPreserve,
		excludeCountryDistrict: input.excludeCountryDistrict,
	});
}

export function statisticsFromSale(raw: SaleStatistics): {
	total: number;
	groups: number;
	types: Array<{ code: string; name: string; count: number }>;
}
{
	return {
		total: Number(raw.TOTAL?.CNT ?? 0),
		groups: Number(raw.GROUPS?.CNT ?? 0),
		types: Object.entries(raw)
			.filter(([key]) => key !== 'TOTAL' && key !== 'GROUPS')
			.map(([code, entry]) => ({ code, name: String(entry.NAME ?? code), count: Number(entry.CNT ?? 0) })),
	};
}

export function collectSelectedCodes(root: HTMLElement): string[]
{
	return [...root.querySelectorAll<HTMLInputElement>('.bx-ui-item-tree-checkbox:checked')]
		.map((checkbox) => checkbox.value)
		.filter((code) => code !== '');
}
