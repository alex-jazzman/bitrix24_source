import { computed } from 'ui.vue3';
import '../../../css/section/title-column/title-cell.css';
import { RichMenuItem, RichMenuItemIcon, RichMenuPopup } from 'ui.vue3.components.rich-menu';
import { ServiceLocator } from '../../../service/service-locator';
import { Hint } from '../../util/hint';
import { RowValue } from './row-value';
import { EventEmitter } from 'main.core.events';

export const TitleCell = {
	name: 'TitleCell',
	components: { Hint, RowValue, RichMenuItem, RichMenuPopup },
	props: {
		right: {
			/** @type AccessRightItem */
			type: Object,
			required: true,
		},
	},
	inject: ['section'],
	// the right is provided as computed: after a reset or a change of the row by the host a mounted cell gets
	// another object of the same right, and the value components must not keep the former one
	provide(): Object {
		return {
			right: computed(() => this.right),
		};
	},
	data(): Object {
		return {
			isMenuShown: false,
			isRowValueShown: false,
		};
	},
	computed: {
		RichMenuItemIcon: () => RichMenuItemIcon,
		isMinValueSet(): boolean
		{
			return this.$store.getters['accessRights/isMinValueSet'](this.section.sectionCode, this.right.id);
		},
		isMaxValueSet(): boolean
		{
			return this.$store.getters['accessRights/isMaxValueSet'](this.section.sectionCode, this.right.id);
		},
		isLocked(): boolean
		{
			return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id).isLocked;
		},
		isRowValueConfigurable(): boolean
		{
			return ServiceLocator.getValueTypeByRight(this.right)?.isRowValueConfigurable() ?? false;
		},
		isRightDeletable(): boolean
		{
			return this.right.isDeletable;
		},
		isSectionReadOnly(): boolean
		{
			return this.section.isReadOnly === true;
		},
		// a locked row keeps only the deletion in its menu: without it the menu would open empty
		hasRowMenu(): boolean
		{
			return !this.isSectionReadOnly && (!this.isLocked || this.isRightDeletable);
		},
		isTitleClickable(): boolean
		{
			return this.right.isClickable && !this.isSectionReadOnly;
		},
		rightCellStyle(): Object
		{
			return {
				'margin-left': !this.right.groupHead && !this.right.group && !this.right.iconClass ? '23px' : null,
				'max-width': this.right.iconClass ? 'calc(100% - 52px)' : 'auto',
			};
		},
	},
	methods: {
		toggleGroup(event: MouseEvent): void
		{
			if (!this.right.groupHead)
			{
				return;
			}

			// the title link belongs to the host; the click is not stopped so it still closes auto-hide popups
			if (event?.target?.closest?.('.ui-access-rights-v2-column-item-title-link'))
			{
				return;
			}

			this.$store.dispatch('accessRights/toggleGroup', { sectionCode: this.section.sectionCode, groupId: this.right.id });
		},
		toggleMenu(): void
		{
			this.isMenuShown = !this.isMenuShown;
		},
		setMaxValuesForRight(): void
		{
			this.isRowValueShown = false;
			this.isMenuShown = false;

			this.$store.dispatch('userGroups/setMaxAccessRightValuesForRight', {
				sectionCode: this.section.sectionCode,
				rightId: this.right.id,
			});
		},
		setMinValuesForRight(): void
		{
			this.isRowValueShown = false;
			this.isMenuShown = false;

			this.$store.dispatch('userGroups/setMinAccessRightValuesForRight', {
				sectionCode: this.section.sectionCode,
				rightId: this.right.id,
			});
		},
		openRowValue(): void
		{
			this.isMenuShown = false;

			// the host edits such a row itself, but only while it listens: otherwise the item works as before
			if (
				this.right.isValueClickable === true
				&& EventEmitter.getListeners('BX.UI.AccessRights.V2:onRowValueClick').size > 0
			)
			{
				this.emitRowValueClick();

				return;
			}

			this.isRowValueShown = true;
		},
		emitRowValueClick(): void
		{
			const userGroups = [...this.$store.getters['userGroups/shown'].values()].map((userGroup) => {
				const value = this.$store.getters['userGroups/getAccessRightValue'](
					userGroup,
					this.section.sectionCode,
					this.right.id,
				);

				return {
					id: userGroup.id,
					title: userGroup.title,
					isReadOnly: userGroup.isReadOnly === true,
					values: new Set(value.values),
				};
			});

			EventEmitter.emit('BX.UI.AccessRights.V2:onRowValueClick', {
				guid: this.$store.getters['application/guid'],
				sectionCode: this.section.sectionCode,
				right: this.right,
				userGroups,
				bindElement: this.$refs.icon,
			});
		},
		onRightClick(): void
		{
			if (!this.isTitleClickable)
			{
				return;
			}

			const eventData = {
				guid: this.$store.getters['application/guid'],
				right: this.right,
			};
			EventEmitter.emit('BX.UI.AccessRights.V2:onRightClick', eventData);
		},
		deleteRight(): void
		{
			this.$store.dispatch('userGroups/deleteRight', { rightId: this.right.id });
			this.$store.dispatch('accessRights/deleteRight', {
				sectionCode: this.section.sectionCode,
				rightId: this.right.id,
			});
			EventEmitter.emit('BX.UI.AccessRights.V2:onRightDelete', {
				guid: this.$store.getters['application/guid'],
				right: this.right,
			});
		},
	},
	// data attributes are needed for e2e automated tests
	template: `
		<div
			class='ui-access-rights-v2-column-item-text ui-access-rights-v2-column-item-title'
			@click="toggleGroup"
			:style="{
				cursor: right.groupHead ? 'pointer' : null,
			}"
			v-memo="[right, right.isGroupExpanded, right.groupHead, right.title, right.subtitle, right.isClickable, right.iconClass, section.isReadOnly]"
			:data-accessrights-right-id="right.id"
		>
			<span
				v-if="right.groupHead"
				class="ui-icon-set"
				:class="{
					'--o-circle-minus': right.isGroupExpanded,
					'--o-circle-plus': !right.isGroupExpanded,
				}"
			></span>
			<div 
				v-if="right.iconClass" 
				:class="right.iconClass"
				class="ui-access-rights-v2-column-item-title-icon"
			><i></i></div>
			<div class="ui-access-rights-v2-column-item-title-block" :style="rightCellStyle">
				<span
					v-if="isTitleClickable"
					class="ui-access-rights-v2-column-item-title-link ui-access-rights-v2-text-ellipsis"
					@click="onRightClick"
				>
					{{ right.title }}<Hint v-once v-if="right.hint" :html="right.hint"/>
				</span>
				<span 
					v-else 
					:class="right.subtitle ? 'ui-access-rights-v2-text-clamp' : 'ui-access-rights-v2-text-wrap'"
					:title="right.subtitle ? right.title : null"
				>
					{{ right.title }}<Hint v-once v-if="right.hint" :html="right.hint"/>
				</span>
				<span 
					v-if="right.subtitle" 
					class="ui-access-rights-v2-column-item-subtitle ui-access-rights-v2-text-ellipsis"
					:title="right.subtitle"
				>{{ right.subtitle }}</span>
			</div>
		</div>
		<div
			v-if="hasRowMenu"
			ref="icon"
			class="ui-icon-set --more-l ui-access-rights-v2-icon-more ui-access-rights-v2-title-column-menu" 
			@click="toggleMenu"
		>
			<RichMenuPopup
				v-if="isMenuShown"
				@close="isMenuShown = false"
				:popup-options="{bindElement: $refs.icon, width: 300}"
			>
				<RichMenuItem
					v-if="isMaxValueSet && !isLocked"
					:icon="RichMenuItemIcon.check"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_ROW_SUBTITLE')"
					@click="setMaxValuesForRight"
				/>
				<RichMenuItem
					v-if="isMinValueSet && !isLocked"
					:icon="RichMenuItemIcon['red-lock']"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_ROW_SUBTITLE')"
					@click="setMinValuesForRight"
				/>
				<RichMenuItem
					v-if="isRowValueConfigurable && !isLocked"
					:icon="RichMenuItemIcon.settings"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_OPEN_ROW_VALUE')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_OPEN_ROW_VALUE_SUBTITLE')"
					@click="openRowValue"
				/>
				<RichMenuItem
					v-if="isRightDeletable"
					:icon="RichMenuItemIcon['trash-bin']"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_DELETE_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_DELETE_ROW_SUBTITLE')"
					@click="deleteRight"
				/>
			</RichMenuPopup>
			<RowValue v-if="isRowValueShown" @close="isRowValueShown = false"/>
		</div>
	`,
};
