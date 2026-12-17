import { Type } from 'main.core';

import { type PageModel, type StepStatus, type StepUpdatePayload } from '../../model/implementation-section/types';
import { calculateProgress, sumProgress } from '../../model/implementation-section/progress';

export type StepUpdateStore = {
	page?: PageModel | null,
	applyStepUpdate: (update: StepUpdatePayload, moduleId: string, sectionCode: string) => boolean,
};

const stepStatuses = new Set<StepStatus>(['not_started', 'done', 'disabled']);

const isProgress = (value: unknown): value is StepUpdatePayload['sectionProgress'] => {
	return Type.isPlainObject(value)
		&& Type.isNumber(value.completed)
		&& Type.isNumber(value.total)
		&& Number.isInteger(value.completed) && Number.isInteger(value.total)
		&& value.completed >= 0 && value.total >= value.completed
		&& value.percent === (value.total > 0 ? Math.round(value.completed * 100 / value.total) : 0);
};

export const tryApplyStepUpdate = (payload: unknown, store: StepUpdateStore): boolean => {
	if (!Type.isPlainObject(payload) || !Type.isPlainObject(payload.update))
	{
		return false;
	}

	const update = payload.update;
	if (
		!Type.isStringFilled(payload.moduleId)
		|| !Type.isStringFilled(payload.sectionCode)
		|| !Type.isStringFilled(update.stepCode)
		|| !stepStatuses.has(update.status as StepStatus)
		|| !isProgress(update.sectionProgress)
		|| !Type.isNumber(update.overallProgress)
	)
	{
		return false;
	}

	if (store.page)
	{
		const section = store.page.sections.find((item) => (
			item.moduleId === payload.moduleId && item.code === payload.sectionCode
		));
		const subsection = section?.subsections.find((item) => item.steps.some((step) => step.code === update.stepCode));
		const step = subsection?.steps.find((item) => item.code === update.stepCode);
		if (!section || !subsection || !step || subsection.disabled || update.status === 'not_started'
			|| (step.disabled && (step.status !== 'disabled' || update.status !== 'disabled')))
		{
			return false;
		}

		if (step.status === update.status && update.sectionProgress.total === section.progress.total
			&& update.sectionProgress.completed <= section.progress.completed
			&& update.overallProgress <= store.page.header.progress
			&& (!step.disabled || (Number.isInteger(update.overallProgress) && update.overallProgress >= 0)))
		{
			return true;
		}

		if (step.disabled)
		{
			return false;
		}
		const progress = calculateProgress(section.subsections.map((item) => ({
			...item,
			steps: item.steps.map((itemStep) => (
				itemStep.code === update.stepCode ? { ...itemStep, status: update.status as StepStatus } : itemStep
			)),
		})));
		const overall = sumProgress(store.page.sections.map((item) => (item === section ? progress : item.progress)));
		if (progress.completed !== update.sectionProgress.completed || progress.total !== update.sectionProgress.total
			|| progress.percent !== update.sectionProgress.percent || overall.percent !== update.overallProgress)
		{
			return false;
		}
	}

	return store.applyStepUpdate({
		stepCode: update.stepCode,
		status: update.status as StepStatus,
		sectionProgress: update.sectionProgress,
		overallProgress: update.overallProgress,
	}, payload.moduleId, payload.sectionCode);
};
