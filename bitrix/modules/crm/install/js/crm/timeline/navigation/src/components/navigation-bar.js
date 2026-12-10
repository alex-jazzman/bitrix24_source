import
{
	Loc,
}
	from 'main.core';
import
{
	LiveAnnouncer,
}
	from 'ui.a11y';
import { markRaw } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import 'ui.icon-set.outline';

import
{
	TypeSelector,
}
	from '../service/type-selector';
import { StockFilter } from '../service/stock-filter';
import { TypeMode } from '../model/navigation-snapshot.ts';
import
{
	SearchField,
}
	from './search-field';
import '../css/navigation.css';
export const NavigationBar = {
	name: 'CrmTimelineNavigationBar',
	components:
	{
		BIcon,
		Chip,
		SearchField,
		UiButton,
	},
	props:
	{
		controller:
		{
			type: Object,
			required: true,
		},
	},
	data()
	{
		return {
			state: this.controller.getState(),
			stockFilter: null,
			typeSelector: null,
			typesOpen: false,
		};
	},
	computed:
	{
		rows()
		{
			return this.state.catalog.done ? this.state.catalog.rows : [];
		},
		selected()
		{
			return this.state.snapshot.crm.typeKeys;
		},
		selectedDisplayTypes()
		{
			return this.selected;
		},
		typesTitle()
		{
			if (this.selectedDisplayTypes.length === 0)
			{
				return Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_ALL');
			}

			const first = this.typeTitle(this.selectedDisplayTypes[0]);
			const rest = this.selectedDisplayTypes.length - 1;
			if (this.state.snapshot.crm.typeMode === TypeMode.Except)
			{
				return rest === 0
					? Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_ONE', { '#TYPE#': first })
					: Loc.getMessage(
						'CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_MORE',
						{ '#TYPE#': first, '#COUNT#': String(rest) },
					);
			}

			return rest === 0
				? first
				: Loc.getMessage(
					'CRM_TIMELINE_NAV_TYPES_CHIP_MORE',
					{ '#TYPE#': first, '#COUNT#': String(rest) },
				);
		},
		typesTitleTooltip()
		{
			if (this.selectedDisplayTypes.length === 0)
			{
				return Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_TITLE');
			}

			const titles = this.selectedTypeTitles().join(', ');

			return this.state.snapshot.crm.typeMode === TypeMode.Except
				? Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_TITLE', { '#TYPES#': titles })
				: titles;
		},
		typesIcon()
		{
			const metadata = this.typeRows().get(this.selectedDisplayTypes[0]);

			return this.selectedDisplayTypes.length === 1
				? metadata?.icon ?? Outline.TIMELINE
				: Outline.TIMELINE;
		},
		typesClearable()
		{
			return this.selected.length > 0;
		},
		hasActiveConditions()
		{
			const { native, crm } = this.state.snapshot;
			const hasNativeFields = Object.values(native.fields).some((value) => {
				if (Array.isArray(value))
				{
					return value.length > 0;
				}

				return value !== '' && value !== null && value !== undefined && value !== false;
			});

			return native.find.trim() !== ''
				|| hasNativeFields
				|| crm.typeKeys.length > 0;
		},
		isHistoryEmpty()
		{
			return this.hasActiveConditions
				&& !this.state.history.refreshing
				&& !this.state.history.error
				&& this.state.history.items.length === 0
				&& this.state.history.fixedItems.length === 0;
		},
	},
	mounted()
	{
		this.stockFilter = markRaw(new StockFilter(this.state.snapshot.scopeId));
		this.typeSelector = markRaw(new TypeSelector(
			{
				onChange: (typeKeys) => this.controller.changeCrm(
					{
						typeKeys,
						typeIdentities: Object.fromEntries(
							typeKeys
								.filter((key) => key !== 'technical')
								.map((key) => [
									key,
									this.typeRows().get(key)?.identity
										?? this.state.snapshot.crm.typeIdentities[key],
								])
								.filter(([, identity]) => Boolean(identity)),
						),
					},
				),
				onModeChange: (typeMode) => this.controller.changeCrm({ typeMode }),
				onRetry: () => this.controller.retry(),
				onHide: () => this.onTypesHide(),
			},
		));
		this.updateTypeSelector();
		this.controller.setOnState((state) => {
			this.state = { ...state };
			this.updateTypeSelector();
			if (state.history.error)
			{
				LiveAnnouncer.announce(Loc.getMessage('CRM_TIMELINE_NAV_ERROR_ARIA_STATUS'), 'assertive');
			}
		});
	},
	beforeUnmount()
	{
		this.typeSelector?.destroy();
		this.stockFilter?.destroy();
		this.controller.setOnState(() => {});
	},
	methods:
	{
		loc(code)
		{
			return Loc.getMessage(code);
		},
		typeRows()
		{
			const rows = new Map(this.state.catalog.rows.map((row) => [row.key, row]));
			const selected = new Set(this.state.snapshot.crm.typeKeys);
			this.state.catalog.selectedRows.forEach((row) => {
				if (!row.removeOnly || selected.has(row.key))
				{
					rows.set(row.key, row);
				}
			});

			return rows;
		},
		typeTitle(key)
		{
			if (key === 'technical')
			{
				return Loc.getMessage('CRM_TIMELINE_NAV_TECHNICAL');
			}

			const metadata = this.typeRows().get(key);
			if (!metadata)
			{
				return key;
			}

			return metadata.title;
		},
		selectedTypeTitles()
		{
			const selected = new Set(this.selected);
			const ordered = this.state.catalog.rows.map(({ key }) => key).filter((key) => selected.has(key));
			const known = new Set(ordered);

			return [...ordered, ...this.selected.filter((key) => !known.has(key))]
				.map((key) => this.typeTitle(key));
		},
		toggleTypes()
		{
			this.updateTypeSelector();
			const isOpen = this.typeSelector?.toggle(this.$refs.typesTrigger) === true;
			this.typesOpen = isOpen;
			if (isOpen)
			{
				this.controller.openCatalog();
			}
			else
			{
				this.controller.closeCatalog();
			}
		},
		onTypesHide()
		{
			if (!this.typesOpen)
			{
				return;
			}
			this.typesOpen = false;
			this.controller.closeCatalog();
			this.$nextTick(() => this.$refs.typesTrigger?.querySelector('[role="button"]')?.focus());
		},
		updateTypeSelector()
		{
			this.typeSelector?.setState(
				{
					rows: this.rows,
					selected: this.selected,
					technicalPresent: this.state.catalog.technicalPresent,
					typeMode: this.state.snapshot.crm.typeMode,
					loading: !this.state.catalog.done && !this.state.catalog.error,
					error: this.state.catalog.error,
				},
			);
		},
		applySearch(value)
		{
			this.controller.applyNativeChange(
				{
					find: value,
				},
			);
		},
		clearTypes()
		{
			this.typeSelector?.hide();
			this.controller.changeCrm({ typeKeys: [], typeIdentities: {} });
		},
		handleTypesKeydown(event)
		{
			if (this.typesClearable && (event.key === 'Delete' || event.key === 'Backspace'))
			{
				event.preventDefault();
				this.clearTypes();
			}
		},
		openStockFilter(event)
		{
			this.typeSelector?.hide();
			this.stockFilter?.toggle(event.currentTarget);
		},
	},
	setup()
	{
		return {
			AirButtonStyle,
			ButtonSize,
			ChipDesign,
			ChipSize,
			Outline,
		};
	},
	template: `
		<section
			class="crm-timeline-navigation crm-timeline-navigation__panel --v4"
			data-testid="crm-timeline-navigation"
			:aria-busy="state.history.refreshing ? 'true' : 'false'"
		>
			<div class="crm-timeline__card_icon_container crm-timeline-navigation__logo" aria-hidden="true">
				<div class="crm-timeline__card_icon"><BIcon :name="Outline.SEARCH" :size="22"/></div>
			</div>
			<div class="crm-timeline-navigation__field-v4">
				<span
					ref="typesTrigger" class="crm-timeline-navigation__type-chip"
					@keydown="handleTypesKeydown"
				>
					<Chip
						:design="ChipDesign.Tinted" :size="ChipSize.Md" :icon="typesIcon"
						:text="typesTitle" :title="typesTitleTooltip"
						:dropdown="!typesClearable" :with-clear="typesClearable"
						data-testid="crm-timeline-navigation-types"
						role="button"
						:aria-label="loc('CRM_TIMELINE_NAV_TYPES_ARIA_OPEN')"
						aria-haspopup="dialog" :aria-expanded="typesOpen ? 'true' : 'false'"
						@click="toggleTypes" @clear="clearTypes" @keydown.space.prevent="toggleTypes"
					/>
				</span>
				<SearchField
					:model-value="state.snapshot.native.find" :loading="state.history.filtering"
					@apply="applySearch" @clear="applySearch('')"
				/>
				<button
					type="button" class="crm-timeline-navigation__action --stock"
					:aria-label="loc('CRM_TIMELINE_NAV_STOCK_FILTER')" :title="loc('CRM_TIMELINE_NAV_STOCK_FILTER')"
					aria-haspopup="dialog" @click.stop="openStockFilter"
				><BIcon :name="Outline.FILTER" :size="20"/></button>
			</div>
			<div v-if="state.history.error" role="status" class="crm-timeline-navigation__state">
				{{ loc('CRM_TIMELINE_NAV_ERROR_ARIA_STATUS') }}
				<UiButton
					:size="ButtonSize.EXTRA_SMALL" :style="AirButtonStyle.TINTED"
					:text="loc('CRM_TIMELINE_NAV_RETRY')" @click="controller.retry()"
				/>
			</div>
			<p v-else-if="state.history.refreshing" role="status" class="crm-timeline-navigation__sr-only">
				{{ loc('CRM_TIMELINE_NAV_LOADING_ARIA_STATUS') }}
			</p>
			<p v-else-if="isHistoryEmpty" role="status" class="crm-timeline-navigation__state">
				{{ loc('CRM_TIMELINE_NAV_EMPTY') }}
			</p>
		</section>
	`,
};
