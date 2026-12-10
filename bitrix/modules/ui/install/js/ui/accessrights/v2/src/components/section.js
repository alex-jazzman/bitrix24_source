import { Text } from 'main.core';
import { computed } from 'ui.vue3';

import { Column } from './section/column';
import { ColumnList } from './section/column-list';
import { Header } from './section/header';
import { TitleColumn } from './section/title-column';
import { SyncHorizontalScroll } from './util/sync-horizontal-scroll';

// @vue/component
export const Section = {
	name: 'Section',
	components: { Column, SyncHorizontalScroll, TitleColumn, Header, ColumnList },
	props: {
		userGroups: {
			type: Map,
			required: true,
		},
		rights: {
			type: Map,
			required: true,
		},
		code: {
			type: String,
			required: true,
		},
		isExpanded: {
			type: Boolean,
			required: true,
		},
		title: {
			type: String,
			required: true,
		},
		subTitle: {
			type: String,
		},
		hint: {
			type: String,
		},
		icon: {
			/** @type AccessRightSectionIcon */
			type: Object,
		},
		action: {
			/** @type AccessRightSectionAction */
			type: Object,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
		readOnlyHint: {
			type: String,
			default: null,
		},
	},
	data(): Object {
		const uid = Text.getRandom(8);

		return {
			titleId: `ui-access-rights-v2-section-title-${uid}`,
			readOnlyCaptionId: `ui-access-rights-v2-section-read-only-${uid}`,
		};
	},
	provide(): Object {
		return {
			section: computed(() => {
				return {
					sectionCode: this.code,
					sectionTitle: this.title,
					sectionSubTitle: this.subTitle,
					sectionIcon: this.icon,
					sectionHint: this.hint,
					isExpanded: this.isExpanded,
					rights: this.rights,
					action: this.action,
					isReadOnly: this.isReadOnly,
					readOnlyHint: this.readOnlyHint,
					titleId: this.titleId,
					readOnlyCaptionId: this.readOnlyCaptionId,
				};
			}),
		};
	},
	// data attributes are needed for e2e automated tests
	template: `
		<div
			class="ui-access-rights-v2-section"
			:data-accessrights-section-code="code"
			:role="isReadOnly ? 'group' : null"
			:aria-labelledby="isReadOnly ? titleId + ' ' + readOnlyCaptionId : null"
		>
			<Header/>
			<div v-if="isExpanded" class='ui-access-rights-v2-section-container'>
				<div class='ui-access-rights-v2-section-head'>
					<TitleColumn :rights="rights" />
				</div>
				<ColumnList :rights="rights" :user-groups="userGroups"/>
			</div>
		</div>
	`,
};
