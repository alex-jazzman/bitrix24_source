import { Hint } from '../util/hint';
import { Icon } from './icon';
import { EventEmitter } from 'main.core.events';
import { getReadOnlySectionHint } from '../../utils';
import '../../css/section/header.css';

export const Header = {
	name: 'Header',
	components: { Hint, Icon },
	inject: ['section'],
	computed: {
		readOnlyCaption(): string {
			return getReadOnlySectionHint(this.section.readOnlyHint);
		},
	},
	methods: {
		toggleSection(): void {
			this.$store.dispatch('accessRights/toggleSection', { sectionCode: this.section.sectionCode });
		},
		onSectionEventButtonClick(): void {
			const eventData = {
				guid: this.$store.getters['application/guid'],
				section: this.section,
			};
			EventEmitter.emit('BX.UI.AccessRights.V2:onSectionHeaderClick', eventData);
		},
	},
	template: `
		<div
			@click="toggleSection"
			class='ui-access-rights-v2-section-header'
			:class="{
				'--expanded': section.isExpanded,
			}" 
			v-memo="[section.isExpanded, section.isReadOnly, section.readOnlyHint]"
		>
			<div class="ui-access-rights-v2-section-header-expander">
				<div class='ui-icon-set' :class="{
					'--chevron-up': section.isExpanded,
					'--chevron-down': !section.isExpanded,
				}"
				></div>
			</div>
			<Icon/>
			<span
				class="ui-access-rights-v2-text-ellipsis ui-access-rights-v2-section-title"
				:id="section.isReadOnly ? section.titleId : null"
				:title="section.sectionTitle"
			>{{ section.sectionTitle }}</span>
			<span
				v-if="section.sectionSubTitle"
				class="ui-access-rights-v2-text-ellipsis ui-access-rights-v2-section-subtitle"
				:title="section.sectionSubTitle"
			>
				{{ section.sectionSubTitle }}
			</span>
			<Hint v-if="section.sectionHint" :html="section.sectionHint"/>
			<template v-if="section.isReadOnly">
				<span class="ui-icon-set --lock ui-access-rights-v2-section-read-only-lock" aria-hidden="true"></span>
				<span
					:id="section.readOnlyCaptionId"
					class="ui-access-rights-v2-section-read-only"
				>{{ readOnlyCaption }}</span>
			</template>
			<span
				v-else-if="section.action"
				class="ui-btn ui-btn-light-border ui-btn-xs ui-access-rights-v2-section-action"
				@click.stop="onSectionEventButtonClick"
			>{{ section.action.buttonText }}</span>
		</div>
	`,
};
