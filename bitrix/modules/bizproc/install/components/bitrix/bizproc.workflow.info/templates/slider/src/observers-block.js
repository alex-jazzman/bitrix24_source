import { Type } from 'main.core';
import { type ObserversApi, type ObserversPayload } from './observers-api';
import { type SelectUsers } from './observers-selector';
import { ObserversScenario, type ObserversState } from './observers-scenario';
import { renderObservers } from './observers-view';

export type MountObserversBlockOptions = {
	container: ?HTMLElement,
	workflowId: string,
	viewedUserId: number,
	observers: ?ObserversPayload,
	api: ObserversApi,
	loadSelectUsers: () => Promise<SelectUsers>,
};

export type ObserversMountOptions = {
	useAirDesign: boolean,
	workflowId: string,
	viewedUserId: number,
	observers: ?ObserversPayload,
	findContainer: () => ?HTMLElement,
	createApi: () => ObserversApi,
	loadSelectUsers: () => Promise<SelectUsers>,
};

/** The container of the block the template puts into the markup of the card (air/observers.php). */
export const OBSERVERS_CONTAINER_SELECTOR = '[data-role="bp-air-observers"]';

function isPayload(observers: any): boolean
{
	return Type.isPlainObject(observers) && Type.isArray(observers.items);
}

/** The selector is loaded on the first «Add» only; a failed load is asked again on the next one. */
function lazySelectUsers(loadSelectUsers: () => Promise<SelectUsers>): SelectUsers
{
	let loading: ?Promise<SelectUsers> = null;

	return (options) => {
		if (!loading)
		{
			loading = loadSelectUsers().catch((error) => {
				loading = null;

				throw error;
			});
		}

		return loading.then((selectUsers) => selectUsers(options));
	};
}

/** Mounts the block into its container; without the container or the observers of the server it does nothing. */
export function mountObserversBlock(options: MountObserversBlockOptions): ?ObserversScenario
{
	const { container, observers, workflowId, viewedUserId, api, loadSelectUsers } = options;
	if (!Type.isDomNode(container) || !isPayload(observers))
	{
		return null;
	}

	let scenario: ?ObserversScenario = null;
	const report = (error) => console.error(error);
	const handlers = {
		onAdd: (target: HTMLElement) => {
			scenario.add(target).catch(report);
		},
		onRemove: (userId: number) => {
			scenario.remove(userId).catch(report);
		},
	};

	scenario = new ObserversScenario({
		workflowId,
		viewedUserId,
		initial: { items: observers.items, canEdit: observers.canEdit === true },
		api,
		selectUsers: lazySelectUsers(loadSelectUsers),
		onChange: (state: ObserversState) => renderObservers(container, state, handlers),
	});

	renderObservers(container, scenario.getState(), handlers);

	return scenario;
}

/**
 * The mount as the card asks for it on every `init()`: in Air with the observers of the server only, and once, since a
 * group pass draws the tasks of one and the same process through `init()` again and again.
 */
export function createObserversMount(options: ObserversMountOptions): () => ?ObserversScenario
{
	let isMounted = false;
	let scenario: ?ObserversScenario = null;

	return () => {
		if (isMounted || options.useAirDesign !== true || !isPayload(options.observers))
		{
			return scenario;
		}

		isMounted = true;
		scenario = mountObserversBlock({
			container: options.findContainer(),
			workflowId: options.workflowId,
			viewedUserId: options.viewedUserId,
			observers: options.observers,
			api: options.createApi(),
			loadSelectUsers: options.loadSelectUsers,
		});

		return scenario;
	};
}
