import
{
	BitrixVue,
	markRaw,
}
	from 'ui.vue3';
import
{
	NavigationBar,
}
	from './components/navigation-bar';
export class NavigationApp
{
	#application = null;
	constructor(controller)
	{
		this.#application = BitrixVue.createApp(
			{
				name: 'CrmTimelineNavigationApp',
				components:
			{
				NavigationBar,
			},
				data()
				{
					return {
						controller: markRaw(controller),
					};
				},
				template: '<NavigationBar :controller="controller"/>',
			},
		);
	}

	mount(target)
	{
		this.#application.mount(target);
	}

	unmount()
	{
		this.#application.unmount();
	}
}
