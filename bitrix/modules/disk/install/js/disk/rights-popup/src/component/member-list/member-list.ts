import { Loc } from 'main.core';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { removeMember } from '../../feature/change-members/change-members';
import { saveRights } from '../../feature/save-rights/save-rights';
import { type RightsStore, useRightsStore } from '../../model/rights/rights';
import { type RightsMember } from '../../model/rights/types';
import { MemberItem } from '../member-item/member-item';

import './member-list.css';

type SetupState = {
	store: RightsStore,
};

/**
 * The rows in the order they were added. The groups hidden in the cloud are not shown,
 * yet stay in the draft and reach the server on saving.
 */
export const MemberList = defineComponent({
	name: 'DiskRightsMemberList',
	components: {
		MemberItem,
		TextSm,
	},
	// the store is taken here, where the injection context of the component gives the pinia of the popup
	setup(): SetupState
	{
		return { store: useRightsStore() };
	},
	computed: {
		members(): RightsMember[]
		{
			return this.store.visibleMembers;
		},
		listLabel(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_LIST_LABEL') ?? '';
		},
		userColumnTitle(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_COLUMN_USER') ?? '';
		},
		levelColumnTitle(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_COLUMN_LEVEL') ?? '';
		},
	},
	methods: {
		// the selector is built anew on its next opening, so a row removed here is not picked there
		handleRemove(accessCode: string): void
		{
			if (removeMember(this.store, accessCode))
			{
				void saveRights(this.store);
			}
		},
	},
	// every row names its member and the level of the member already, so the heads are for the eye only
	template: `
		<div v-if="members.length > 0" class="disk-rights-popup-members">
			<div class="disk-rights-popup-members__head" aria-hidden="true">
				<TextSm class="disk-rights-popup-members__column">{{ userColumnTitle }}</TextSm>
				<TextSm class="disk-rights-popup-members__column">{{ levelColumnTitle }}</TextSm>
			</div>
			<ul class="disk-rights-popup-members__list" :aria-label="listLabel">
				<MemberItem
					v-for="member in members"
					:key="member.accessCode"
					:member="member"
					@remove="handleRemove"
				/>
			</ul>
		</div>
	`,
});
