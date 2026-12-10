import
{
	Dom,
	Type,
}
	from 'main.core';
import
{
	NavigationApp,
}
	from '../app';
import
{
	createViewId,
}
	from '../model/navigation-snapshot.ts';
import
{
	NavigationController,
}
	from './controller';
export class NavigationIntegrator
{
	static integrate(options)
	{
		if (!options || options.available !== true)
		{
			return null;
		}
		const manager = this.#resolveManager(options);
		if (!manager)
		{
			setTimeout(() => this.integrate(options), 100);

			return null;
		}
		const history = manager.getHistory?.();
		const schedule = manager.getSchedule?.();
		if (!history || !schedule)
		{
			return null;
		}
		const target = this.#resolveMountNode(options, history, schedule);
		if (!target)
		{
			return null;
		}
		const viewId = this.#resolveViewId(options);
		const controller = new NavigationController({
			...options,
			viewId,
		}, history);
		history.setNavigationDelegate(controller);
		const app = new NavigationApp(controller);
		app.mount(target);
		controller.setOnNative(() => {
			app.unmount();
			Dom.removeClass(target, 'crm-entity-stream-section');
			Dom.removeClass(target.closest('.crm-entity-stream-container-list'), 'crm-timeline-navigation-host');
			controller.destroy();
		});
		controller.start().catch(() => {});

		return {
			app,
			controller,
		};
	}

	static #resolveManager(options)
	{
		const ns = window?.BX?.Crm?.Timeline?.Manager;
		if (!ns || !Type.isStringFilled(options.managerId) || !Type.isFunction(ns.getById))
		{
			return null;
		}
		const manager = ns.getById(options.managerId);
		if (!manager)
		{
			return null;
		}

		return manager.getOwnerTypeId?.() === options.entityTypeId && manager.getOwnerId?.() === options.entityId
			? manager
			: null;
	}

	static #resolveMountNode(options, history, schedule)
	{
		const id = `crm-timeline-navigation-${options.managerId}-${options.entityTypeId}-${options.entityId}`;
		const node = document.getElementById(id);
		const historyNode = history.getWrapper?.() ?? document.getElementById('timeline-filter')?.parentElement;
		const scheduleNode = schedule.getWrapper?.();
		if (
			!node || !historyNode?.parentElement
			|| (scheduleNode && scheduleNode.parentElement !== historyNode.parentElement)
		)
		{
			return null;
		}
		Dom.insertBefore(node, historyNode);
		Dom.addClass(node, 'crm-entity-stream-section');
		Dom.addClass(node.closest('.crm-entity-stream-container-list'), 'crm-timeline-navigation-host');

		return node;
	}

	static #resolveViewId(options)
	{
		const key = [
			'crmTimelineNavigation',
			options.managerId,
			options.entityTypeId,
			options.entityId,
			options.scopeId,
		].join(':');
		const state = Type.isPlainObject(history.state) ? history.state
			: {};
		const isReload = performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
		if (isReload && Type.isStringFilled(state[key]))
		{
			return state[key];
		}
		const viewId = createViewId();
		history.replaceState({
			...state,
			[key]: viewId,
		}, document.title);

		return viewId;
	}
}
