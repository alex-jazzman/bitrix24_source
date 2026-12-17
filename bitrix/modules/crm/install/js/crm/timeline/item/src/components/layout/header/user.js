import { Loc, Text } from 'main.core';
import { hint } from 'ui.vue3.directives.hint';

export const User = {
	directives: { hint },
	props: {
		title: String,
		detailUrl: String,
		imageUrl: String,
		// the author is hidden from the viewer by a setting of the fields: no user, a hint that one is hidden
		isHidden: Boolean,
	},
	inject: ['isLogMessage'],
	computed: {
		styles()
		{
			if (!this.imageUrl)
			{
				return {};
			}

			return {
				backgroundImage: "url('" + encodeURI(Text.encode(this.imageUrl)) + "')",
				backgroundSize: '21px'
			};
		},

		className() {
			return [
				'ui-icon',
				'ui-icon-common-user',
				'crm-timeline__user-icon', {
				'--muted': this.isLogMessage,
				}
			]
		},

		hintOptions(): ?Object
		{
			if (!this.isHidden)
			{
				return null;
			}

			return {
				text: Text.encode(Loc.getMessage('CRM_TIMELINE_ITEM_USER_HIDDEN')),
				popupOptions: {
					offsetTop: 5,
				},
			};
		},
	},
	// language=Vue
	template: `
		<span v-if="isHidden" :class="className" v-hint="hintOptions" data-hidden-user><i></i></span>
		<a v-else :class="className" :href="detailUrl" target="_blank" :title="title"><i :style="styles"></i></a>
	`,
};
