import { type ProgressModel, type SubsectionModel } from './types';

export const calculateProgress = (subsections: SubsectionModel[]): ProgressModel => {
	let completed = 0;
	let total = 0;
	for (const subsection of subsections)
	{
		for (const step of subsection.steps)
		{
			if (subsection.disabled || step.disabled || step.status === 'disabled')
			{
				continue;
			}

			total++;
			if (step.status === 'done')
			{
				completed++;
			}
		}
	}

	return { completed, total, percent: total > 0 ? Math.round(completed * 100 / total) : 0 };
};

export const sumProgress = (progresses: ProgressModel[]): ProgressModel => {
	let completed = 0;
	let total = 0;
	for (const progress of progresses)
	{
		completed += progress.completed;
		total += progress.total;
	}

	return { completed, total, percent: total > 0 ? Math.round(completed * 100 / total) : 0 };
};
