import { Loc, Reflection } from 'main.core';
import { App } from 'ui.accessrights.v2';
import { MessageBox } from 'ui.dialogs.messagebox';

type PermissionConfigOptions = {
	additionalSaveParams?: Object,
};
type SaveError = { code?: string };
type SaveResponse = { errors?: Array<SaveError> };

const MANUAL_START_CONFIRMATION_REQUIRED = 'BIZPROC_MANUAL_START_CONFIRMATION_REQUIRED';

export class ConfigPermissions
{
	#options: PermissionConfigOptions;
	#app: App | null = null;
	#isManualStartRightsConfirmed: boolean = false;

	constructor(options: PermissionConfigOptions)
	{
		const configPermissions = this;
		const additionalSaveParams = { ...options.additionalSaveParams };
		Object.defineProperty(additionalSaveParams, 'manualStartRightsConfirmed', {
			enumerable: true,
			get(): boolean | undefined {
				return configPermissions.#isManualStartRightsConfirmed || undefined;
			},
		});

		this.#options = {
			...options,
			additionalSaveParams,
			isSaveErrorHandled: (response: SaveResponse): boolean => {
				return response.errors?.some(({ code }) => code === MANUAL_START_CONFIRMATION_REQUIRED) ?? false;
			},
		};
	}

	draw(): ConfigPermissions
	{
		this.#app = new App(this.#options);
		this.#app.draw();

		return this;
	}

	sendActionRequest(): Promise<mixed>
	{
		const app = this.#app;
		if (app === null)
		{
			return Promise.reject(new Error('ConfigPermissions is not drawn'));
		}

		return app.sendActionRequest().catch((response: SaveResponse) => {
			const confirmation = response.errors?.find(({ code }) => code === MANUAL_START_CONFIRMATION_REQUIRED);
			if (!confirmation)
			{
				return Promise.reject(response);
			}

			return this.#confirmManualStartRights().then((isConfirmed) => {
				if (!isConfirmed)
				{
					return undefined;
				}

				this.#isManualStartRightsConfirmed = true;

				return app.sendActionRequest();
			});
		});
	}

	fireEventReset(): void
	{
		this.#app?.fireEventReset();
	}

	#confirmManualStartRights(): Promise<boolean>
	{
		return new Promise((resolve) => {
			MessageBox.confirm(
				Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_PROMPT'),
				Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_TITLE'),
				() => {
					resolve(true);

					return true;
				},
				Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_SAVE'),
				() => {
					resolve(false);

					return true;
				},
			);
		});
	}
}

Reflection.namespace('BX.Bizproc').ConfigPermissions = ConfigPermissions;
