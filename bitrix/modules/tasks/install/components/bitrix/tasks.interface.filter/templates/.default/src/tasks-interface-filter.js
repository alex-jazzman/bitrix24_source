import { ButtonManager } from 'ui.buttons';
import { Roles, type Params as RolesParams } from './roles';

type Params = {
	filterId: string,
	filterFieldMode?: FilterFieldModeParams,
	createNode: HTMLElement,
	roles: RolesParams,
	showPresetTourGuide: boolean,
	isV2Form: boolean,
	groupId?: number,
	analytics: Object,
	isScrum: boolean,
};

type FilterFieldModeParams = {
	fields: { [fieldId: string]: { modes: string[], union?: boolean } },
	values: { [satelliteKey: string]: string },
	presets: { [presetId: string]: { [satelliteKey: string]: string } },
};

export class TasksInterfaceFilter
{
	#params: Params;

	constructor(params: Params)
	{
		this.#params = params;

		this.#initAddButton();
		this.#initRoles();
		this.#mountFilterFieldModes();
		this.#showPresetTourGuide();
	}

	/**
	 * The single mount point of the mode control: this filter row serves every view sharing the filter, and the
	 * mode translates into filter keys regardless of the view. Runs on BX.ready, where main.ui.filter has already
	 * registered the live instance the value collector is wrapped on.
	 */
	#mountFilterFieldModes(): void
	{
		const mountData = this.#params.filterFieldMode;
		if (!mountData || !BX.Tasks.FilterFieldMode)
		{
			return;
		}

		// The manager is owned by the registry of the extension, one per filter id.
		BX.Tasks.FilterFieldMode.mount({
			filterId: this.#params.filterId,
			fields: mountData.fields,
			values: mountData.values,
			presets: mountData.presets,
		});
	}

	#initAddButton(): void
	{
		if (!this.#params.isV2Form || !this.#params.createNode)
		{
			return;
		}

		const button = ButtonManager.createFromNode(this.#params.createNode);

		const loadCard = top.BX.Runtime.loadExtension('tasks.v2.application.task-card');
		button.getMainButton().bindEvent('click', async () => {
			const { TaskCard } = await loadCard;

			TaskCard.showCompactCard({
				groupId: this.#params.groupId,
				analytics: this.#params.analytics,
				...(this.#params.isScrum ? { deadlineTs: 0 } : {}),
			});
		});
	}

	#initRoles(): void
	{
		new Roles(this.#params.roles);
	}

	#showPresetTourGuide(): void
	{
		if (!this.#params.showPresetTourGuide)
		{
			return;
		}

		BX.Tasks.Preset.Aha = new BX.Tasks.Preset({
			filterId: this.#params.filterId,
		});
		BX.Tasks.Preset.Aha.payAttention();
	}
}
