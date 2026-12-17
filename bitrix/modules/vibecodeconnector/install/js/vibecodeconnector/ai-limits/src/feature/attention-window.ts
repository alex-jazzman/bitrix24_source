import { type LimitsView } from '../const/types';

export function attentionWindow(view: LimitsView | null): LimitsView['windows'][number] | null
{
	if (view === null || view.availability !== 'fresh' || view.state === 'blocked') { return null; }

	const blocking = view.windows.filter((window) => window.isBlocking);
	const windows = blocking.length > 0 ? blocking : view.windows;

	return windows.reduce<LimitsView['windows'][number] | null>((selected, window) => {
		const used = window.usedPercent;
		if (typeof used !== 'number' || !Number.isFinite(used))
		{
			return selected;
		}

		return selected === null || used > (selected.usedPercent ?? 0) ? window : selected;
	}, null);
}
