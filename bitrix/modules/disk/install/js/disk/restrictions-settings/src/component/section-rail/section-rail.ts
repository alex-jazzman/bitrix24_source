import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { defineComponent, type PropType } from 'ui.vue3';
import { HeadlineSm, TextSm } from 'ui.system.typography.vue';

import { type Sections } from '../../model/sections/sections';
import { type SectionId } from '../../model/sections/types';

import './section-rail.css';

// The name a section is called by on the rail: the heading of the section itself where it is short
// enough to stand there, a name of its own where the heading would be a line of the rail too long.
const SECTION_RAIL_KEYS: Readonly<Record<SectionId, string>> = Object.freeze({
	formats: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE',
	quota: 'DISK_RESTRICTIONS_SETTINGS_RAIL_QUOTA',
});

// The title of the rail is what the whole of it is called by, so the rail points at it.
const TITLE_ID = 'disk-restrictions-settings-rail-title';

/**
 * The rail of the sections: it opens one of them and does nothing else - the address of the page
 * stays as it is and nothing is read anew. The composition it draws is the one the server allowed,
 * and a composition of one is drawn as well: the section is then seen to be one of several, which
 * is what the page is built of.
 *
 * Items are buttons, not links: there is nowhere to go. The open one is marked twice - by the fill
 * and by `aria-current` - so it is not the colour alone that tells where the administrator stands.
 * Buttons of a navigation and not tabs: a tab list owns the panels it names and answers the arrow
 * keys instead of Tab, while the panels here are drawn by the page above and the items are walked
 * with Tab like the rest of the screen.
 *
 * The title names the whole of the rail. A page whose own layout draws that name already would
 * carry it twice, so the title goes off the screen there rather than out of the markup: the
 * navigation goes on being named by it.
 */
export const SectionRail = defineComponent({
	name: 'DiskRestrictionsSettingsSectionRail',
	components: {
		HeadlineSm,
		TextSm,
	},
	// <visually-hidden> is an element of ui.a11y, not a component of the section.
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		sections: {
			type: Object as PropType<Sections>,
			required: true,
		},
		showTitle: {
			type: Boolean,
			default: true,
		},
	},
	setup(): Object
	{
		return { titleId: TITLE_ID };
	},
	computed: {
		title(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RAIL_TITLE') ?? '';
		},
	},
	methods: {
		sectionName(sectionId: SectionId): string
		{
			return Loc.getMessage(SECTION_RAIL_KEYS[sectionId]) ?? '';
		},
		/**
		 * The section stands beside the rail and is opened by it, so the reading is taken there:
		 * everything under the rail is another section now, and the rail itself looks as it did.
		 *
		 * The panel is drawn by the page above, so the rail takes it by its place beside itself:
		 * a mark of its own would have to be put there by that page, and this one is not it.
		 */
		focusSection(): void
		{
			const panel = this.$el?.nextElementSibling;

			if (!(panel instanceof HTMLElement))
			{
				return;
			}

			if (!panel.hasAttribute('tabindex'))
			{
				panel.setAttribute('tabindex', '-1');
			}

			panel.focus();
		},
		// The section already open is opened by nothing: neither the focus nor the reading is
		// taken anywhere, and the same name said twice would be said about no change at all.
		async handleSelect(sectionId: SectionId): Promise<void>
		{
			if (sectionId === this.sections.current)
			{
				return;
			}

			this.sections.select(sectionId);

			await this.$nextTick();
			this.focusSection();
			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RAIL_OPENED_ANNOUNCE', {
				'#SECTION#': this.sectionName(sectionId),
			}) ?? '');
		},
	},
	template: `
		<nav
			class="disk-restrictions-settings-section-rail"
			:aria-labelledby="titleId"
			data-testid="disk-restrictions-rail-box"
		>
			<HeadlineSm
				v-if="showTitle"
				:id="titleId"
				class="disk-restrictions-settings-section-rail__title"
				data-testid="disk-restrictions-rail-title"
			>
				{{ title }}
			</HeadlineSm>
			<visually-hidden v-else :id="titleId" data-testid="disk-restrictions-rail-title">
				{{ title }}
			</visually-hidden>
			<TextSm
				v-for="sectionId in sections.available"
				:key="sectionId"
				tag="button"
				type="button"
				class="disk-restrictions-settings-section-rail__item"
				:class="{ '--selected': sectionId === sections.current }"
				:aria-current="sectionId === sections.current ? 'true' : null"
				:data-testid="'disk-restrictions-rail-item-' + sectionId"
				@click="handleSelect(sectionId)"
			>
				{{ sectionName(sectionId) }}
			</TextSm>
		</nav>
	`,
});
