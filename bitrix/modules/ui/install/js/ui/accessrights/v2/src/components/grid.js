import { Dom, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { mapGetters, mapState } from 'ui.vue3.vuex';
import { ServiceLocator } from '../service/service-locator';
import { AccessRightsInternalizer } from '../store/model/transformation/internalizer/access-rights-internalizer';
import { Header } from './header';
import { SearchBox } from './searchbox';
import { MemberSelector } from './member-selector';
import { Section } from './section';
import { GridSkeleton } from './loader/grid/grid-skeleton';

export const Grid = {
	name: 'Grid',
	components: { Section, Header, SearchBox, MemberSelector, GridSkeleton },
	loader: null,
	computed: {
		...mapState({
			isProgress: (state) => state.application.isProgress,
			guid: (state) => state.application.guid,
			searchContainerSelector: (state) => state.application.options.searchContainerSelector,
			maxVisibleUserGroups: (state) => state.application.options.maxVisibleUserGroups,
			sortConfig: (state) => state.userGroups.sortConfig,
			selectedMember: (state) => state.userGroups.selectedMember,
		}),
		...mapGetters({
			shownSections: 'accessRights/shown',
			userGroups: 'userGroups/shown',
		}),
	},
	mounted()
	{
		ServiceLocator.getHint(this.guid).initOwnerDocument(this.$refs.container);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:addRight', this.addRight);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:setGroupRows', this.setGroupRows);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:updateRightTitle', this.updateRightTitle);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:updateRightSubtitle', this.updateRightSubtitle);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:markRightAsModified', this.markRightAsModified);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:setAccessRightValues', this.setAccessRightValues);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:addValueMarkerTitles', this.addValueMarkerTitles);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:setValueSubtitles', this.setValueSubtitles);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:addRight', this.addRight);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setGroupRows', this.setGroupRows);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:updateRightTitle', this.updateRightTitle);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:updateRightSubtitle', this.updateRightSubtitle);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:markRightAsModified', this.markRightAsModified);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setAccessRightValues', this.setAccessRightValues);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:addValueMarkerTitles', this.addValueMarkerTitles);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setValueSubtitles', this.setValueSubtitles);
	},
	methods: {
		scrollToSection(sectionCode: string) {
			const section = this.$refs.sections.find((item) => item.code === sectionCode);
			if (section)
			{
				scrollTo({
					top: Dom.getPosition(section.$el).top - 155,
					behavior: 'smooth',
				});
			}
		},
		addRight(event: BaseEvent) {
			const { guid, sectionCode, right } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: addRight: application guid should be passed in event data');

				return;
			}

			if (guid === this.$store.getters['application/guid'])
			{
				this.$store.dispatch('accessRights/addRight', { sectionCode, right });
			}
		},
		setGroupRows(event: BaseEvent) {
			const { guid, sectionCode, groupId, rows, valuesFrom } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: setGroupRows: application guid should be passed in event data');

				return;
			}

			if (guid !== this.$store.getters['application/guid'])
			{
				return;
			}

			if (!Type.isArray(rows) || (!Type.isNil(valuesFrom) && !Type.isPlainObject(valuesFrom)))
			{
				console.warn(
					'ui.accessrights.v2: setGroupRows: rows should be an array and valuesFrom a plain object',
					event.data,
				);

				return;
			}

			this.$store.dispatch('accessRights/setGroupRows', {
				sectionCode,
				groupId: String(groupId),
				rows,
				valuesFrom,
			});
		},
		// The host names the values it adds to the cells, so the hint of the value marker can list them.
		addValueMarkerTitles(event: BaseEvent) {
			const { guid, sectionCode, rightId, titles } = event.data;
			if (guid !== this.$store.getters['application/guid'])
			{
				return;
			}

			const normalized = (new AccessRightsInternalizer()).internalizeValueMarkerTitles(titles);
			this.$store.dispatch('accessRights/addValueMarkerTitles', { sectionCode, rightId, titles: normalized });
		},
		updateRightTitle(event: BaseEvent) {
			const { guid, sectionCode, rightId, rightTitle } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: updateRightTitle: application guid should be passed in event data');

				return;
			}

			if (guid === this.$store.getters['application/guid'])
			{
				this.$store.dispatch('accessRights/updateRightTitle', { sectionCode, rightId, rightTitle });
			}
		},
		updateRightSubtitle(event: BaseEvent) {
			const { guid, sectionCode, rightId, rightSubtitle } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: updateRightSubtitle: application guid should be passed in event data');

				return;
			}

			if (guid === this.$store.getters['application/guid'])
			{
				this.$store.dispatch('accessRights/updateRightSubtitle', { sectionCode, rightId, rightSubtitle });
			}
		},
		markRightAsModified(event: BaseEvent) {
			const { guid, sectionCode, rightId, isModified } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: markRightAsModified: application guid should be passed in event data');

				return;
			}

			if (guid === this.$store.getters['application/guid'])
			{
				this.$store.dispatch('accessRights/markRightAsModified', { sectionCode, rightId, isModified });
			}
		},
		setAccessRightValues(event: BaseEvent) {
			const { guid, sectionCode, userGroupId, rightId, values } = event.data;
			if (!guid)
			{
				console.warn(
					'ui.accessrights.v2: setAccessRightValues: application guid should be passed in event data',
				);

				return;
			}

			if (guid !== this.$store.getters['application/guid'])
			{
				return;
			}

			if (!Type.isArray(values) && !Type.isSet(values))
			{
				console.warn(
					'ui.accessrights.v2: setAccessRightValues: values should be a Set or an array',
					event.data,
				);

				return;
			}

			this.$store.dispatch('userGroups/setAccessRightValues', {
				sectionCode,
				userGroupId: String(userGroupId),
				valueId: String(rightId),
				values: new Set([...values].map(String)),
			});
		},
		setValueSubtitles(event: BaseEvent) {
			const { guid, items } = event.data;
			if (!guid)
			{
				console.warn('ui.accessrights.v2: setValueSubtitles: application guid should be passed in event data');

				return;
			}

			if (guid !== this.$store.getters['application/guid'])
			{
				return;
			}

			if (!Type.isArray(items))
			{
				console.warn('ui.accessrights.v2: setValueSubtitles: items should be an array', event.data);

				return;
			}

			this.$store.dispatch('userGroups/setValueSubtitles', { items });
		},
	},
	template: `
		<Teleport v-if="searchContainerSelector" :to="searchContainerSelector">
			<div class="ui-access-rights-v2-search-container">
				<MemberSelector/>
				<SearchBox/>
			</div>
		</Teleport>
		<div ref="container" class='ui-access-rights-v2'>
			<GridSkeleton v-if="isProgress" />
			<template v-else>
				<Header :user-groups="userGroups"/>
				<Section
					v-for="[sectionCode, accessRightSection] in shownSections"
					:key="sectionCode"
					:code="accessRightSection.sectionCode"
					:is-expanded="accessRightSection.isExpanded"
					:title="accessRightSection.sectionTitle"
					:sub-title="accessRightSection.sectionSubTitle"
					:hint="accessRightSection.sectionHint"
					:icon="accessRightSection.sectionIcon"
					:rights="accessRightSection.rights"
					:action="accessRightSection.action"
					:is-read-only="accessRightSection.isReadOnly"
					:read-only-hint="accessRightSection.readOnlyHint"
					:user-groups="userGroups"
					ref="sections"
				/>
			</template>
		</div>
	`,
};
