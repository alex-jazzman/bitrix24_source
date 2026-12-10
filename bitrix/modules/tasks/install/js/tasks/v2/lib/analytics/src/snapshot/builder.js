import { CardType } from 'tasks.v2.const';

import type { TaskModel } from 'tasks.v2.model.tasks';

import { REGISTRY, Tier, type SnapshotValue } from './registry';

// Snapshot keys no longer introduce any '_', but the guard still mirrors the analytics
// transport limit: it drops the whole event when a p1..p5 value carries more than one underscore.
const MAX_ALLOWED_UNDERSCORES = 1;

export function buildTaskSnapshot(task: TaskModel, cardType: string): string | null
{
	const tier = cardType === CardType.Full ? Tier.Full : Tier.Mini;

	const snapshot: { [key: string]: SnapshotValue } = {};
	try
	{
		for (const rule of REGISTRY)
		{
			if (!rule.tiers.includes(tier))
			{
				continue;
			}

			const value = rule.transform(task);
			if (value === null)
			{
				continue;
			}

			snapshot[rule.key] = value;
		}
	}
	catch (error)
	{
		// eslint-disable-next-line no-console
		console.error('Tasks.V2.Analytics: p5 snapshot build failed', error);

		return null;
	}

	const json = JSON.stringify(snapshot);
	if (countUnderscores(json) > MAX_ALLOWED_UNDERSCORES)
	{
		// eslint-disable-next-line no-console
		console.error('Tasks.V2.Analytics: p5 snapshot broke the single-underscore invariant', json);

		return null;
	}

	return json;
}

function countUnderscores(value: string): number
{
	return value.split('_').length - 1;
}
