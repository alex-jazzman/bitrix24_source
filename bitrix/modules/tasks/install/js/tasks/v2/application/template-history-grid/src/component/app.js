import { Extension } from 'main.core';

import { ReplicationAgenda, AgendaScope, AgendaVariant, AgendaGrouping } from 'tasks.v2.component.replication-agenda';

import { HistoryGrid } from './history-grid/history-grid';

import './app.css';

const settings = Extension.getSettings('tasks.v2.application.template-history-grid');

/**
 * Template history sidepanel: mounts the agenda in drawer variant instead of the server grid
 * (Endpoint.TemplateHistoryGetGrid). The agenda runs on the section controllers, so with the section
 * disabled the window falls back to that grid: template history must not depend on the section.
 */
// @vue/component
export const App = {
	name: 'TemplateHistoryGrid',
	components: {
		ReplicationAgenda,
		HistoryGrid,
	},
	props: {
		templateId: {
			type: [Number, String],
			required: true,
		},
		templateName: {
			type: String,
			default: '',
		},
	},
	setup(): Object
	{
		return {
			AgendaScope,
			AgendaVariant,
			AgendaGrouping,
		};
	},
	data(): Object
	{
		return {
			range: { from: null, to: null },
			statusFilter: 'all',
		};
	},
	computed: {
		isAgendaAvailable(): boolean
		{
			return Boolean(settings.get('isRegularTasksSectionEnabled'));
		},
		numericTemplateId(): number
		{
			return Number(this.templateId);
		},
		// viewer timezone offset: unix + tzOffset = local time (sec)
		tzOffset(): number
		{
			return -(new Date()).getTimezoneOffset() * 60;
		},
	},
	methods: {
		handleOpenTask(taskId: number): void
		{
			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({ taskId });
		},
	},
	template: `
		<HistoryGrid v-if="!isAgendaAvailable" :templateId/>
		<div v-else class="tasks-template-history-grid-container">
			<ReplicationAgenda
				v-model:range="range"
				v-model:statusFilter="statusFilter"
				:scope="AgendaScope.Template"
				:templateId="numericTemplateId"
				:title="templateName"
				:variant="AgendaVariant.Drawer"
				:grouping="AgendaGrouping.Week"
				:tzOffset="tzOffset"
				@open-task="handleOpenTask"
			/>
		</div>
	`,
};
