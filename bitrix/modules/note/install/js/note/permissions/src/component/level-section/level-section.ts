import { Dom, Event, Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import {
	type Dialog as SelectorDialog,
	type DialogOptions as SelectorDialogOptions,
	type EntityOptions,
	TagSelector,
} from 'ui.entity-selector';
import { Hint } from 'ui.hint';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { NoteThemeContext } from 'note.ui.theme-context';

import { EntityType, GrantScope, META_USER_ALL_USERS, PermissionsKind, type GrantLevelValue } from '../../const';
import { AutosavePermissions } from '../../feature/autosave-permissions/autosave-permissions';
import { decodeSubjectCode, encodeSubjectCode } from '../../lib/subject-code/subject-code';
import { useNotePermissionsStore, type MemberModel } from '../../model/permissions';

import './level-section.css';

// The application root sets note-mobile from the server flag or the window width (note-app.js);
// it names the layout of the page, never the mobile application.
function isMobileLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile');
}

const MOBILE_DIALOG_HEIGHT = 280;
const DESKTOP_DIALOG_HEIGHT = 420;

type SelectorItem = {
	getEntityId?: () => string,
	// An item id arrives as a number for users and as text for departments and projects.
	getId?: () => string | number,
	getTitle?: () => string,
};

type SelectorTag = SelectorItem & {
	getContainer?: () => HTMLElement | null,
};

type LevelSectionData = {
	selector: TagSelector | null,
	scrollSyncHandler: ((event: globalThis.Event) => void) | null,
	// Guards the store → selector direction: a tag this component takes off itself must not be
	// reported back to the store as a gesture.
	syncing: boolean,
};

export const NotePermissionsLevelSection = defineComponent({
	name: 'NotePermissionsLevelSection',
	components: { TextSm },
	props: {
		level: {
			type: String as PropType<GrantLevelValue>,
			required: true,
		},
		title: {
			type: String,
			default: '',
		},
		hintText: {
			type: String,
			default: '',
		},
		required: {
			type: Boolean,
			default: false,
		},
	},
	data(): LevelSectionData
	{
		return {
			selector: null,
			scrollSyncHandler: null,
			syncing: false,
		};
	},
	computed: {
		titleId(): string
		{
			return `note-permissions-section-title-${this.level}`;
		},
		requiredId(): string
		{
			return `note-permissions-section-required-${this.level}`;
		},
		hintId(): string
		{
			return `note-permissions-section-hint-${this.level}`;
		},
		// Three selectors of the window offer the same "Add", and the level is the only thing that
		// tells them apart.
		groupLabelledBy(): string
		{
			return this.required ? `${this.titleId} ${this.requiredId}` : this.titleId;
		},
		...mapState(useNotePermissionsStore, [
			'kind',
			'targetId',
			'byLevel',
			'subtreeScopeEnabled',
			'hasExplicitMember',
			'inheritedMembers',
		]),
		memberCodes(): string[]
		{
			return Object.keys(this.byLevel[this.level] ?? {});
		},
		selectorContext(): string
		{
			const base = this.kind === PermissionsKind.Document
				? `NOTE_DOCUMENT_PERMISSIONS_${this.targetId}`
				: `NOTE_COLLECTION_PERMISSIONS_${this.targetId ?? 'NEW'}`;

			return `${base}_${this.level.toUpperCase()}`;
		},
	},
	watch: {
		// A subject given a grant on another section is dropped here by the store, and this is the
		// only place that learns about it: the selectors of the sections know nothing of each other.
		memberCodes(next: string[], previous: string[]): void
		{
			for (const subjectCode of previous)
			{
				if (!next.includes(subjectCode))
				{
					this.dropTag(subjectCode);
				}
			}
		},
	},
	mounted(): void
	{
		const selector = markRaw(this.createSelector());
		this.selector = selector;
		NoteThemeContext.applyToTagSelectorOnce(selector);
		selector.renderTo(this.$refs.selector as HTMLElement);
		// Covers tags that were already materialised before `onAfterTagAdd` was subscribed.
		for (const tag of selector.getTags() ?? [])
		{
			this.decorateInheritedTag(tag as SelectorTag);
		}

		this.renderHint();
	},
	beforeUnmount(): void
	{
		this.unsubscribeScrollSync();
		this.selector?.getDialog()?.destroy();
		this.selector = null;
	},
	methods: {
		...mapActions(useNotePermissionsStore, ['moveMemberToLevel', 'removeMember']),

		renderHint(): void
		{
			const hintText = this.hintText.trim();
			if (hintText === '')
			{
				return;
			}

			const hintNode = Hint.createNode(hintText);
			if (hintNode)
			{
				Dom.addClass(hintNode, 'note-permissions-popup__section-title-hint');
				// `ui.hint` shows on hover only and carries no name; the same words are read from the
				// description of the group instead, so the icon itself is decoration.
				Dom.attr(hintNode, 'aria-hidden', 'true');
				Dom.append(hintNode, this.$refs.title as HTMLElement);
			}
		},

		createSelector(): TagSelector
		{
			// Inherited grants ride in as ordinary preselected items — that is what resolves their
			// real names through the entity providers — but `undeselectedItems` makes the platform
			// render them without a remove cross and refuse deselection.
			const undeselectedItems = this.buildInheritedItems();
			const isMobile = isMobileLayout();

			// `targetNode` is set by TagSelector itself, so the options it forwards are partial.
			const dialogOptions: Partial<SelectorDialogOptions> = {
				context: this.selectorContext,
				entities: this.buildEntities(),
				preselectedItems: [...this.buildExplicitItems(), ...undeselectedItems],
				undeselectedItems,
				height: isMobile ? MOBILE_DIALOG_HEIGHT : DESKTOP_DIALOG_HEIGHT,
				// Disable keyboard-focus on the first list item: after every ajax load and on tab
				// change Dialog calls focusOnFirstNode() → itemNode.focus(), which blurs the textbox
				// and dismisses the mobile soft keyboard mid-typing. Keyboard navigation isn't
				// relevant on touch devices anyway.
				focusOnFirst: isMobile ? false : undefined,
				popupOptions: {
					className: `${NoteThemeContext.getDesignSystemContext()} note-permissions-tag-selector-popup`,
				},
				// dialog.handleAutoHide(entity-selector/dialog.js) returns true (close) for any
				// outside click except inside the popup or a non-empty textbox. On mobile that means
				// tapping the empty textbox closes the dropdown AND auto-hides the textbox via
				// handlePopupAfterClose → hideTextBox(). Override so any tap within the tag-selector
				// container keeps it open.
				autoHideHandler: isMobile ? this.keepOpenInsideSelector : undefined,
				events: {
					'Item:onSelect': (event: BaseEvent) => this.handleItemSelect(event),
					'Item:onDeselect': (event: BaseEvent) => this.handleItemDeselect(event),
					onShow: (event: BaseEvent) => this.subscribeScrollSync(event?.getTarget?.()),
					onHide: () => this.unsubscribeScrollSync(),
				},
			};

			const tagSelector = new TagSelector({
				multiple: true,
				addButtonCaption: this.loc('NOTE_PERMISSIONS_POPUP_ADD'),
				dialogOptions: dialogOptions as SelectorDialogOptions,
				events: {
					// Preselected items resolve asynchronously through the providers, so inherited
					// tags appear after construction — this is where their "inherited" hint is attached.
					onAfterTagAdd: (event) => this.decorateInheritedTag(event?.getData?.()?.tag),
				},
			});

			if (isMobile)
			{
				// Suppress every programmatic focus on the textbox. TagSelector.handleAddButtonClick
				// calls focusTextBox synchronously (input.focus()) which on mobile pops the soft
				// keyboard the user didn't ask for. Dialog also calls focusTextBox via focusSearch from
				// popup show (double-rAF), every ajax load, Item:onSelect, tag remove, tab switch —
				// each re-focus on an already-focused input dismisses the keyboard. Patch must be
				// installed at construction time, before handleAddButtonClick can fire (it runs before
				// Dialog's onShow event).
				tagSelector.focusTextBox = () => {};
			}

			return tagSelector;
		},

		keepOpenInsideSelector(event: MouseEvent, dialog: SelectorDialog): boolean
		{
			const container = dialog?.getTagSelector()?.getContainer();

			return !(container && event?.target instanceof Node && container.contains(event.target));
		},

		subscribeScrollSync(dialog: SelectorDialog | null): void
		{
			this.unsubscribeScrollSync();
			this.scrollSyncHandler = (scrollEvent: globalThis.Event): void => {
				const popup = dialog?.getPopup();
				const popupEl = popup?.getPopupContainer();
				if (popupEl && scrollEvent.target instanceof Node && popupEl.contains(scrollEvent.target))
				{
					return;
				}

				popup?.adjustPosition({ forceBindPosition: true });
			};
			Event.bind(document, 'scroll', this.scrollSyncHandler, { capture: true, passive: true });
		},

		unsubscribeScrollSync(): void
		{
			if (this.scrollSyncHandler)
			{
				Event.unbind(document, 'scroll', this.scrollSyncHandler, true);
				this.scrollSyncHandler = null;
			}
		},

		buildExplicitItems(): Array<[string, string]>
		{
			return Object.values(this.byLevel[this.level] ?? {})
				.filter((member: MemberModel) => member.entityId !== '' && member.entityItemId !== '')
				.map((member: MemberModel) => [member.entityId, member.entityItemId]);
		},

		/**
		 * A subject can hold both an inherited grant from an ancestor and an explicit grant of its own
		 * at the same level — different rows, same tag in the selector. The explicit one wins here: it
		 * is the row this window owns, and listing the subject as inherited would preselect it twice
		 * and lock the tag through `undeselectedItems`, leaving the moderator unable to revoke their
		 * own grant. Revoking it uncovers the inherited grant, which reappears read-only on reopen.
		 */
		buildInheritedItems(): Array<[string, string]>
		{
			return this.inheritedMembers(this.level)
				.filter((member: MemberModel) => (
					member.entityId !== ''
					&& member.entityItemId !== ''
					&& !this.hasExplicitMember(this.level, member.subjectCode)
				))
				.map((member: MemberModel) => [member.entityId, member.entityItemId]);
		},

		buildEntities(): EntityOptions[]
		{
			// Suppress SN footer ("Invite employee" / "Create project" / "Create chat"):
			// UserProvider reads showInvitationFooter; ProjectProvider reads createProjectLink.
			const entities: EntityOptions[] = [
				{ id: 'user', options: { showInvitationFooter: false } },
				{ id: 'project', options: { createProjectLink: false } },
				{
					id: 'department',
					options: { selectMode: 'usersAndDepartments', allowSelectRootDepartment: true },
				},
			];

			if (this.kind === PermissionsKind.Collection)
			{
				entities.push({ id: EntityType.MetaUser, options: { [META_USER_ALL_USERS]: true } });
			}

			return entities;
		},

		handleItemSelect(event: BaseEvent): void
		{
			if (this.syncing)
			{
				return;
			}

			const item = event?.getData?.()?.item;
			const member = item ? this.itemToMember(item) : null;
			if (member?.subjectCode)
			{
				this.moveMemberToLevel(this.level, member);
				AutosavePermissions.schedule();
			}
		},

		handleItemDeselect(event: BaseEvent): void
		{
			if (this.syncing)
			{
				return;
			}

			const item = event?.getData?.()?.item;
			const subjectCode = item ? this.subjectCodeOf(item) : '';
			if (subjectCode === '')
			{
				return;
			}

			// Inherited grants live outside byLevel; `undeselectedItems` should already block this, so
			// the guard only keeps a stray deselect from silently doing nothing meaningful. A subject
			// that ALSO holds an own grant is not blocked — that grant is exactly what is revoked.
			if (!this.hasExplicitMember(this.level, subjectCode))
			{
				return;
			}

			this.removeMember(this.level, subjectCode);
			AutosavePermissions.schedule();
		},

		dropTag(subjectCode: string): void
		{
			const selector = this.selector;
			// Matched through the subject code rather than through `{ id, entityId }`: TagSelector
			// compares ids strictly, and a user id lives in a tag as a number and in a code as text.
			const tag = selector?.getTags()?.find((candidate: SelectorTag) => (
				this.subjectCodeOf(candidate) === subjectCode
			));
			if (!selector || !tag)
			{
				return;
			}

			this.syncing = true;
			try
			{
				selector.removeTag(tag, false);
			}
			finally
			{
				this.syncing = false;
			}
		},

		subjectCodeOf(item: SelectorItem | null | undefined): string
		{
			return encodeSubjectCode(String(item?.getEntityId?.() ?? ''), String(item?.getId?.() ?? ''));
		},

		itemToMember(item: SelectorItem): MemberModel
		{
			const entityId = String(item?.getEntityId?.() ?? '');
			const entityItemId = String(item?.getId?.() ?? '');
			const subjectCode = encodeSubjectCode(entityId, entityItemId);

			return {
				subjectCode,
				// Nothing else has ever been granted here: this is the code the grant travels under.
				wireCodes: [subjectCode],
				title: String(item?.getTitle?.() ?? '') || subjectCode,
				entityId,
				entityItemId,
				// A newly added grant follows the current scope toggle.
				scope: this.subtreeScopeEnabled ? GrantScope.Subtree : GrantScope.Document,
				inherited: false,
				sourceDocumentId: null,
				sourceDocumentTitle: '',
			};
		},

		// The hint names the document the grant comes from whenever the server reported it: the tag is
		// read-only here, so without the source name a moderator has no way to find where to revoke.
		inheritedHintText(member: MemberModel): string
		{
			const sourceTitle = member.sourceDocumentTitle.trim();
			if (sourceTitle === '')
			{
				return this.loc('NOTE_PERMISSIONS_POPUP_INHERITED_HINT');
			}

			return this.loc('NOTE_PERMISSIONS_POPUP_INHERITED_HINT_FROM').replace('#DOCUMENT#', sourceTitle);
		},

		// `ui.hint` renders its content as html.
		buildInheritedHint(member: MemberModel): string
		{
			return Text.encode(this.inheritedHintText(member));
		},

		// Marks a tag that stands for an inherited grant with the "inherited from the parent document"
		// hint. Non-removability itself comes from `undeselectedItems`, not from here.
		decorateInheritedTag(tag: SelectorTag | null | undefined): void
		{
			const container = tag?.getContainer?.();
			if (!container)
			{
				return;
			}

			const subjectCode = this.subjectCodeOf(tag);
			const member = this.inheritedMembers(this.level)
				.find((candidate: MemberModel) => candidate.subjectCode === subjectCode);
			// An own grant on the same subject keeps the tag removable, so it must not be dressed up
			// as read-only inherited either.
			if (!member || this.hasExplicitMember(this.level, subjectCode))
			{
				return;
			}

			Dom.addClass(container, 'note-permissions-popup__inherited-tag');
			container.setAttribute('data-hint', this.buildInheritedHint(member));
			container.setAttribute('data-hint-no-icon', 'Y');
			Hint.initNode(container);
			this.explainInheritedTag(container, this.inheritedHintText(member));
		},

		/**
		 * The hint on hover is the only thing that says why this tag has no remove cross, and a tag
		 * is neither focusable nor named: the words are put inside it so they are read with it.
		 */
		explainInheritedTag(container: HTMLElement, text: string): void
		{
			if (container.querySelector('.note-permissions-visually-hidden'))
			{
				return;
			}

			const note = document.createElement('span');
			note.className = 'note-permissions-visually-hidden';
			note.textContent = text;
			Dom.append(note, container);
		},
	},
	template: `
		<div class="note-permissions-popup__section" :data-level="level">
			<div ref="title" class="note-permissions-popup__section-title">
				<TextSm :id="titleId" accent tag="span" className="note-permissions-popup__section-title-text">
					{{ title }}<span
						v-if="required"
						class="note-permissions-popup__section-title-required"
						aria-hidden="true"
					>*</span>
				</TextSm>
				<span
					v-if="required"
					:id="requiredId"
					class="note-permissions-visually-hidden"
				>{{ loc('NOTE_PERMISSIONS_POPUP_SECTION_REQUIRED') }}</span>
				<span
					v-if="hintText !== ''"
					:id="hintId"
					class="note-permissions-visually-hidden"
				>{{ hintText }}</span>
			</div>
			<div
				ref="selector"
				class="note-permissions-popup__selector"
				role="group"
				:aria-labelledby="groupLabelledBy"
				:aria-describedby="hintText !== '' ? hintId : null"
			></div>
		</div>
	`,
});
