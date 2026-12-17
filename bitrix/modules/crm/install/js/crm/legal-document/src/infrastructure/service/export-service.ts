import { ajax, Type } from 'main.core';

export type ExportSettings = {
	list: 'registry' | 'catalog';
	scope: 'filter' | 'all' | 'selected';
	filters: Record<string, unknown>;
	selectedIds: number[];
	fieldMode: 'visible' | 'all' | 'manual';
	fields: string[];
	format: 'csv' | 'excel';
	order: { id: 'ASC' | 'DESC' };
};

export type ExportStart = { confirmationRequired: true; count: number } | {
	confirmationRequired: false;
	count: number;
	processToken: string;
	exportType: 'csv' | 'excel';
	componentName: string;
	signedParameters: string;
};

const controller = 'crm.api.legalRegistryExport';

export class ExportService
{
	async #request<T>(action: string, data: Record<string, unknown>): Promise<T>
	{
		const response = await ajax.runAction(`${controller}.${action}`, { data });
		const envelope = response.data as { data: T | null; errors: unknown[] };
		if (!envelope || !Array.isArray(envelope.errors) || envelope.errors.length > 0 || !envelope.data)
		{
			throw new Error('Legal registry export unavailable');
		}

		return envelope.data;
	}

	async preview(settings: ExportSettings): Promise<number>
	{
		const result = await this.#request<{ count: number }>('preview', { settings });
		if (!Number.isSafeInteger(result.count) || result.count < 0)
		{
			throw new TypeError('Invalid export preview');
		}

		return result.count;
	}

	async cancel(result: Extract<ExportStart, { confirmationRequired: false }>): Promise<void>
	{
		await ajax.runAction(`${controller}.cancel`, {
			data: {
				PROCESS_TOKEN: result.processToken,
				EXPORT_TYPE: result.exportType,
				COMPONENT_NAME: result.componentName,
				signedParameters: result.signedParameters,
			},
		});
	}

	async start(settings: ExportSettings, expectedCount: number): Promise<ExportStart>
	{
		const result = await this.#request<ExportStart>('start', { settings, expectedCount });
		if (!Number.isSafeInteger(result.count) || result.count <= 0
			|| !Type.isBoolean(result.confirmationRequired))
		{
			throw new TypeError('Invalid export start');
		}

		if (!result.confirmationRequired && (result.componentName !== 'bitrix:crm.legal.document.export'
			|| result.exportType !== settings.format || !result.processToken || !result.signedParameters))
		{
			throw new TypeError('Invalid export process');
		}

		return result;
	}
}
