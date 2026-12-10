type GroupModeOwner = {
	deactivateGroupMode: () => void,
};

type GroupActionItem = {
	getId: () => number,
};

export type ActionPanelGroupAction = {
	entity: GroupModeOwner,
	items: Array<GroupActionItem>,
};

// a late answer arrives within seconds of its request, while every operation costs a snapshot of
// task references: a handful of the most recent operations routes any answer a user can outrun
const DEFAULT_DEPTH = 10;

/**
 * A group action belongs to the selection its dialog was opened on, and neither of them survives
 * the operation: the dialog is rebuilt on every open, the panel is destroyed on every selection
 * change. The registry keeps that selection under the lifecycle id the dialog stamps its events
 * with, so an answer outliving its dialog still reaches the tasks it was started on.
 */
export class ActionPanelGroupActionRegistry
{
	#depth: number;
	#actions: Map<number, ActionPanelGroupAction> = new Map();
	#currentLifecycleId: ?number = null;

	constructor(depth: number = DEFAULT_DEPTH)
	{
		this.#depth = depth;
	}

	register(lifecycleId: ?number, action: ActionPanelGroupAction): void
	{
		if (lifecycleId === null || lifecycleId === undefined)
		{
			return;
		}

		this.#actions.set(lifecycleId, action);
		this.#currentLifecycleId = lifecycleId;

		while (this.#actions.size > this.#depth)
		{
			this.#actions.delete(this.#actions.keys().next().value);
		}
	}

	/**
	 * The tasks the operation is applied to. An empty list means there is no one to apply it to:
	 * the operation is unknown to this registry, already forgotten or was opened on nothing.
	 */
	getTargetItems(lifecycleId: ?number): Array<GroupActionItem>
	{
		return this.#findAction(lifecycleId)?.items ?? [];
	}

	/**
	 * The operation only while it is the last one opened: closing a dialog concerns the current
	 * operation, a late close of an already replaced dialog concerns none.
	 */
	findCurrent(lifecycleId: ?number): ?ActionPanelGroupAction
	{
		if (lifecycleId !== this.#currentLifecycleId)
		{
			return null;
		}

		return this.#findAction(lifecycleId);
	}

	#findAction(lifecycleId: ?number): ?ActionPanelGroupAction
	{
		if (lifecycleId === null || lifecycleId === undefined)
		{
			return null;
		}

		return this.#actions.get(lifecycleId) ?? null;
	}
}
