import { App as Application } from './application/app';
import { subscribeSettingsHub } from './infrastructure/pull/settings-hub-pull';

export class App
{
	static start(container: HTMLElement, bootstrap: unknown): void
	{
		Application.start(container, bootstrap, subscribeSettingsHub);
	}

	static stop(): void
	{
		Application.stop();
	}
}
export { CrmSettingsHubSidePanelLink } from './component/side-panel-link/side-panel-link';
