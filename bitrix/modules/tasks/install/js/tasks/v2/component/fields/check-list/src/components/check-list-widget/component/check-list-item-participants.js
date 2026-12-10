import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { tooltip } from 'tasks.v2.component.elements.hint';
import { UserAvatarList } from 'tasks.v2.component.elements.user-avatar-list';
import { type UserModel } from 'tasks.v2.model.users';

import './check-list-item-participants.css';

const participantTypes = Object.freeze({
	accomplices: {
		icon: Outline.GROUP,
		iconHint: 'TASKS_V2_CHECK_LIST_ITEM_ACCOMPLICES_ICON_HINT',
		label: 'TASKS_V2_CHECK_LIST_ITEM_ACCOMPLICES_EDIT_LABEL',
		testId: 'tasks-check-list-item-accomplices',
		buttonTestId: 'tasks-check-list-item-accomplices-btn',
	},
	auditors: {
		icon: Outline.OBSERVER,
		iconHint: 'TASKS_V2_CHECK_LIST_ITEM_AUDITORS_ICON_HINT',
		label: 'TASKS_V2_CHECK_LIST_ITEM_AUDITORS_EDIT_LABEL',
		testId: 'tasks-check-list-item-auditors',
		buttonTestId: 'tasks-check-list-item-auditors-btn',
	},
});

// @vue/component
export const CheckListItemParticipants = {
	name: 'CheckListItemParticipants',
	components: {
		BIcon,
		UserAvatarList,
	},
	directives: { hint },
	inject: {
		checkListItemParticipants: { default: null },
	},
	props: {
		/** @type {import('tasks.v2.model.check-list').CheckListModel} */
		item: {
			type: Object,
			required: true,
		},
		/** @type {import('../../../lib/check-list-participant-service').ParticipantType} */
		type: {
			type: String,
			required: true,
		},
	},
	computed: {
		typeMeta(): { icon: string, iconHint: string, label: string, testId: string, buttonTestId: string }
		{
			return participantTypes[this.type];
		},
		users(): UserModel[]
		{
			return this.item[this.type] ?? [];
		},
		interactive(): boolean
		{
			if (this.item.groupMode?.active === true)
			{
				return false;
			}

			return this.checkListItemParticipants?.isAvailable(this.item, this.type) === true;
		},
		testId(): string
		{
			return this.interactive ? this.typeMeta.buttonTestId : this.typeMeta.testId;
		},
		isSelectorOpen(): boolean
		{
			return this.checkListItemParticipants?.isSelectorOpen(this.item.id, this.type) === true;
		},
		ariaLabel(): string
		{
			return this.loc(this.typeMeta.label, {
				'#USERS#': this.users.map((user: UserModel) => user.name).join(', '),
			});
		},
		roleName(): string
		{
			return this.loc(this.typeMeta.iconHint);
		},
		iconTooltip(): Function
		{
			return (): HintParams => tooltip({
				text: this.roleName,
				popupOptions: {
					offsetLeft: this.$refs.iconZone.offsetWidth / 2,
					offsetTop: 0,
				},
			});
		},
	},
	methods: {
		handleClick(event: PointerEvent): void
		{
			if (!this.interactive)
			{
				return;
			}

			event.stopPropagation();

			this.checkListItemParticipants.open({
				itemId: this.item.id,
				type: this.type,
				node: this.$el,
			});
		},
	},
	template: `
		<component
			:is="interactive ? 'button' : 'div'"
			class="check-list-widget-item-attach-users-list"
			:class="{ '--interactive': interactive }"
			:type="interactive ? 'button' : null"
			:data-testid="testId"
			:aria-haspopup="interactive ? 'dialog' : null"
			:aria-expanded="interactive ? String(isSelectorOpen) : null"
			:aria-label="interactive ? ariaLabel : null"
			@click="handleClick"
		>
			<span class="check-list-widget-item-attach-users-icon" ref="iconZone" v-hint="iconTooltip">
				<BIcon
					:name="typeMeta.icon"
					:role="interactive ? null : 'img'"
					:aria-label="interactive ? null : roleName"
					:aria-hidden="interactive ? 'true' : null"
				/>
			</span>
			<UserAvatarList :users :withPopup="!interactive"/>
		</component>
	`,
};
