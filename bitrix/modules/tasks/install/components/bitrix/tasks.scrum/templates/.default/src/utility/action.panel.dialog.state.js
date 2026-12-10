import type {EventEmitter} from 'main.core.events';

export const ActionPanelDialogStateEvent = 'actionPanelDialogStateChange';

export type ActionPanelDialogSurface = 'attachment' | 'tags' | 'epic';

type DialogSurface = {
	subscribe: (eventName: string, handler: () => void) => void,
};

type LifecycleOptions = {
	publisher: EventEmitter,
	dialog: DialogSurface,
	surface: ActionPanelDialogSurface,
	lifecycleId: ?number,
	closeEvents: Array<string>,
	releaseDialog?: () => void,
};

/**
 * The surface state is published unconditionally: the action panel trigger describes what the user
 * currently sees, not whether the dialog changed anything. Every closing event of the surface is
 * connected, because a destroyed popup never reports a plain close.
 */
export function connectActionPanelDialogState(options: LifecycleOptions): void
{
	const {publisher, dialog, surface, lifecycleId, closeEvents, releaseDialog} = options;

	const emitState = (expanded: boolean) => {
		publisher.emit(ActionPanelDialogStateEvent, {surface, expanded, lifecycleId});
	};

	dialog.subscribe('onShow', () => emitState(true));

	closeEvents.forEach((eventName: string) => {
		dialog.subscribe(eventName, () => {
			if (releaseDialog)
			{
				releaseDialog();
			}

			emitState(false);
		});
	});
}
