import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { getItemIdByAccessCode, type SelectorItemId } from 'disk.rights-access-codes';

import { TestId } from '../../const/rights-popup';
import { changeMemberRight } from '../../feature/change-member-right/change-member-right';
import { saveRights } from '../../feature/save-rights/save-rights';
import { type RightsStore, useRightsStore } from '../../model/rights/rights';
import { type RightsMember } from '../../model/rights/types';
import { RightSelect } from '../right-select/right-select';

import './member-item.css';

/**
 * The icons of the members of disk.sharing-access-popup. The rights know a member by its access
 * code alone, so a user is drawn as an employee and the special codes and the site groups, which
 * have no icon of their own there, as an unknown member.
 */
export const MemberIcon = Object.freeze({
	Employee: 'employee',
	Department: 'department',
	Group: 'group',
	Unknown: 'unknown',
});

const IconByEntity: Readonly<Record<string, string>> = Object.freeze({
	user: MemberIcon.Employee,
	department: MemberIcon.Department,
	'project-access-codes': MemberIcon.Group,
});

export function getMemberIcon(accessCode: string): string
{
	const itemId: SelectorItemId | null = getItemIdByAccessCode(accessCode);

	return (itemId === null ? null : IconByEntity[itemId[0]]) ?? MemberIcon.Unknown;
}

type SetupState = {
	store: RightsStore,
	TestId: typeof TestId,
};

/**
 * A row of the rights list, as a row of the members of disk.sharing-access-popup. The server sends
 * no avatars, so the icon follows the kind of the member. A member is removed through the menu of its
 * level; a read-only row keeps its level as a label and cannot be removed.
 */
export const MemberItem = defineComponent({
	name: 'DiskRightsMemberItem',
	components: {
		RightSelect,
		TextSm,
	},
	props: {
		member: {
			type: Object as PropType<RightsMember>,
			required: true,
		},
	},
	emits: ['remove'],
	// the store is taken here, where the injection context of the component gives the pinia of the popup
	setup(): SetupState
	{
		return { store: useRightsStore(), TestId };
	},
	computed: {
		iconClass(): string
		{
			return `--${getMemberIcon(this.member.accessCode)}`;
		},
		levelTitle(): string
		{
			return this.store.getLevelTitle(this.member.taskId);
		},
		taskId: {
			get(): string
			{
				return this.member.taskId;
			},
			set(taskId: string): void
			{
				if (changeMemberRight(this.store, this.member.accessCode, taskId))
				{
					void saveRights(this.store);
				}
			},
		},
	},
	methods: {
		handleRemove(): void
		{
			this.$emit('remove', this.member.accessCode);
		},
	},
	template: `
		<li class="disk-rights-popup-member" :data-testid="TestId.row" :data-dest-id="member.accessCode">
			<span class="disk-rights-popup-member__icon" :class="iconClass"></span>
			<TextSm class="disk-rights-popup-member__name" wrap="break-words">{{ member.name }}</TextSm>
			<TextSm
				v-if="member.isReadOnly"
				class="disk-rights-popup-member__level"
				:data-testid="TestId.level"
			>{{ levelTitle }}</TextSm>
			<RightSelect v-else v-model="taskId" :memberName="member.name" @remove="handleRemove"/>
		</li>
	`,
});
