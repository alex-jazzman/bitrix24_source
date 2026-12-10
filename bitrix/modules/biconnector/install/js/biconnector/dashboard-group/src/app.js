import { ajax as Ajax, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup, PopupManager } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Center as NotificationCenter } from 'ui.notification';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { resolveErrorHtml } from 'biconnector.error-message';
import { DashboardItem } from './components/dashboard-item';
import { DashboardSelector } from './components/dashboard-selector';
import { DeletionWarningPopup } from './components/deletion-warning-popup';
import { GroupScopeSelector } from './components/group-scope-selector';
import { TitleEditor } from './components/title-editor';
import { GROUP_POPUP_ID } from './const';
import type { Dashboard } from './type';

export const App: BitrixVueComponentProps = {
	mounted(): void
	{
		EventEmitter.subscribe('BIConnector.Internal.GroupPopup:onPopupClose', this.onGroupPopupClose);
	},
	beforeUnmount(): void
	{
		EventEmitter.unsubscribe('BIConnector.Internal.GroupPopup:onPopupClose', this.onGroupPopupClose);
	},
	data(): Object
	{
		return {
			deletionWarning: {
				popupShown: false,
				dashboardId: null,
				source: null,
				index: -1,
			},
		};
	},
	computed: {
		isNoDashboards(): boolean
		{
			return this.$store.state.group.dashboardIds.length === 0;
		},
		dashboards(): Dashboard[]
		{
			return this.$store.getters.groupDashboardsData;
		},
		isSystemGroup(): boolean
		{
			return this.$store.getters.isSystemGroup;
		},
		isSaveEnabled(): boolean
		{
			return this.$store.getters.isSaveEnabled;
		},
		isLoading(): boolean
		{
			return this.$store.getters.isLoading;
		},
		isDashboardListScrollable(): boolean
		{
			if (this.isSaveEnabled)
			{
				return this.dashboards.length > 6;
			}

			return this.dashboards.length > 7;
		},
		set(): Outline
		{
			return Outline;
		},
	},
	methods: {
		handleDeletionConfirmationRequest(event): void
		{
			this.deletionWarning.dashboardId = event.dashboardId;
			this.deletionWarning.source = event.source;
			this.deletionWarning.popupShown = true;
		},
		updateRight(): void
		{
			EventEmitter.emit('BIConnector.GroupPopup:onGroupUpdated', {
				group: Runtime.clone(this.$store.getters.groupData),
				dashboards: Runtime.clone(this.$store.getters.dashboards),
			});
		},
		onGroupScopeAdd(event): void
		{
			this.$store.commit('addGroupScope', event);
			this.updateRight();
			for (const dashboardItem of this.$refs.dashboardItem ?? [])
			{
				dashboardItem.onGroupScopeChanged();
			}
		},
		onGroupScopeRemove(event): void
		{
			this.$store.commit('removeGroupScope', event);
			this.updateRight();
			for (const dashboardItem of this.$refs.dashboardItem ?? [])
			{
				dashboardItem.onGroupScopeChanged();
			}
		},
		onDashboardRemove(event): void
		{
			const dashboardId = event.dashboardId;
			if (
				this.isSaveEnabled
				&& this.$store.getters.shouldShowDeleteWarning(dashboardId)
			)
			{
				this.handleDeletionConfirmationRequest({ dashboardId, source: 'row' });
			}
			else
			{
				const index = this.dashboards.findIndex((dashboard: Dashboard) => dashboard.id === dashboardId);
				this.$store.commit('removeDashboard', dashboardId);
				this.updateRight();
				this.focusAfterRemoval(index);
			}
		},
		focusAfterRemoval(index: number): void
		{
			this.$nextTick(() => {
				// The selector of the reports keeps the focus while it is open.
				if (this.$refs.dashboardSelector?.dialog?.isOpen())
				{
					return;
				}

				const removeButtons = this.$refs.dashboardList?.querySelectorAll('.group-dashboard-remove-icon') ?? [];
				const target = (
					removeButtons[index]
					?? removeButtons[index - 1]
					?? this.$refs.dashboardSelector?.$refs.addDashboardButton
				);
				target?.focus({ preventScroll: true });
			});
		},
		confirmDashboardDeletion(): void
		{
			const { dashboardId, source } = this.deletionWarning;
			// A tag is removed once the confirmation is closed: the selector then moves the focus off it.
			if (source === 'tag')
			{
				return;
			}

			this.deletionWarning.index = this.dashboards.findIndex(
				(dashboard: Dashboard) => dashboard.id === dashboardId,
			);
			this.removeConfirmedDashboard(dashboardId);
		},
		onDeletionWarningClose({ confirmed }: { confirmed: boolean }): void
		{
			const { dashboardId, source, index } = this.deletionWarning;
			if (confirmed && source === 'tag')
			{
				this.removeConfirmedDashboard(dashboardId);
			}

			this.$refs.dashboardSelector?.resetDialog();
			this.deletionWarning.dashboardId = null;
			this.deletionWarning.source = null;
			this.deletionWarning.index = -1;
			this.deletionWarning.popupShown = false;

			if (confirmed && source === 'row')
			{
				this.focusAfterRemoval(index);
			}
		},
		removeConfirmedDashboard(dashboardId: number): void
		{
			this.$store.commit('removeDashboard', dashboardId);
			this.$refs.dashboardSelector?.deselect(dashboardId);
			this.updateRight();
		},
		saveGroup(): void
		{
			if (this.isLoading)
			{
				return;
			}

			this.ensureNewGroupName();
			this.$store.commit('setIsLoading', true);
			Ajax.runAction('biconnector.group.save', {
				data: {
					group: this.$store.getters.groupData,
					dashboards: [...this.$store.getters.dashboards.values()],
				},
			})
				.then(() => {
					this.$store.commit('setIsLoading', false);
					this.closePopup();
					LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('BI_GROUP_SAVED_ARIA'));
					EventEmitter.emit('BIConnector.GroupPopup:onGroupSaved', {
						group: Runtime.clone(this.$store.getters.groupData),
						dashboards: Runtime.clone(this.$store.getters.dashboards),
						isTitleEdited: this.$store.getters.isTitleEdited,
						isDashboardListEdited: this.$store.getters.isDashboardListEdited,
						isScopeListEdited: this.$store.getters.isScopeListEdited,
					});
				})
				.catch((response) => {
					NotificationCenter.notify({
						content: resolveErrorHtml(response, this.$Bitrix.Loc.getMessage('BI_GROUP_SAVE_ERROR')),
					});
					this.$store.commit('setIsLoading', false);
				})
			;
		},
		ensureNewGroupName(): void
		{
			if (this.$store.getters.isNewGroup && !this.$store.getters.groupName)
			{
				this.$store.commit('setEmptyGroupName', this.$Bitrix.Loc.getMessage('BI_GROUP_NAME_NEW'));
			}
		},
		closePopup(): void
		{
			const popup: Popup = PopupManager.getPopupById(GROUP_POPUP_ID);
			popup.close();
		},
		onGroupPopupClose(): void
		{
			EventEmitter.emit('BIConnector.GroupPopup:onPopupClose', {
				group: this.$store.getters.groupData,
				isTitleEdited: this.$store.getters.isTitleEdited,
				isDashboardListEdited: this.$store.getters.isDashboardListEdited,
				isScopeListEdited: this.$store.getters.isScopeListEdited,
			});
		},
	},
	components: {
		BIcon,
		DashboardItem,
		DashboardSelector,
		GroupScopeSelector,
		TitleEditor,
		DeletionWarningPopup,
	},
	template: `
		<div class="group-header">
			<TitleEditor @on-name-update="updateRight" :can-edit="!isSystemGroup"/>
			<div class="group-header-controls">
				<button
					type="button"
					class="group-close"
					data-testid="biconnector-dashboard-group-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_CLOSE_ARIA')"
					@click="closePopup"
				>
					<BIcon
						:name="set.CROSS_L"
						:size="20"
						color="var(--ui-color-base-4)"
						aria-hidden="true"
					></BIcon>
				</button>
			</div>
		</div>
		<div class="group-button-panel">
			<div class="group-button-wrapper">
				<DashboardSelector
					:dashboards="dashboards"
					@on-dashboards-change="updateRight"
					@on-before-remove-confirmation="handleDeletionConfirmationRequest"
					ref="dashboardSelector"
				/>
			</div>
			<GroupScopeSelector @on-group-scope-add="onGroupScopeAdd" @on-group-scope-remove="onGroupScopeRemove" :can-edit="!isSystemGroup"/>
		</div>
		<div class="group-dashboard-empty" v-if="isNoDashboards">
			<div class="group-dashboard-empty-image"></div>
			<div class="group-dashboard-empty-title">{{ $Bitrix.Loc.getMessage('BI_GROUP_EMPTY_TITLE') }}</div>
			<div class="group-dashboard-empty-subtitle">{{ $Bitrix.Loc.getMessage('BI_GROUP_EMPTY_SUBTITLE') }}</div>
		</div>
		<div
			class="group-dashboard-list"
			:class="{'group-dashboard-list-scroll': isDashboardListScrollable}"
			ref="dashboardList"
			v-else
		>
			<DashboardItem
				v-for="dashboard of dashboards"
				:key="dashboard.id"
				ref="dashboardItem"
				:dashboard="dashboard"
				@on-dashboard-change="updateRight"
				@on-dashboard-remove="onDashboardRemove"
			/>
		</div>
		<div class="group-footer" v-if="isSaveEnabled">
			<button
				type="button"
				:class="['ui-btn --air ui-btn-lg --style-filled ui-btn-no-caps', {'ui-btn-disabled ui-btn-wait': isLoading}]"
				:aria-disabled="isLoading ? 'true' : null"
				ref="saveButton"
				@click="saveGroup"
			>
				{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE') }}
			</button>
			<button
				type="button"
				class="ui-btn --air ui-btn-lg --style-plain ui-btn-no-caps"
				@click="closePopup"
			>
				{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE_CANCEL_MSGVER_1') }}
			</button>
		</div>
		<div class="group-loader" v-if="isLoading"></div>
		<DeletionWarningPopup
			v-if="deletionWarning.popupShown"
			:restore-focus-on-confirm="deletionWarning.source === 'item'"
			@confirm="confirmDashboardDeletion"
			@close="onDeletionWarningClose"
		/>
	`,
};
