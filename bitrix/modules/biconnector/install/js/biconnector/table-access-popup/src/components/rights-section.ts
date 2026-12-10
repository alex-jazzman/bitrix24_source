import { Dom } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox } from 'ui.system.checkbox.vue';
// The Vue checkbox lives in the bundle of ui.system.checkbox: its own extension loads no script.
import 'ui.system.checkbox';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import {
	type TableAccessState,
	type TableRightCode,
	type TableRights,
	TableRight,
} from '../model/table-access-value';

type Mode = { isInherited: boolean, testId: string, phraseId: string, icon: string };

/**
 * The rights of the table: it follows the rights of its group or holds its own. Inherited, the tiles of the rights
 * are held, and a table that is in other groups too is told to join the rights of all of them.
 */
export const RightsSection: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessRights',
	components: {
		Alert,
		BIcon,
		Checkbox,
		UiButton,
	},
	setup(): Object
	{
		return { AlertDesign, ButtonSize, iconSet: Outline };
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
		areRightsDisabled(): boolean
		{
			return this.isReadOnly || this.value.isInherited;
		},
		modes(): Mode[]
		{
			return [
				{
					isInherited: true,
					testId: 'biconnector-table-access-inherit',
					phraseId: 'BI_TABLE_ACCESS_POPUP_INHERIT',
					icon: Outline.COPY,
				},
				{
					isInherited: false,
					testId: 'biconnector-table-access-own',
					phraseId: 'BI_TABLE_ACCESS_POPUP_OWN',
					icon: Outline.SETTINGS,
				},
			];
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
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_NOTE');
			}

			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_NOTE_GROUP', { '#GROUP#': groupTitle });
		},
		// Inherited, the tiles show the rights of the group of the row; without them, the rights are not shown.
		shownRights(): TableRights
		{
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
	},
	watch: {
		'value.isInherited': function(): void
		{
			this.syncPressed();
		},
	},
	mounted(): void
	{
		this.syncPressed();
	},
	methods: {
		modeStyle(mode: Mode): string
		{
			return mode.isInherited === this.value.isInherited
				? AirButtonStyle.SELECTION
				: AirButtonStyle.OUTLINE_NO_ACCENT;
		},
		setInherited(isInherited: boolean): void
		{
			if (!this.isReadOnly)
			{
				this.$store.commit('setInherited', isInherited);
			}
		},
		setRight(code: TableRightCode, isOn: boolean): void
		{
			this.$store.commit('setRight', { code, isOn });
		},
		tileId(code: TableRightCode): string
		{
			return `biconnector-table-access-right-${code}-${this.$.uid}`;
		},
		/**
		 * The buttons of the design system live outside the template: their state and the first focus are put on
		 * them here.
		 */
		syncPressed(): void
		{
			for (const [index, mode] of this.modes.entries())
			{
				const node: HTMLElement | null = this.$refs.modeButtons?.[index]?.button?.getContainer() ?? null;
				if (node)
				{
					const isPressed: boolean = mode.isInherited === this.value.isInherited;
					Dom.attr(node, {
						'aria-pressed': isPressed ? 'true' : 'false',
						'data-autofocus': isPressed && !this.isReadOnly ? 'true' : null,
					});
				}
			}
		},
	},
	// language=Vue
	template: `
		<section class="biconnector-table-access__section" :aria-labelledby="titleId">
			<div :id="titleId" class="biconnector-table-access__section-title">
				{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_TITLE') }}
			</div>
			<div
				class="biconnector-table-access__modes"
				role="group"
				:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_MODE_ARIA')"
			>
				<UiButton
					v-for="mode in modes"
					:key="mode.testId"
					ref="modeButtons"
					:text="$Bitrix.Loc.getMessage(mode.phraseId)"
					:size="ButtonSize.MEDIUM"
					:style="modeStyle(mode)"
					:leftIcon="mode.icon"
					:disabled="isReadOnly"
					:dataset="{ testid: mode.testId }"
					@click="setInherited(mode.isInherited)"
				/>
			</div>
			<div
				v-if="value.isInherited"
				class="biconnector-table-access__note"
				data-testid="biconnector-table-access-inherit-note"
			>{{ inheritText }}</div>
			<div
				class="biconnector-table-access__rights"
				role="group"
				:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_ARIA')"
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
