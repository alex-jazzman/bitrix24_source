import { addCustomEvent, removeCustomEvent, Text, Type } from 'main.core';
import { Router, USER_PROCESSES_LIST_URL } from 'bizproc.router';

/**
 * The message the list of a group answers with: the processes the person left marked there. The list
 * lives in a slider of its own, so the answer crosses the frame - and until it comes, the group has
 * been shown but nothing has been chosen out of it.
 */
export const GROUP_SELECTION_EVENT = 'bizproc-similar-group-selection';

const SIDE_PANEL_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
const SIDE_PANEL_OPEN_EVENT = 'SidePanel.Slider:onOpenComplete';

/**
 * The panel announces the closing of a slider twice, and not every slider gets both: the list of a group
 * reports `onClose` and stops there. The wait ends on whichever comes first - a wait that outlives the
 * surface it waits for is a wait that never ends.
 */
const SIDE_PANEL_CLOSING_EVENTS = ['SidePanel.Slider:onClose', 'SidePanel.Slider:onCloseComplete'];

/**
 * How long the request waits for the list it asked for to appear. The panel reports an open of its own
 * (`onOpenComplete`), and an open that did not happen reports nothing at all: the request is refused
 * where the panel already shows that very address. Without a limit the caller would wait for a list
 * nobody is going to show.
 */
const DEFAULT_OPEN_TIMEOUT = 20000;

/**
 * The surface a group of processes is shown on: the list of processes of the portal, in a slider of
 * its own. It stands apart from the waiting around it, and a case replaces it to watch what was asked
 * of it - everything else here is about waiting for an answer that crosses a frame, which is the part
 * there is something to get wrong in.
 */
const groupList = Object.freeze({
	open: (request: Object): void => {
		Router.openUserProcessesList(request);
	},

	/**
	 * Whether the slider is the one showing the group: the address it shows says so. The bus is shared
	 * by every panel of the portal, so an event of another one says nothing about the group.
	 */
	owns: (slider: ?Object): boolean => {
		const url = Type.isFunction(slider?.getUrl) ? slider.getUrl() : '';

		return Type.isStringFilled(url) && url.includes(USER_PROCESSES_LIST_URL);
	},
});

/**
 * Shows a group of processes as the list of processes - the same list the person came from, limited to
 * the group, with the group actions already on and every row marked - and waits for what they left
 * marked there.
 *
 * The surface is a slider of its own, so the group is handed over and the answer crosses the frame. Two
 * callers share this: a pass showing the group it stands on, and the owner of the offer showing the set
 * it found. Neither of them owns the list, and the list learns nothing about who asked.
 *
 * @param options.workflowIds The processes of the group, in the order they are shown in.
 * @param options.taskIds The tasks of the group, where the group was put together out of tasks: a row of
 *   the list is a process and shows one task of it, so the list is told which one to show. A group built
 *   of processes alone names no task, and every row keeps the task its list leads with.
 * @param options.groupAction The action the list opens with already chosen.
 * @param options.maxGroupSize The largest group the list is opened for; it belongs to the list itself.
 * @param options.openTimeout How long to wait for the list to appear, in milliseconds.
 * @param surface Replaces the list of processes in tests.
 * @returns The processes the person applied the action to, or nothing at all - a list closed without
 *   applying anything, or one that never appeared, chooses nothing out of the group.
 */
export function requestGroupSelection(
	options: {
		workflowIds: Array<string>,
		taskIds?: Array<number>,
		groupAction?: string,
		maxGroupSize?: number,
		openTimeout?: number,
	},
	surface: Object = groupList,
): Promise<?Array<string>>
{
	return new Promise((resolve) => {
		let isAnswered = false;
		let openTimeoutId: ?number = null;
		// nothing chosen yet, which is not the same as nothing marked: a list closed without applying
		// anything leaves the group alone
		let chosenWorkflowIds: ?Array<string> = null;

		/** Answers the caller with what the list said, once, and stops waiting for it whatever happens next. */
		function answer(): void
		{
			if (isAnswered)
			{
				return;
			}

			isAnswered = true;
			if (openTimeoutId !== null)
			{
				clearTimeout(openTimeoutId);
				openTimeoutId = null;
			}

			removeCustomEvent(SIDE_PANEL_MESSAGE_EVENT, onMessage);
			removeCustomEvent(SIDE_PANEL_OPEN_EVENT, onOpen);
			SIDE_PANEL_CLOSING_EVENTS.forEach(
				(eventName) => removeCustomEvent(eventName, onClose),
			);
			resolve(chosenWorkflowIds);
		}

		const onMessage = (event: ?Object): void => {
			if (Type.isFunction(event?.getEventId) && event.getEventId() === GROUP_SELECTION_EVENT)
			{
				chosenWorkflowIds = (Type.isArrayFilled(event.data?.workflowIds) ? event.data.workflowIds : [])
					.filter((workflowId) => Type.isStringFilled(workflowId));
			}
		};

		// the list is on the screen: from here on it is the person who ends the wait, and the limit
		// on opening it has nothing left to protect
		const onOpen = (event: ?Object): void => {
			if (openTimeoutId !== null && surface.owns(sliderOf(event)))
			{
				clearTimeout(openTimeoutId);
				openTimeoutId = null;
			}
		};

		const onClose = (event: ?Object): void => {
			if (surface.owns(sliderOf(event)))
			{
				answer();
			}
		};

		addCustomEvent(SIDE_PANEL_MESSAGE_EVENT, onMessage);
		addCustomEvent(SIDE_PANEL_OPEN_EVENT, onOpen);
		SIDE_PANEL_CLOSING_EVENTS.forEach((eventName) => addCustomEvent(eventName, onClose));

		// a list that never appeared reports nothing, and a wait for it would outlast the page: the
		// caller is then answered with nothing chosen, exactly as it is when the list is closed without
		// applying anything
		openTimeoutId = setTimeout(answer, toOpenTimeout(options?.openTimeout));

		surface.open({
			workflowIds: options.workflowIds,
			taskIds: Type.isArrayFilled(options?.taskIds) ? options.taskIds : [],
			preselectAll: true,
			groupAction: Type.isStringFilled(options?.groupAction) ? options.groupAction : '',
			maxGroupSize: Text.toInteger(options?.maxGroupSize),
		});
	});
}

/** A limit naming no time at all is no limit: the default stands. */
function toOpenTimeout(value: mixed): number
{
	const timeout = Text.toInteger(value);

	return timeout > 0 ? timeout : DEFAULT_OPEN_TIMEOUT;
}

function sliderOf(event: ?Object): ?Object
{
	return Type.isFunction(event?.getSlider) ? event.getSlider() : null;
}
