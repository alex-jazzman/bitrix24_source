import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox } from 'ui.system.checkbox.vue';
// The Vue checkbox lives in the bundle of ui.system.checkbox: its own extension loads no script.
import { CheckboxSize } from 'ui.system.checkbox';
import { AirSwitcherStyle } from 'ui.switcher';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { Switcher } from 'ui.vue3.components.switcher';
import { DifferLabel } from './differ-label';
import {
	type TableAccessState,
	type TableRightCode,
	type TableRights,
	TableRight,
} from '../model/table-access-value';

/**
 * The rights of the table, a card as the one of the rights of CRM: the switcher makes the table follow the rights of
 * its group, off it holds its own. Inherited, the rows of the rights are held, and a table that is in other groups
 * too is told to join the rights of all of them.
 */
export const RightsSection: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessRights',
	components: {
		Alert,
		BIcon,
		Checkbox,
		DifferLabel,
		Switcher,
	},
	setup(): Object
	{
		return { AlertDesign, CheckboxSize, iconSet: Outline };
	},
	computed: {
		value(): TableAccessState
		{
			return this.$store.state.value;
		},
		isReadOnly(): boolean
		{
			return this.$store.state.isReadOnly;
		},
		// The roles holding different rights do not inherit all alike: their own rights are open to be set.
		areRightsDisabled(): boolean
		{
			return this.isReadOnly || (this.value.isInherited && !this.areRightsMixed);
		},
		// The roles hold different rights and each keeps its own: nothing of the window is set to them.
		areRightsMixed(): boolean
		{
			return this.$store.state.areRightsMixed;
		},
		rights(): Array<{ code: TableRightCode, phraseId: string }>
		{
			return [
				{ code: TableRight.view, phraseId: 'BI_TABLE_ACCESS_VIEW' },
				{ code: TableRight.edit, phraseId: 'BI_TABLE_ACCESS_EDIT' },
				{ code: TableRight.export, phraseId: 'BI_TABLE_ACCESS_EXPORT' },
			];
		},
		inheritText(): string
		{
			const groupTitle: string = this.$store.state.group.title;
			if (groupTitle === '')
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_SWITCH');
			}

			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_SWITCH_GROUP', { '#GROUP#': groupTitle });
		},
		switcherOptions(): Object
		{
			return {
				size: 'large',
				useAirDesign: true,
				style: AirSwitcherStyle.SOLID,
				accessible: true,
				ariaLabelledBy: this.inheritTextId,
			};
		},
		// Inherited, the rows show the rights of the group of the row; without them, the rights are not shown.
		shownRights(): TableRights
		{
			// Different rights of the roles are not shown: Apply sets the checked ones to all of them.
			if (this.areRightsMixed)
			{
				return { view: false, edit: false, export: false };
			}

			if (!this.value.isInherited)
			{
				return this.value;
			}

			return this.$store.state.group.rights ?? { view: false, edit: false, export: false };
		},
		// The quotes and the separator of the titles belong to the language: they come with the phrases.
		otherGroupsText(): string
		{
			const titles: string[] = this.$store.state.group.otherTitles;
			const loc = this.$Bitrix.Loc;
			if (titles.length === 0)
			{
				return '';
			}

			if (titles.length === 1)
			{
				return loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUP', { '#GROUP#': titles[0] });
			}

			const groups: string = titles
				.map((title: string) => loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS_ITEM', { '#GROUP#': title }))
				.join(loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS_SEPARATOR'));

			return loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS', { '#GROUPS#': groups });
		},
		titleId(): string
		{
			return `biconnector-table-access-rights-title-${this.$.uid}`;
		},
		hintId(): string
		{
			return `biconnector-table-access-rights-hint-${this.$.uid}`;
		},
		hasDifferentRights(): boolean
		{
			return this.$store.state.hasDifferentRights;
		},
		keepRightsId(): string
		{
			return `biconnector-table-access-keep-rights-${this.$.uid}`;
		},
		mixedHintId(): string
		{
			return `biconnector-table-access-rights-mixed-${this.$.uid}`;
		},
		inheritTextId(): string
		{
			return `biconnector-table-access-inherit-text-${this.$.uid}`;
		},
	},
	mounted(): void
	{
		// The switcher of the design system is drawn outside the template: the first focus is put on it here.
		const switcher: HTMLElement | null = this.$refs.inherit?.querySelector('.ui-switcher') ?? null;
		if (switcher && !this.isReadOnly)
		{
			switcher.dataset.autofocus = 'true';
		}
	},
	methods: {
		setInherited(isInherited: boolean): void
		{
			if (!this.isReadOnly)
			{
				this.$store.commit('setInherited', isInherited);
			}
		},
		setRight(code: TableRightCode, isOn: boolean): void
		{
			if (this.areRightsMixed)
			{
				this.$store.commit('startOwnRights');
			}

			this.$store.commit('setRight', { code, isOn });
		},
		tileId(code: TableRightCode): string
		{
			return `biconnector-table-access-right-${code}-${this.$.uid}`;
		},
	},
	// language=Vue
	template: `
		<section class="biconnector-table-access__card" :aria-labelledby="titleId" :aria-describedby="hintId">
			<div class="biconnector-table-access__card-heading">
				<div class="biconnector-table-access__title-row">
					<div :id="titleId" class="biconnector-table-access__section-title">
						{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TABLE_TITLE') }}
					</div>
					<DifferLabel
						v-if="hasDifferentRights"
						:id="isReadOnly ? mixedHintId : null"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_MIXED')"
						data-testid="biconnector-table-access-rights-mixed"
					/>
					<div
						v-if="hasDifferentRights && !isReadOnly"
						:id="mixedHintId"
						class="biconnector-table-access__keep"
						data-testid="biconnector-table-access-keep-rights"
					>
						<label :for="keepRightsId">{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_KEEP_RIGHTS') }}</label>
						<Checkbox
							:id="keepRightsId"
							:modelValue="areRightsMixed"
							:size="CheckboxSize.Sm"
							data-testid="biconnector-table-access-keep-rights-checkbox"
							@update:modelValue="$store.commit('setKeepRoleRights', $event)"
						/>
					</div>
				</div>
				<div
					:id="hintId"
					class="biconnector-table-access__hint"
					data-testid="biconnector-table-access-rights-hint"
				>
					{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TABLE_HINT') }}
				</div>
			</div>
			<div class="biconnector-table-access__master">
				<div class="biconnector-table-access__master-row">
					<span
						:id="inheritTextId"
						class="biconnector-table-access__master-text"
						:class="{ '--off': !value.isInherited || areRightsMixed }"
						data-testid="biconnector-table-access-inherit-text"
					>{{ inheritText }}</span>
					<div
						ref="inherit"
						class="biconnector-table-access__switcher"
						data-testid="biconnector-table-access-inherit"
					>
						<Switcher
							:isChecked="value.isInherited && !areRightsMixed"
							:isDisabled="isReadOnly"
							:options="switcherOptions"
							@check="setInherited(true)"
							@uncheck="setInherited(false)"
						/>
					</div>
				</div>
			</div>
			<div
				class="biconnector-table-access__rights"
				role="group"
				:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_ARIA')"
				:aria-describedby="areRightsMixed ? mixedHintId : null"
				:aria-disabled="areRightsDisabled ? 'true' : null"
			>
				<div
					v-for="right in rights"
					:key="right.code"
					class="biconnector-table-access__tile"
					:class="{ '--checked': shownRights[right.code], '--disabled': areRightsDisabled }"
				>
					<label :for="tileId(right.code)" class="biconnector-table-access__tile-label">
						{{ $Bitrix.Loc.getMessage(right.phraseId) }}
					</label>
					<Checkbox
						:id="tileId(right.code)"
						:modelValue="shownRights[right.code]"
						:disabled="areRightsDisabled"
						:data-testid="'biconnector-table-access-' + right.code"
						@update:modelValue="setRight(right.code, $event)"
					/>
				</div>
			</div>
			<Alert
				v-if="value.isInherited && otherGroupsText"
				:design="AlertDesign.tintedWarning"
				class="biconnector-table-access__notice"
				data-testid="biconnector-table-access-other-groups"
			>
				<span class="biconnector-table-access__alert">
					<BIcon
						class="biconnector-table-access__alert-icon"
						:name="iconSet.INFO_CIRCLE"
						:size="16"
						aria-hidden="true"
					/>
					<span>{{ otherGroupsText }}</span>
				</span>
			</Alert>
		</section>
	`,
};
