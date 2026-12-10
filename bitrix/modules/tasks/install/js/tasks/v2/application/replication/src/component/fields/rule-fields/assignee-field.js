import { SidePanel } from 'main.sidepanel';

import { Avatar } from 'ui.vue3.components.avatar';
import { TextXs } from 'ui.system.typography.vue';

import { userService } from 'tasks.v2.provider.service.user-service';

/**
 * ASSIGNEE column ("Responsible"): avatar + responsible name from the template
 * settings (AC-S-010). An empty value shows "By settings".
 *
 * A known user is rendered as a profile link - the chip highlights on hover and a click
 * opens the user card in the slider, like the person cells of the other module grids.
 * A ctrl/cmd/shift click stays with the browser, so the link still opens in a new tab; a
 * middle click arrives as `auxclick` and never reaches this handler at all. The click never
 * reaches the row (it must not open the template card).
 */
// @vue/component
export const AssigneeField = {
	name: 'ReplicationAssigneeField',
	components: {
		Avatar,
		TextXs,
	},
	props: {
		rule: {
			/** @type RuleDto */
			type: Object,
			required: true,
		},
	},
	computed: {
		responsibleOptions(): Object
		{
			return {
				size: 22,
				userName: this.rule.responsible?.name ?? '',
				userpicPath: this.rule.responsible?.avatar ?? '',
			};
		},
		responsibleName(): string
		{
			return this.rule.responsible?.name ?? this.loc('TASKS_V2_REPLICATION_RESPONSIBLE_BY_SETTINGS');
		},
		// null -> the assignee is taken from the template settings, there is nobody to open
		userUrl(): ?string
		{
			const userId = Number(this.rule.responsible?.id ?? 0);

			return userId > 0 ? userService.getUrl(userId) : null;
		},
	},
	methods: {
		handleOpenUser(event: MouseEvent): void
		{
			if (this.userUrl === null || this.isBrowserClick(event))
			{
				return;
			}

			event.preventDefault();
			SidePanel.Instance.emulateAnchorClick(this.userUrl);
		},
		// a modified click is the browser's own way to open a link
		isBrowserClick(event: MouseEvent): boolean
		{
			return event.ctrlKey || event.metaKey || event.shiftKey;
		},
	},
	template: `
		<component
			:is="userUrl === null ? 'div' : 'a'"
			class="tasks-replication-assignee"
			:class="{ '--interactive': userUrl !== null }"
			:href="userUrl"
			:data-testid="'tasks-replication-assignee-' + rule.templateId"
			@click.stop="handleOpenUser"
		>
			<Avatar class="tasks-replication-assignee__avatar" :options="responsibleOptions" aria-hidden="true"/>
			<TextXs class="tasks-replication-assignee__name" wrap="truncate">{{ responsibleName }}</TextXs>
		</component>
	`,
};
