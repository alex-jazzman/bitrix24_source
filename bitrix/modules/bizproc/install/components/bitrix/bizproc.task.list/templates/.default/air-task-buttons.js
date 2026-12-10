import { Dom, Runtime, Type } from 'main.core';

const CONTAINER_SELECTOR = '[data-role="bp-air-task-buttons"]';
const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';

type AirTaskButton = {
	NAME: string,
	VALUE: any,
	TEXT: string,
	TARGET_USER_STATUS: number,
	STYLE?: string,
};

type AirTaskData = {
	id: number,
	name: string,
	url: string,
	isInline: boolean,
	defaultAction: 'popup' | 'link',
	targetUserId: number,
	buttons: Array<AirTaskButton>,
};

type MountOptions = {
	gridId: string,
	reloadGrid: () => void,
};

/**
 * Draws the decision buttons of the running tasks of the list in the Air view: the server leaves a container with
 * the data of the task in a row, the view of bizproc.task draws the buttons in it. A container is drawn once, so the
 * list mounts at every update of the grid.
 */
export function mountAirTaskButtons(root: HTMLElement, options: MountOptions): Promise<void>
{
	const containers = [...root.querySelectorAll(`${CONTAINER_SELECTOR}:not([${MOUNTED_ATTRIBUTE}])`)];
	const mounts: Array<[HTMLElement, AirTaskData]> = [];
	for (const container of containers)
	{
		// the mark goes first: the next update of the grid must not draw the buttons a second time while they load
		Dom.attr(container, MOUNTED_ATTRIBUTE, 'Y');

		const task = readTask(container);
		if (task)
		{
			mounts.push([container, task]);
		}
	}

	if (mounts.length === 0)
	{
		return Promise.resolve();
	}

	return Runtime.loadExtension('bizproc.task').then(({ InlineTaskView, Task }) => {
		for (const [container, task] of mounts)
		{
			const view = new InlineTaskView({
				task: new Task({
					id: task.id,
					name: task.name,
					url: task.url,
					isInline: task.isInline,
					controls: {
						buttons: task.buttons.map((button) => ({
							...button,
							onclick: createDecisionHandler(task, button, options.gridId),
						})),
					},
				}),
				useAirDesign: true,
				onDefaultButtonClick: createDefaultButtonHandler(task, options.reloadGrid),
			});

			const node = view.render();
			if (Type.isDomNode(node))
			{
				Dom.append(node, container);
			}
		}
	});
}

function readTask(container: HTMLElement): ?AirTaskData
{
	let task = null;
	try
	{
		task = JSON.parse(container.dataset.task ?? '');
	}
	catch
	{
		return null;
	}

	if (!Type.isPlainObject(task) || !Type.isInteger(task.id) || task.id <= 0)
	{
		return null;
	}

	return {
		id: task.id,
		name: Type.isString(task.name) ? task.name : '',
		url: Type.isString(task.url) ? task.url : '',
		isInline: task.isInline === true,
		defaultAction: task.defaultAction === 'link' ? 'link' : 'popup',
		targetUserId: Type.isInteger(task.targetUserId) ? task.targetUserId : 0,
		buttons: Type.isArray(task.buttons)
			? task.buttons.filter((button) => Type.isPlainObject(button) && Type.isStringFilled(button.NAME))
			: [],
	};
}

/**
 * The decision answers the task as the legacy button of the row did. The view calls it with the node of the Air
 * button as the context, so the button shows the wait.
 */
function createDecisionHandler(task: AirTaskData, button: AirTaskButton, gridId: string): (event: MouseEvent) => void
{
	return function answer(): void {
		BX.Bizproc.doInlineTask(
			{
				TASK_ID: task.id,
				[button.NAME]: button.VALUE,
			},
			() => BX.Main.gridManager.reload(gridId),
			this,
		);
	};
}

/** «Приступить» opens the legacy window of the task; a task that has a page of its own is left to its link. */
function createDefaultButtonHandler(
	task: AirTaskData,
	reloadGrid: () => void,
): ?(event: MouseEvent, node: HTMLElement) => void
{
	if (task.defaultAction === 'link')
	{
		return null;
	}

	return (event: MouseEvent, node: HTMLElement): void => {
		BX.Bizproc.showTaskPopup(task.id, reloadGrid, task.targetUserId, node);
	};
}
