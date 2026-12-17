import { ajax } from 'main.core';
import { type ImportMode, type ImportSnapshot, type SaleStatistics, type StepResult } from './import-state';

export type ImportActions = { uploadFile: string; step: string; statistics: string };

export class ImportApi
{
	constructor(private readonly actions: ImportActions)
	{}

	async uploadFile(file: File): Promise<void>
	{
		const data = new FormData();
		data.append('IMPORT_FILE', file);
		await ajax.runAction(this.actions.uploadFile, { data });
	}

	async step(mode: ImportMode, step: number, snapshot: ImportSnapshot): Promise<StepResult>
	{
		const response = await ajax.runAction(this.actions.step, {
			data: {
				mode,
				step,
				snapshot: {
					...snapshot,
					dropAll: Number(snapshot.dropAll),
					onlyDeleteAll: Number(snapshot.onlyDeleteAll),
					integrityPreserve: Number(snapshot.integrityPreserve),
					excludeCountryDistrict: Number(snapshot.excludeCountryDistrict),
				},
			},
		});

		return response.data as StepResult;
	}

	async statistics(): Promise<SaleStatistics>
	{
		const response = await ajax.runAction(this.actions.statistics, { data: {} });

		return response.data as SaleStatistics;
	}
}

export function getActionError(error: unknown): { text: string; executedStage: string }
{
	const response = error as {
		errors?: Array<{ message?: string; customData?: { executedStage?: string } }>;
		message?: string;
	};
	const first = response.errors?.[0];

	return {
		text: first?.message ?? response.message ?? '',
		executedStage: first?.customData?.executedStage ?? '',
	};
}
