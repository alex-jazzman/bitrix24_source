import { Loc, Type } from 'main.core';
import { Center } from 'ui.notification';
import { BitrixVue } from 'ui.vue3';

import { CrmSettingsHubRoot } from '../component/root/root';
import { createNavigationContext, navigationContextKey } from '../context/navigation';
import { hydrateSettingsHubBootstrap } from '../infrastructure/service/navigation/mappers';
import { type UpdateErrorKind } from '../feature/update-setting/update-setting';
import { RefreshCoordinator } from '../feature/realtime/refresh-coordinator';
import { SettingsService } from '../infrastructure/service/settings/settings-service';

type Subscribe = (onChanged: (eventId: string | null) => void) => () => void;

export class App
{
	static #application: ReturnType<typeof BitrixVue.createApp> | null = null;
	static #coordinator: RefreshCoordinator | null = null;
	static #unsubscribe: (() => void) | null = null;

	static start(container: HTMLElement, bootstrap: unknown, subscribe: Subscribe): void
	{
		if (!Type.isElementNode(container))
		{
			throw new TypeError('App.start expects an existing DOM element');
		}

		const { settings: settingsState, navigation, features } = hydrateSettingsHubBootstrap(bootstrap);
		const navigationContext = createNavigationContext(navigation);
		const settingsService = new SettingsService();
		this.stop();
		const coordinator = new RefreshCoordinator(() => settingsService.get());
		this.#coordinator = coordinator;
		const application = BitrixVue.createApp(CrmSettingsHubRoot, {
			settingsState,
			capabilitiesEnabled: features.capabilitiesEnabled,
			settingsService,
			refreshCoordinator: coordinator,
			onUpdateError: (kind: UpdateErrorKind): void => {
				if (kind === 'refresh')
				{
					Center.notify({
						id: 'crm-settings-hub-presentation-reload',
						content: Loc.getMessage('CRM_SETTINGS_HUB_PRESENTATION_RELOAD') ?? '',
						autoHideDelay: 0,
						actions: [{
							id: 'reload',
							title: Loc.getMessage('CRM_SETTINGS_HUB_RELOAD') ?? '',
							testId: 'crm-settings-hub-presentation-reload-action',
							events: {
								click: (): void => window.location.reload(),
							},
						}],
					});

					return;
				}

				Center.notify({
					content: Loc.getMessage('CRM_SETTINGS_HUB_SAVE_ERROR') ?? '',
					autoHideDelay: 5000,
				});
			},
		});
		application.provide(navigationContextKey, navigationContext);
		this.#application = application;

		try
		{
			application.mount(container);
		}
		catch (error)
		{
			this.stop();

			throw error;
		}

		try
		{
			this.#unsubscribe = subscribe((eventId) => coordinator.onSignal(eventId));
		}
		catch
		{
			this.#unsubscribe = null;
		}
	}

	static stop(): void
	{
		try
		{
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.#coordinator?.dispose();
			this.#coordinator = null;
			this.#application?.unmount();
		}
		finally
		{
			this.#application = null;
		}
	}
}
