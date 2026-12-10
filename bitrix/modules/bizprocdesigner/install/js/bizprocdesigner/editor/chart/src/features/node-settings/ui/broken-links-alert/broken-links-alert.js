import { mapState } from 'ui.vue3.pinia';

import {
	CONSTRUCTION_TYPES,
	type Construction,
	type NodeBrokenLinkItem,
	type NodeBrokenLinkSections,
	type NodeSettings,
	resolveNodeBrokenLinkSections,
	useNodeSettingsStore,
} from '../../../../entities/node-settings';
import { useLoc, type GetMessage } from '../../../../shared/composables';
import { BROKEN_LINKS_SCOPES, BrokenLinksNotice } from '../../../../shared/ui';
import { isRulesSectionShown } from '../edit-node-settings-form/edit-node-settings-form';
import { isRelationsBlockShown } from '../relations-block/relations-block';

// The conditional sections of this panel. The general one is laid out for every node and is therefore
// the one place able to speak for the node as a whole; these two the node may not lay out at all.
const CONDITIONAL_SECTIONS = [BROKEN_LINKS_SCOPES.rules, BROKEN_LINKS_SCOPES.relations];

// The sections in the order the panel lays them out, which is the order the one speaking warning is
// picked in (announcingSection).
const SECTIONS_IN_PANEL_ORDER = [BROKEN_LINKS_SCOPES.general, ...CONDITIONAL_SECTIONS];

// The base of the ids of this panel (DTO-01).
const TEST_ID_BASE = 'bizprocdesigner-node-settings-broken-links';

/**
 * Constructions the server describes by the fields of their form: only they can be asked which of
 * their fields a reference is written in, and only for them does the approach go on past the card
 * (ALG-02). A condition, a filter and an output carry their value in the construction itself.
 */
const FIELD_FORM_CONSTRUCTION_TYPES = new Set([CONSTRUCTION_TYPES.ACTION, CONSTRUCTION_TYPES.BASE_SETTINGS]);

// Every construction of the node, whichever rule and whichever card of it they stand in.
function constructionsOf(nodeSettings: NodeSettings | null): Array<Construction>
{
	return [...(nodeSettings?.rules?.values() ?? []), ...(nodeSettings?.relations?.values() ?? [])]
		.flatMap((rule) => rule?.ruleCards ?? [])
		.flatMap((ruleCard) => ruleCard?.constructions ?? [])
	;
}

type BrokenLinksAlertSetup = {
	getMessage: GetMessage,
	testIdBase: string,
};

// @vue/component
export const BrokenLinksAlert = {
	name: 'BrokenLinksAlert',
	components: {
		BrokenLinksNotice,
	},
	inject: {
		/**
		 * The approach of the panel to a construction of the rules tab. Absent outside the panel - a
		 * warning mounted on its own names the references and leads nowhere.
		 */
		leadToConstruction: { default: null },
	},
	props: {
		/**
		 * The section of the panel this warning speaks for: it names the references written in that
		 * section and none of the others.
		 */
		section: {
			type: String,
			required: true,
		},
	},
	setup(): BrokenLinksAlertSetup
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			testIdBase: TEST_ID_BASE,
		};
	},
	computed:
	{
		...mapState(useNodeSettingsStore, [
			'block',
			'brokenLinks',
			'nodeSettings',
			'ports',
			'isBlockAvailable',
			'isRulesSurfaceAbsent',
		]),
		/**
		 * The references of the node laid out by the section each of them is written in. Computed over
		 * the list and the settings both, and not written down when the list arrives: the list is asked
		 * for without waiting and may land before the settings of the node do, and a reactive layout
		 * makes the order of the two unobservable - until the settings are in, a reference has no
		 * construction to belong to and waits in the general section, and once they are in it stands in
		 * the section it is written in.
		 */
		brokenLinkSections(): NodeBrokenLinkSections
		{
			return resolveNodeBrokenLinkSections(this.brokenLinks, this.nodeSettings);
		},
		// Sections this node does not lay out. Their references have no section of their own to be named
		// in, so the general one names them (see sectionItems).
		hiddenSections(): Array<string>
		{
			return CONDITIONAL_SECTIONS.filter((section: string) => !this.isSectionShown(section));
		},
		// The references this warning names (sectionItems).
		items(): Array<NodeBrokenLinkItem>
		{
			return this.sectionItems(this.section);
		},
		/**
		 * The section whose warning speaks for the node: the first one with something to name. One and
		 * the same trouble is written in one and the same phrase in every section, so announcing it
		 * once per section would repeat it up to three times (WCAG 4.1.3).
		 *
		 * Read off the references alone, and the layout needs no second reading: a section with
		 * references to name is on screen whenever the general one has none, because it is exactly the
		 * references of the sections the node does not lay out that the general section adopts
		 * (sectionItems).
		 */
		announcingSection(): ?string
		{
			return SECTIONS_IN_PANEL_ORDER.find(
				(section: string) => this.sectionItems(section).length > 0,
			) ?? null;
		},
		shouldAnnounce(): boolean
		{
			return this.announcingSection === this.section;
		},
		/**
		 * Names the action of an addressed reference twice over: as the hint of the mouse and as the
		 * accessible name of the button, where the reference itself is appended to it.
		 *
		 * One caption for the whole list, the field one: where the construction has a form of fields the
		 * press does reach the field, and where it has none it reaches the card instead. A second caption
		 * per reference would cost more than the inaccuracy of the second case.
		 */
		goToSettingText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_GO_TO_FIELD') ?? '';
		},
	},
	methods:
	{
		/**
		 * The references of a section of the panel. Its own, plus - for the general section - those of
		 * the sections the node does not lay out: the general section is rendered for every node and is
		 * therefore the guaranteed place, so the set of the references the panel shows equals the list
		 * of the server whatever the sections of the node are.
		 *
		 * A reference is named once per section: one the general section already names of its own stays
		 * named once, because adoption adds only what would otherwise be lost. A reference written in
		 * two sections that are both on screen is named in both - that is what tells the user where it
		 * is written (ALG-01).
		 */
		sectionItems(section: string): Array<NodeBrokenLinkItem>
		{
			const sections = this.brokenLinkSections;
			// A conditional section owns its own references and nothing else: this warning stands inside
			// that section, so it is on screen exactly when the section is.
			if (section !== BROKEN_LINKS_SCOPES.general)
			{
				return sections[section] ?? [];
			}

			const byLink: Map<string, NodeBrokenLinkItem> = new Map();
			[sections.general, ...this.hiddenSections.map((hidden: string) => sections[hidden] ?? [])]
				.flat()
				.forEach((item: NodeBrokenLinkItem) => {
					if (!byLink.has(item.link))
					{
						byLink.set(item.link, item);
					}
				});

			// The order inside a section is the order of the list of the server.
			return Object.values(this.brokenLinks ?? {})
				.map((link: string) => byLink.get(link))
				.filter((item: ?NodeBrokenLinkItem) => item !== undefined)
			;
		},
		/**
		 * Whether the conditional section is laid out for this node. Each gate is read where it already
		 * lives: the rules section answers by the helper its own form reads as well, the relations block
		 * by the descriptor of the loaded node - a second reading of either would let the two disagree.
		 */
		isSectionShown(section: string): boolean
		{
			if (section === BROKEN_LINKS_SCOPES.rules)
			{
				return isRulesSectionShown(this.ports, this.block, this.isRulesSurfaceAbsent);
			}

			return isRelationsBlockShown(this.block, this.isBlockAvailable);
		},
		// Whether the construction is one the server describes by the fields of its form.
		hasFieldForm(constructionId: ?string): boolean
		{
			const construction = constructionsOf(this.nodeSettings).find(
				(candidate: Construction) => candidate.id === constructionId,
			);

			return FIELD_FORM_CONSTRUCTION_TYPES.has(construction?.type);
		},
		/**
		 * Leads the panel to the construction the reference is written in, and marks the row it lands on.
		 * The reference names the place for the user, so it is what both announcements speak of: the
		 * construction itself carries no caption of its own.
		 */
		goToSetting(item: NodeBrokenLinkItem): void
		{
			if (!this.leadToConstruction)
			{
				console.warn('leadToConstruction is not provided');

				return;
			}

			void this.leadToConstruction({
				targets: [item.target],
				// What the approach needs to go on past the card and ask the form of the construction
				// which of its fields the reference is written in (ALG-02).
				link: item.link,
				hasFieldForm: this.hasFieldForm(item.target?.constructionId),
				getReachedAnnouncement: () => this.getMessage(
					'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BROKEN_LINK_GO_TO_SETTING_ANNOUNCE',
					{ '#SETTING#': item.link },
				),
				// A press that looks and behaves as a button must not pass silently for an approach that
				// took place: a row that cannot be brought on screen is announced instead.
				unreachableAnnouncement: this.getMessage(
					'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BROKEN_LINK_SETTING_HIDDEN_ANNOUNCE',
					{ '#SETTING#': item.link },
				),
				shouldHighlightRow: true,
			});
		},
	},
	/**
	 * The closing of the warning is remembered by the warning itself: this instance outlives the render
	 * of its section, so the `dismiss` event has nothing to add here.
	 */
	template: `
		<BrokenLinksNotice
			:items="items"
			:scope="section"
			:goToLabel="goToSettingText"
			:shouldAnnounce="shouldAnnounce"
			:testIdBase="testIdBase"
			@itemClick="goToSetting"
		/>
	`,
};
