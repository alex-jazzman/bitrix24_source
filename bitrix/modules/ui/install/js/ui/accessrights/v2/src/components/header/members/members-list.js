import { SingleMember } from './single-member';

export const MembersList = {
	name: 'MembersList',
	components: { SingleMember },
	props: {
		members: {
			/** @type MemberCollection */
			type: Map,
			required: true,
		},
	},
	mounted()
	{
		void this.$nextTick(() => {
			// the keyboard user lands in the list, so Esc closes it right away
			this.$refs.list?.focus({ preventScroll: true });
		});
	},
	methods: {
		contains(element: ?Element): boolean
		{
			return Boolean(element) && this.$el.contains(element);
		},
	},
	template: `
		<ul ref="list" class="ui-access-rights-v2-members-list" tabindex="-1">
			<li
				v-for="[accessCode, member] in members"
				:key="accessCode"
				class="ui-access-rights-v2-members-list-item"
			>
				<SingleMember :access-code="accessCode" :member="member"/>
				<span class="ui-access-rights-v2-members-list-name" :title="member.name">{{ member.name }}</span>
			</li>
		</ul>
	`,
};
