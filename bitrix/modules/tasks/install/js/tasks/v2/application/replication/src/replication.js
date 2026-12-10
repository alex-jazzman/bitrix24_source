import { Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { BitrixVue, type VueCreateAppResult } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { EventName } from 'tasks.v2.const';
import { idUtils } from 'tasks.v2.lib.id-utils';

import { App } from './component/app';

const GridUpdateDebounceDelay = 500;
const TemplateEvents = Object.freeze([
	EventName.TemplateAdded,
	EventName.TemplateBeforeUpdate,
]);
const TemplatePullCommand = Object.freeze({
	Add: 'template_add',
});

export type ReplicationRights = {
	canCreate: boolean,
};

export type Params = {
	gridId: string,
	userId: number,
	rights?: ReplicationRights,
	roleId?: string,
	replicateActive?: boolean,
	period?: string,
	scheduleEnabled?: boolean,
	tzOffset?: number,
	periodPanelId?: string,
	graphSwitchId?: string,
	sectionSettings?: Object,
	settingsButtonId?: string,
};

type ReplicationInstance = {
	reloadGrid: () => Promise<void>,
	updateGridRows: (templateIds: number[]) => Promise<void>,
};

export class Replication
{
	#application: ?VueCreateAppResult = null;
	#instance: ?ReplicationInstance = null;
	#params: Params;
	#pendingTemplateIds: Set<number> = new Set();
	#pendingGridReload: boolean = false;
	#isGridUpdateRunning: boolean = false;
	#updateGridDebounced: () => void;

	constructor(params: Params)
	{
		this.#params = params;
		this.#updateGridDebounced = Runtime.debounce(
			() => {
				void this.#flushGridUpdates();
			},
			GridUpdateDebounceDelay,
		);
	}

	mount(container: HTMLElement): void
	{
		this.#application = this.#mountApplication(container);
		TemplateEvents.forEach((eventName: string) => {
			EventEmitter.subscribe(eventName, this.#handleTemplatePull);
		});
		EventEmitter.subscribe(EventName.ReplicationTaskUpdated, this.#handleReplicationTaskPull);

		void Runtime.loadExtension('tasks.v2.core').then(({ Core }) => Core.init());
	}

	unmount(): void
	{
		TemplateEvents.forEach((eventName: string) => {
			EventEmitter.unsubscribe(eventName, this.#handleTemplatePull);
		});
		EventEmitter.unsubscribe(EventName.ReplicationTaskUpdated, this.#handleReplicationTaskPull);

		this.#application?.unmount();
		this.#application = null;
		this.#instance = null;
		this.#pendingTemplateIds.clear();
		this.#pendingGridReload = false;
	}

	#mountApplication(container: HTMLElement): VueCreateAppResult
	{
		const application = BitrixVue.createApp(App, this.#params);

		application.mixin(locMixin);
		this.#instance = application.mount(container);

		return application;
	}

	#handleTemplatePull = (event: BaseEvent): void => {
		const { source, command, template } = event.getData();
		if (source !== 'pull')
		{
			return;
		}

		if (command === TemplatePullCommand.Add)
		{
			this.#pendingGridReload = true;
		}
		else
		{
			const templateId = Number(idUtils.unbox(template?.id));
			if (templateId > 0)
			{
				this.#pendingTemplateIds.add(templateId);
			}
			else
			{
				this.#pendingGridReload = true;
			}
		}

		this.#updateGridDebounced();
	};

	#handleReplicationTaskPull = (event: BaseEvent): void => {
		const { source, templateId } = event.getData();
		if (source !== 'pull')
		{
			return;
		}

		const normalizedTemplateId = Number(templateId);
		if (Number.isInteger(normalizedTemplateId) && normalizedTemplateId > 0)
		{
			this.#pendingTemplateIds.add(normalizedTemplateId);
			this.#updateGridDebounced();
		}
	};

	async #flushGridUpdates(): Promise<void>
	{
		if (this.#isGridUpdateRunning)
		{
			return;
		}

		const templateIds = [...this.#pendingTemplateIds];
		const requiresReload = this.#pendingGridReload;

		this.#pendingTemplateIds.clear();
		this.#pendingGridReload = false;

		if (!requiresReload && templateIds.length === 0)
		{
			return;
		}

		this.#isGridUpdateRunning = true;

		try
		{
			if (requiresReload)
			{
				await this.#instance?.reloadGrid();
			}
			else
			{
				await this.#instance?.updateGridRows(templateIds);
			}
		}
		catch (error)
		{
			console.error('Replication realtime update failed', error);
			await this.#instance?.reloadGrid();
		}
		finally
		{
			this.#isGridUpdateRunning = false;

			if (this.#pendingGridReload || this.#pendingTemplateIds.size > 0)
			{
				void this.#flushGridUpdates();
			}
		}
	}
}
