import { Extension, Loc, Type } from 'main.core';

import { StepImage, StepSide } from '../../const';
import { type TourStep } from '../../types';

export type TargetResolver = (stepId: string) => HTMLElement | null;

/**
 * Keeps only the steps whose target is really on the screen: a step nobody can point at is
 * dropped silently and does not take a number in the tour counter.
 */
export function buildStepQueue(stepIds: string[], resolveTarget: TargetResolver): TourStep[]
{
	const steps: TourStep[] = [];

	stepIds.forEach((stepId) => {
		const target = resolveTarget(stepId);
		if (!Type.isDomNode(target) || !isVisible(target))
		{
			return;
		}

		const phrasePrefix = `BICONNECTOR_DASHBOARD_ONBOARDING_STEP_${stepId.toUpperCase()}`;
		const replacements = { '#AGENT_NAME#': getAgentName() };

		steps.push({
			id: stepId,
			target,
			title: getMessage(`${phrasePrefix}_TITLE`, replacements),
			text: getMessage(`${phrasePrefix}_TEXT`, replacements),
			side: StepSide[stepId],
			image: StepImage[stepId],
		});
	});

	return steps;
}

function isVisible(node: HTMLElement): boolean
{
	// A fixed target has no offsetParent in some engines, and it is on the screen all the same.
	return node.offsetParent !== null || window.getComputedStyle(node).position === 'fixed';
}

/**
 * A reworded phrase ships as CODE_MSGVER_1 next to the original CODE: the versioned one wins where it exists.
 */
function getMessage(key: string, replacements: { [placeholder: string]: string }): string
{
	const versioned = `${key}_MSGVER_1`;

	return Loc.getMessage(Loc.hasMessage(versioned) ? versioned : key, replacements) ?? '';
}

// The agent name belongs to the ui module: the extension config hands it over, the script keeps no name of its own.
function getAgentName(): string
{
	const name = Extension.getSettings('biconnector.dashboard-onboarding').get('agentName');

	return Type.isStringFilled(name) ? name : '';
}
