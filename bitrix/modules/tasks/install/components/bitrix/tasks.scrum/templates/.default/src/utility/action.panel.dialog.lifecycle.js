import type {BaseEvent, EventEmitter} from 'main.core.events';

import type {ActionPanel} from '../entity/action.panel';
import type {ActionPanelDialogSurface} from './action.panel.dialog.state';

type Publisher = EventEmitter;

type Binding = {
	publisher: Publisher,
	lifecycleId: number,
	panel: ActionPanel,
};

export type ActionPanelDialogTransition = {
	publisher: Publisher,
	surface: ActionPanelDialogSurface,
	expanded: boolean,
};

/**
 * A surface outlives neither the panel that opened it nor its own lifecycle: the panel is replaced
 * on every selection change and the same TagSearcher builds a new dialog on every open. Only the
 * whole tuple of publisher, surface and lifecycle id tells the current surface from a late event
 * of a previous one.
 */
export class ActionPanelDialogLifecycle
{
	constructor()
	{
		this.lastLifecycleId = 0;
		this.bindings = new Map();
	}

	beginLifecycle(publisher: Publisher, surface: ActionPanelDialogSurface, panel: ActionPanel): number
	{
		this.lastLifecycleId += 1;

		this.bindings.set(surface, {
			publisher,
			lifecycleId: this.lastLifecycleId,
			panel,
		});

		return this.lastLifecycleId;
	}

	releasePanel(panel: ActionPanel)
	{
		this.bindings.forEach((binding: Binding, surface: ActionPanelDialogSurface) => {
			if (binding.panel === panel)
			{
				this.bindings.delete(surface);
			}
		});
	}

	applyState(baseEvent: BaseEvent): ?ActionPanelDialogTransition
	{
		const {surface, expanded, lifecycleId} = baseEvent.getData();
		const binding = this.bindings.get(surface);

		if (
			!binding
			|| !binding.panel
			|| binding.publisher !== baseEvent.getTarget()
			|| binding.lifecycleId !== lifecycleId
		)
		{
			return null;
		}

		binding.panel.setDialogTriggerState(surface, expanded);

		if (!expanded)
		{
			this.bindings.delete(surface);
		}

		return {publisher: binding.publisher, surface, expanded};
	}
}

/**
 * The owner of a surface releases its own publisher only on the terminal event of that very
 * publisher: a late event of an already replaced one must leave the current publisher alone.
 */
export function isSurfaceReleasedBy(
	transition: ?ActionPanelDialogTransition,
	surface: ActionPanelDialogSurface,
	publisher: ?Publisher,
): boolean
{
	if (!transition || transition.expanded)
	{
		return false;
	}

	return transition.surface === surface && transition.publisher === publisher;
}
