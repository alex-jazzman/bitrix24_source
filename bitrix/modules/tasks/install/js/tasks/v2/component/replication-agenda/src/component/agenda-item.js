import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';

import { Label } from 'ui.system.label.vue';
import { LabelStyle, LabelSize } from 'ui.system.label';
import { TextMd, Text2Xs, Text3Xs } from 'ui.system.typography.vue';

import { UserAvatar, UserAvatarSize } from 'tasks.v2.component.elements.user-avatar';

import {
	AgendaEffStatus,
	AgendaScope,
	AgendaVariant,
	effStatus,
	isRealizedItem,
	AgendaStatusColor,
	AgendaStatusLocMessage,
} from '../lib/agenda-const';
import { dateLabel, fullDateLabel, timeLabel } from '../lib/agenda';

const SECONDS_IN_DAY = 86400;

const NODE_ICON = Object.freeze({
	[AgendaEffStatus.Completed]: Solid.CHECK,
	[AgendaEffStatus.Created]: Solid.REPEAT,
	[AgendaEffStatus.Planned]: Outline.CLOCK,
	[AgendaEffStatus.Error]: Solid.CROSS,
});

const STATUS_LABEL_STYLE = Object.freeze({
	[AgendaEffStatus.Completed]: LabelStyle.TINTED_SUCCESS,
	[AgendaEffStatus.Created]: LabelStyle.TINTED,
	[AgendaEffStatus.Planned]: LabelStyle.TINTED_NO_ACCENT,
	[AgendaEffStatus.Error]: LabelStyle.TINTED_ALERT,
});

/**
 * One agenda entry (DTO-AG1). The interactive root is shared by all variants;
 * panel/drawer and popover only differ in presentation.
 */
// @vue/component
export const AgendaItem = {
	name: 'ReplicationAgendaItem',
	components: {
		BIcon,
		Label,
		TextMd,
		Text2Xs,
		Text3Xs,
		UserAvatar,
	},
	props: {
		item: {
			/** @type {{ when, templateId, name, status, taskId, completed, assignee }} */
			type: Object,
			required: true,
		},
		scope: {
			type: String,
			required: true,
		},
		variant: {
			type: String,
			default: AgendaVariant.Panel,
		},
		canOpenRule: {
			type: Boolean,
			default: false,
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
	},
	emits: ['open'],
	setup(): Object
	{
		return {
			AgendaScope,
			UserAvatarSize,
			LabelSize,
			Outline,
		};
	},
	computed: {
		eff(): string
		{
			return effStatus(this.item);
		},
		clickable(): boolean
		{
			return isRealizedItem(this.item) || this.opensTemplate;
		},
		// A planned entry opens its rule only when the container allows that navigation.
		// The popover is a hover preview and never navigates to the rule, whatever the container asks for.
		opensTemplate(): boolean
		{
			return this.canOpenRule
				&& !this.isPopover
				&& this.eff === AgendaEffStatus.Planned
				&& Boolean(this.item.templateId);
		},
		nodeIcon(): string
		{
			return NODE_ICON[this.eff];
		},
		nodeIconSize(): number
		{
			return this.isDrawer ? 18 : 16;
		},
		labelStyle(): string
		{
			return STATUS_LABEL_STYLE[this.eff];
		},
		statusColor(): string
		{
			return AgendaStatusColor[this.eff] ?? '';
		},
		statusText(): string
		{
			return this.loc(AgendaStatusLocMessage[this.eff] ?? '');
		},
		dateText(): string
		{
			return dateLabel(this.item.when, this.tzOffset);
		},
		popoverDateText(): string
		{
			return fullDateLabel(Number(this.item.when), this.tzOffset);
		},
		timeText(): string
		{
			return timeLabel(this.item.when);
		},
		isPopover(): boolean
		{
			return this.variant === AgendaVariant.Popover;
		},
		isDrawer(): boolean
		{
			return this.variant === AgendaVariant.Drawer;
		},
		showName(): boolean
		{
			return this.scope === AgendaScope.Section;
		},
		mainText(): string
		{
			if (this.showName)
			{
				return this.item.name;
			}

			// the drawer row carries the time inline with the date, the panel row keeps it in the meta line
			return this.isDrawer ? `${this.dateText} · ${this.timeText}` : this.dateText;
		},
		mainTextComponent(): string
		{
			return this.isDrawer ? 'TextMd' : 'Text2Xs';
		},
		isToday(): boolean
		{
			return this.viewerDay === this.today;
		},
		isFuture(): boolean
		{
			return this.viewerDay > this.today;
		},
		viewerDay(): number
		{
			return Math.floor((Number(this.item.when) + this.tzOffset) / SECONDS_IN_DAY);
		},
		today(): number
		{
			return Math.floor((Date.now() / 1000 + this.tzOffset) / SECONDS_IN_DAY);
		},
		assignee(): ?Object
		{
			return this.item.assignee ?? null;
		},
		itemTestId(): ?string
		{
			if (!this.clickable)
			{
				return null;
			}

			const taskId = this.normalizePositiveInteger(this.item.taskId);
			if (taskId !== null)
			{
				return `tasks-replication-agenda-item-task-${taskId}`;
			}

			const templateId = this.normalizePositiveInteger(this.item.templateId);
			const when = this.normalizePositiveInteger(this.item.when);
			if (templateId === null || when === null)
			{
				return null;
			}

			return `tasks-replication-agenda-item-template-${templateId}-${when}`;
		},
	},
	methods: {
		normalizePositiveInteger(value: mixed): ?number
		{
			const normalized = Number(value);

			return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
		},
		handleClick(): void
		{
			if (this.clickable)
			{
				this.$emit('open', this.item);
			}
		},
	},
	template: `
		<Component
			:is="clickable ? 'button' : 'div'"
			class="tasks-replication-agenda-item"
			:class="{ '--clickable': clickable, '--section': showName, ['--' + eff]: true }"
			:type="clickable ? 'button' : undefined"
			:data-testid="itemTestId"
			:data-agenda-item-today="isToday ? 'true' : undefined"
			:data-agenda-item-future="isFuture ? 'true' : undefined"
			@click="handleClick"
		>
			<template v-if="isPopover">
				<span
					class="tasks-replication-agenda-item__dot"
					:style="{ background: statusColor }"
					aria-hidden="true"
				></span>
				<span class="tasks-replication-agenda-item__link">
					<Text2Xs class="tasks-replication-agenda-item__date">{{ popoverDateText }}</Text2Xs>
					<Text2Xs class="tasks-replication-agenda-item__time">{{ timeText }}</Text2Xs>
				</span>
				<Text2Xs class="tasks-replication-agenda-item__status">{{ statusText }}</Text2Xs>
				<span class="tasks-replication-agenda-item__chevron">
					<BIcon v-if="clickable" :name="Outline.CHEVRON_RIGHT_S" :size="16" aria-hidden="true"/>
				</span>
			</template>
			<template v-else>
				<span class="tasks-replication-agenda-item__node" :class="'--' + eff">
					<BIcon :name="nodeIcon" :size="nodeIconSize" :color="statusColor" aria-hidden="true"/>
				</span>
				<span class="tasks-replication-agenda-item__body">
					<Component
						:is="mainTextComponent"
						:class="showName
							? 'tasks-replication-agenda-item__name'
							: 'tasks-replication-agenda-item__date'
						"
						wrap="truncate"
					>{{ mainText }}</Component>
					<span class="tasks-replication-agenda-item__meta">
						<Text3Xs v-if="!isDrawer" class="tasks-replication-agenda-item__time">{{ timeText }}</Text3Xs>
						<Label
							class="tasks-replication-agenda-item__status"
							:style="labelStyle"
							:size="LabelSize.XS"
							:value="statusText"
						/>
					</span>
				</span>
				<UserAvatar
					v-if="assignee"
					class="tasks-replication-agenda-item__avatar"
					:src="assignee.avatar || ''"
					:size="UserAvatarSize.S"
					aria-hidden="true"
				/>
				<span v-if="clickable" class="tasks-replication-agenda-item__chevron">
					<BIcon :name="Outline.CHEVRON_RIGHT_S" :size="16" aria-hidden="true"/>
				</span>
			</template>
		</Component>
	`,
};
