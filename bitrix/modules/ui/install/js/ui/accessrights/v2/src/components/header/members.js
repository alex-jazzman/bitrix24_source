import { type PopupOptions } from 'main.popup';
import { Popup } from 'ui.vue3.components.popup';
import { mapGetters } from 'ui.vue3.vuex';

import type { MemberCollection } from '../../store/model/user-groups-model';
import { MembersList } from './members/members-list';
import { Selector } from './members/selector';
import { SingleMember } from './members/single-member';

const MAX_SHOWN_MEMBERS = 5;

export const Members = {
	name: 'Members',
	components: { SingleMember, Selector, Popup, MembersList },
	props: {
		userGroup: {
			/** @type UserGroup */
			type: Object,
			required: true,
		},
	},
	data(): Object {
		return {
			isSelectorShown: false,
			isSelectedMembersPopupShown: false,
			isMembersListShown: false,
		};
	},
	popup: null,
	computed: {
		shownMembers(): MemberCollection
		{
			if (this.userGroup.members.size <= MAX_SHOWN_MEMBERS)
			{
				return this.userGroup.members;
			}

			const shownKeyValuePairs = [...this.userGroup.members].slice(0, MAX_SHOWN_MEMBERS);

			return new Map(shownKeyValuePairs);
		},
		notShownMembersCount(): number
		{
			if (this.userGroup.members.size > MAX_SHOWN_MEMBERS)
			{
				return this.userGroup.members.size - MAX_SHOWN_MEMBERS;
			}

			return 0;
		},
		bindNode(): HTMLElement
		{
			return this.$refs.container;
		},
		...mapGetters({
			isUserGroupManagementDisabled: 'application/isUserGroupManagementDisabled',
		}),
		isReadOnly(): boolean
		{
			return this.userGroup.isReadOnly === true;
		},
		canChangeMembers(): boolean
		{
			return !this.isReadOnly && !this.isUserGroupManagementDisabled;
		},
		canViewMembersList(): boolean
		{
			return this.isUserGroupManagementDisabled && this.userGroup.members.size > 0;
		},
		membersButtonLabel(): string
		{
			const names = [...this.shownMembers.values()]
				.map((member) => member.name)
				.filter((name) => Boolean(name))
			;
			if (this.notShownMembersCount > 0)
			{
				names.push(`+ ${this.notShownMembersCount}`);
			}

			return names.join(', ');
		},
		membersListPopupOptions(): PopupOptions
		{
			return {
				bindElement: this.$refs.membersButton,
				autoHide: true,
				closeByEsc: true,
				cacheable: false,
				className: 'ui-access-rights-v2-members-list-popup',
			};
		},
	},
	methods: {
		handleClick(): void
		{
			if (!this.canChangeMembers)
			{
				return;
			}

			this.isSelectorShown = true;
		},
		showMembersList(): void
		{
			this.isMembersListShown = true;
		},
		onMembersListClose(): void
		{
			const focused = document.activeElement;
			const isFocusLeftInList = !focused || focused === document.body || this.$refs.membersList?.contains(focused);

			this.isMembersListShown = false;
			if (isFocusLeftInList)
			{
				// a click on another control keeps its focus, Esc returns the focus to the members
				this.$refs.membersButton?.focus({ preventScroll: true });
			}
		},
	},
	template: `
		<div ref="container" class="ui-access-rights-v2-members-container" @click="handleClick">
			<button
				v-if="canViewMembersList"
				ref="membersButton"
				type="button"
				class="ui-access-rights-v2-members ui-access-rights-v2-members-button"
				:aria-label="membersButtonLabel"
				:aria-expanded="isMembersListShown ? 'true' : 'false'"
				@click.stop="showMembersList"
			>
				<SingleMember
					v-for="[accessCode, member] in shownMembers"
					:key="accessCode"
					:access-code="accessCode"
					:member="member"
				/>
				<span v-if="notShownMembersCount > 0" class="ui-access-rights-v2-members-more">
					+ {{ notShownMembersCount }}
				</span>
			</button>
			<div v-else-if="userGroup.members.size > 0" class='ui-access-rights-v2-members'>
				<SingleMember
					v-for="[accessCode, member] in shownMembers"
					:key="accessCode"
					:access-code="accessCode"
					:member="member"
				/>
				<span v-if="notShownMembersCount > 0" class="ui-access-rights-v2-members-more">
					+ {{ notShownMembersCount }}
				</span>
			</div>
			<div
				v-if="canChangeMembers"
				class='ui-access-rights-v2-members-item ui-access-rights-v2-members-item-add'
				:class="{
					'--show-always': userGroup.members.size <= 0,
					'--has-siblings': userGroup.members.size > 0,
				}"
			>
				<div class="ui-icon-set --plus-m"></div>
			</div>
			<Selector
				v-if="isSelectorShown"
				:user-group="userGroup"
				:bind-node="bindNode"
				@close="isSelectorShown = false"
			/>
			<Popup
				v-if="isMembersListShown"
				:options="membersListPopupOptions"
				@close="onMembersListClose"
			>
				<MembersList ref="membersList" :members="userGroup.members"/>
			</Popup>
		</div>
	`,
};
