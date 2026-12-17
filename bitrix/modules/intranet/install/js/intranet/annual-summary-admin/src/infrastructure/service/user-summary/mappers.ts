import { Type } from 'main.core';
import { type Metric, type SavedCard, type UserSummary } from '../../../model/summary/types';

export function mapDtoToModel(data: unknown): UserSummary
{
	if (!Type.isPlainObject(data))
	{
		throw new Error('Invalid annual summary response.');
	}

	const dto = data as UserSummary;
	if (
		!Type.isPlainObject(dto.user)
		|| !Number.isSafeInteger(dto.user.id) || dto.user.id <= 0
		|| !Type.isString(dto.user.name) || !Type.isString(dto.region)
		|| !Type.isArray(dto.metrics) || !Type.isArray(dto.winnerCodes)
		|| !dto.winnerCodes.every((code) => Type.isStringFilled(code))
		|| dto.winnerCodes.length > 5
	)
	{
		throw new Error('Invalid annual summary response.');
	}

	const metrics = dto.metrics.map(mapMetric);
	const codes = new Set(metrics.map((metric) => metric.code));
	if (
		codes.size !== metrics.length || new Set(dto.winnerCodes).size !== dto.winnerCodes.length
		|| !dto.winnerCodes.every((code) => codes.has(code))
	)
	{
		throw new Error('Invalid annual summary metric codes.');
	}

	return {
		user: { id: dto.user.id, name: dto.user.name },
		region: dto.region,
		metrics,
		winnerCodes: [...dto.winnerCodes],
		cards: mapCards(dto.cards),
	};
}

function mapCards(data: unknown): SavedCard[]
{
	if (Type.isNil(data))
	{
		return [];
	}

	if (!Type.isArray(data))
	{
		throw new TypeError('Invalid annual summary cards.');
	}

	return data.map((item: unknown) => {
		if (!Type.isPlainObject(item) || !Type.isStringFilled(item.type))
		{
			throw new Error('Invalid annual summary card.');
		}

		return {
			type: item.type,
			title: mapText(item.title),
			statistic: mapText(item.statistic),
			description: mapText(item.description),
			theme: mapText(item.theme),
		};
	});
}

function mapText(data: unknown): string | null
{
	if (Type.isNil(data))
	{
		return null;
	}

	if (!Type.isString(data))
	{
		throw new TypeError('Invalid annual summary card text.');
	}

	return data.trim().length > 0 ? data : null;
}

function mapMetric(data: unknown): Metric
{
	if (!Type.isPlainObject(data))
	{
		throw new Error('Invalid annual summary metric.');
	}

	const metric = data as Metric;
	if (
		!Type.isStringFilled(metric.code) || !Type.isString(metric.name)
		|| !Type.isBoolean(metric.present) || !Type.isBoolean(metric.isSuper)
		|| !Type.isArray(metric.details)
		|| (metric.present ? !Number.isFinite(metric.total) : !Type.isNull(metric.total))
	)
	{
		throw new Error('Invalid annual summary metric.');
	}

	return {
		code: metric.code,
		name: metric.name,
		present: metric.present,
		total: metric.total,
		isSuper: metric.isSuper,
		coefficient: mapCoefficient(metric.coefficient),
		details: metric.details.map(mapMetric),
	};
}

function mapCoefficient(data: unknown): Metric['coefficient']
{
	if (Type.isNil(data))
	{
		return null;
	}

	if (!Type.isPlainObject(data))
	{
		throw new Error('Invalid annual summary coefficient.');
	}

	const coefficient = data as NonNullable<Metric['coefficient']>;
	if (!Number.isFinite(coefficient.total) || !Number.isFinite(coefficient.max) || coefficient.max <= 0)
	{
		throw new Error('Invalid annual summary coefficient.');
	}

	return {
		total: coefficient.total,
		max: coefficient.max,
		displayValue: Type.isString(coefficient.displayValue) ? coefficient.displayValue : '',
	};
}
