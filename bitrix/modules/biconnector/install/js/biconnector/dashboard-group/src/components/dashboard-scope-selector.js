import type { BitrixVueComponentProps } from 'ui.vue3';
import { Dom, Event, Text, Loc } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Dialog, Item } from 'ui.entity-selector';
import { Store } from '../store';
import { fitDialogHeight, keepFocusOffClosingSelector } from './dashboard-selector';
import { createScopesHint } from './group-scope-selector';
// eslint-disable-next-line no-unused-vars
import type { Scope, Dashboard } from '../type';

const DIALOG_HEIGHT = 370;

export const DashboardScopeSelector: BitrixVueComponentProps = {
	props: {
		dashboard: {
			/** @type Dashboard */
			type: Object,
			required: true,
		},
	},
	inject: {
		escapeLock: {
			default: () => ({ lock: () => {}, unlock: () => {} }),
		},
	},
	compilerOptions: {
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	data(): Object {
		return {
			initialScopedIds: [],
			isDialogOpen: false,
		};
	},
	beforeUnmount(): void
	{
		if (this.dialog)
		{
			this.dialog.destroy();
		}
		this.dialog = null;
		this.hideMoreScopesHint();

		if (this.hintManagers)
		{
			this.hintManagers.forEach((manager) => {
				if (manager.popup)
				{
					manager.popup.destroy();
				}
			});
			this.hintManagers = [];
		}

		const node: ?HTMLElement = this.$el.querySelector('.scope-hint');
		if (node)
		{
			Event.unbindAll(node);
		}
	},
	computed: {
		visibleScopes(): Scope[]
		{
			return this.scopes.slice(0, 3);
		},
		scopes(): Scope[]
		{
			return [...this.dashboard.scopes];
		},
		hasMoreScopes(): boolean
		{
			return this.scopes.length > 3;
		},
		scopeNames(): string
		{
			return this.scopes.map((scope: Scope) => scope.name).join(', ');
		},
		scopeNamesId(): string
		{
			return `biconnector-dashboard-group-row-scope-names-${this.dashboard.id}`;
		},
		isGroupScope(): (scopeCode: string) => boolean
		{
			return (scopeCode: string) => this.$store.getters.isGroupScope(this.dashboard.id, scopeCode);
		},
		scopeText(): string
		{
			const formattedScopes = [];
			for (const [index: number, scope: Scope] of this.visibleScopes.entries())
			{
				const name = scope.name;
				const suffix: string = index < this.visibleScopes.length - 1 ? ', ' : '';

				const element: string = `
					<span 
						class="scope-name"
						title="${Text.encode(scope.name)}"
					>
						${Text.encode(name + suffix)}
					</span>
				`;

				formattedScopes.push(element);
			}

			if (this.scopes.length <= 3)
			{
				return formattedScopes.join('');
			}

			return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_DASHBOARD')
				.replace('#FIRST_SCOPES#', formattedScopes.join(''))
				.replace('[hint]', '<span class="scope-list scope-list-more scope-hint">')
				.replace('[/hint]', '</span>')
				.replace('#NUMBER#', this.dashboard.scopes.length - 3)
			;
		},
	},
	emits: [
		'onScopeChange',
	],
	methods: {
		openSelector(): void
		{
			if (!this.dialog)
			{
				this.initDialog();
			}

			this.hideMoreScopesHint();
			this.initialScopedIds = this.dashboard.scopes.map((scope: Scope) => scope.code);

			void this.dialog.setHeight(fitDialogHeight(this.$refs.dashboardScopes, DIALOG_HEIGHT));
			this.dialog.show();
		},
		initDialog(): void
		{
			const preselectedItems = [];
			const undeselectedItems = [];
			for (const scope: Scope of this.dashboard.scopes)
			{
				preselectedItems.push(['biconnector-superset-scope', scope.code]);
				if (this.isGroupScope(scope.code))
				{
					undeselectedItems.push(['biconnector-superset-scope', scope.code]);
				}
			}
			const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.scopeButton);
			this.dialog = new Dialog({
				id: 'dashboard-scope-selector',
				targetNode: this.$refs.dashboardScopes,
				width: 350,
				height: DIALOG_HEIGHT,
				dropdownMode: true,
				compactView: true,
				showAvatars: false,
				enableSearch: true,
				preload: true,
				preselectedItems,
				undeselectedItems,
				popupOptions: {
					ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_DIALOG_ARIA'),
					className: 'biconnector-dashboard-group-scope-dialog',
					events: {
						onShow: () => {
							focusGuard.onShow();
							this.isDialogOpen = true;
						},
						onClose: () => {
							focusGuard.onClose();
							this.isDialogOpen = false;
						},
					},
				},
				entities: [
					{
						id: 'biconnector-superset-scope',
						dynamicLoad: true,
						dynamicSearch: true,
					},
				],
				events: {
					'Item:onSelect': this.handleScopeAdd,
					'Item:onDeselect': this.handleScopeRemove,
					onHide: this.handleDialogHide,
					onLoad: () => {
						this.addHintsForUndeselectedScopes();
					},
				},
			});
			this.dialog.getPopup().setOffset({ offsetLeft: -320 });
			this.dialog.adjustPosition();
			Dom.addClass(this.dialog.getContainer(), 'biconnector-scope-selector');
		},
		addHintsForUndeselectedScopes(): void
		{
			if (!this.dialog)
			{
				return;
			}

			const undeselectedItems = [];
			for (const scope of this.scopes)
			{
				const groupNameList = this.$store.getters.getGroupsNameForDashboardScope(this.dashboard.id, scope.code);
				if (groupNameList.length > 0)
				{
					undeselectedItems.push({
						scopeName: scope.name,
						groupNameList,
					});
				}
			}

			undeselectedItems.forEach((mapItem) => {
				const scopeName = mapItem.scopeName;
				const groupNameList = mapItem.groupNameList;

				this.createHintForUndeselectebleScope(scopeName, groupNameList);
			});
		},
		handleScopeAdd(event: BaseEvent): void
		{
			const addedItem: Item = event.getData().item;
			const scopes: Scope[] = this.scopes;
			scopes.push({
				code: addedItem.getId(),
				name: addedItem.getTitle(),
			});
			this.$store.commit('setDashboardScopes', {
				dashboardId: this.dashboard.id,
				scopes,
			});
			this.$emit('onScopeChange');
		},
		handleScopeRemove(event: BaseEvent): void
		{
			const removedItem: Item = event.getData().item;
			const scopes = this.scopes.filter((item: Scope) => item.code !== removedItem.id);
			this.$store.commit('setDashboardScopes', {
				dashboardId: this.dashboard.id,
				scopes,
			});
			this.$emit('onScopeChange');
		},
		handleDialogHide(event: BaseEvent): void
		{
			const wasChanged: boolean = !Store.areSetsEqual(
				new Set(this.initialScopedIds),
				new Set(this.dashboard.scopes.map((scope: Scope) => scope.code)),
			);

			EventEmitter.emit(
				'BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide',
				{
					isScopeListEdited: wasChanged,
				},
			);
		},
		showMoreScopesHint({ byKeyboard = false }: { byKeyboard?: boolean } = {}): void
		{
			const hintNode: ?HTMLElement = this.$el.querySelector('.scope-hint');
			if (hintNode)
			{
				if (byKeyboard)
				{
					this.holdScopesHintEscape();
				}

				const names: string = this.scopes.slice(3).map((scope: Scope) => Text.encode(scope.name)).join(', ');
				this.hintManager = createScopesHint(this.moreScopesHint);
				this.hintManager.show(hintNode, names, false);
			}
		},
		hideMoreScopesHint({ byEscape = false }: { byEscape?: boolean } = {}): void
		{
			this.hintManager?.hide();
			if (this.isScopesHintHoldingEscape)
			{
				this.isScopesHintHoldingEscape = false;
				this.escapeLock.unlock({ byEscape });
			}
		},
		/** The hint shown by the keyboard is hidden by Esc, which must not close the window then. */
		holdScopesHintEscape(): void
		{
			if (!this.isScopesHintHoldingEscape)
			{
				this.isScopesHintHoldingEscape = true;
				this.escapeLock.lock();
			}
		},
		onScopeButtonKeyDown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape' && this.isScopesHintHoldingEscape)
			{
				this.hideMoreScopesHint({ byEscape: true });
			}
		},
		onGroupScopeChanged(): void
		{
			this.dialog?.destroy();
			this.dialog = null;
			this.isDialogOpen = false;
		},
		onScopeButtonFocus(event: FocusEvent): void
		{
			if (event.currentTarget.matches(':focus-visible') && !this.isDialogOpen)
			{
				this.showMoreScopesHint({ byKeyboard: true });
			}
		},
		attachHintHandlers(): void
		{
			const node: ?HTMLElement = this.$el.querySelector('.scope-hint');
			if (node)
			{
				Event.unbindAll(node);
				Event.bind(node, 'mouseenter', () => this.showMoreScopesHint());
				Event.bind(node, 'mouseleave', () => this.hideMoreScopesHint());
			}
		},
		createHintForUndeselectebleScope(
			scopeName: string,
			groupNameList: string[],
		): void
		{
			const popupContent = this.dialog.getPopup().getContentContainer();
			const tagContentNode = this.findSelectorItemByTitle(popupContent, scopeName);

			this.hintManagers = this.hintManagers ?? [];
			let hintText = '';
			if (groupNameList.length === 1)
			{
				hintText = Loc.getMessage(
					'DASHBOARD_PARAMS_SELECTOR_NO_DELETE_GROUP_SCOPE',
					{
						'#GROUP_NAME#': Text.encode(groupNameList[0]),
					},
				);
			}
			else
			{
				const contextText = Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_NO_DELETE_GROUP_SCOPE_MANY');
				const groupListHtml = `<ul style="margin: 3px 0; padding-left: 20px;">${
						groupNameList
						.map((groupName) => `<li>${Text.encode(groupName)}</li>`)
						.join('')
					}</ul>`;

				hintText = contextText + groupListHtml;
			}

			const hintId = `scope-hint-dash-${this.dashboard.id}-${scopeName.replaceAll(/\s/g, '-')}`;
			const hintManager = BX.UI.Hint.createInstance({
				id: hintId,
				popupParameters: {
					offsetLeft: 340,
					offsetTop: -45,
					autoHide: true,
					width: 330,
					angle: {
						position: 'left',
						offset: 15,
					},
				},
			});

			this.hintManagers.push(hintManager);
			Event.bind(tagContentNode, 'click', () => {
				hintManager.show(tagContentNode, hintText, false, false);
			});
			Event.bind(tagContentNode, 'mouseleave', () => {
				hintManager.hide();
			});
		},
		findSelectorItemByTitle(rootElement: Element, titleText: string): Element | null
		{
			const items = rootElement.querySelectorAll('.ui-selector-item');

			for (const item of items)
			{
				const titleElement = item.querySelector('.ui-selector-item-title');
				if (titleElement && titleElement.textContent.trim() === titleText)
				{
					return item;
				}
			}

			return null;
		},
	},
	mounted(): void
	{
		this.moreScopesHint = {
			id: `dashboard-scope-hint-${this.dashboard.id}`,
			popupParameters: {
				bindOptions: {
					position: 'bottom',
				},
				width: 190,
				offsetLeft: -80,
				angle: {
					position: 'top',
					offset: 130,
				},
				cacheable: false,
			},
		};
		this.attachHintHandlers();
	},
	updated(): void
	{
		this.attachHintHandlers();
	},
	template: `
		<div class="group-dashboard-scopes-container">
			<button
				type="button"
				class="scope-list scope-list-dashboard"
				:aria-expanded="isDialogOpen ? 'true' : 'false'"
				:aria-describedby="hasMoreScopes ? scopeNamesId : null"
				ref="scopeButton"
				@click="openSelector"
				@focus="onScopeButtonFocus"
				@blur="hideMoreScopesHint()"
				@keydown="onScopeButtonKeyDown"
				v-if="scopes.length > 0"
				v-html="scopeText"
			></button>
			<button
				type="button"
				class="scope-list-empty"
				:aria-expanded="isDialogOpen ? 'true' : 'false'"
				ref="scopeButton"
				@click="openSelector"
				v-else
			>
				{{$Bitrix.Loc.getMessage('BI_GROUP_DASHBOARD_SCOPES_EMPTY')}}
			</button>
			<visually-hidden v-if="hasMoreScopes" :id="scopeNamesId">{{ scopeNames }}</visually-hidden>
			<span ref="dashboardScopes"></span>
		</div>
	`,
};
