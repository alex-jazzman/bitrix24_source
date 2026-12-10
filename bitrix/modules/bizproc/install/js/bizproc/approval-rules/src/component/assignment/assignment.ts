import { TagSelector } from 'ui.entity-selector';
import { Label } from 'ui.system.label.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { SELECTOR_CONTEXT, USER_ENTITY } from '../../const/approval';
import { type Assignment as AssignmentRow } from '../../const/types';
import { assignTo, unassignFrom } from '../../feature/assign-set/assign-set';
import { hasAssignment, voidAssignments } from '../../lib/assignment-list/assignment-list';
import { resolveUserNames } from '../../lib/user-name/user-name';

import './assignment.css';

const SELECTOR_WIDTH = 400;

/** A tag of `ui.entity-selector` as the events of the selector hand it over. */
type SelectorTag = {
	getId: () => string | number,
	getEntityId: () => string,
	getTitle: () => string,
};

type TagEvent = {
	getData: () => { tag?: SelectorTag } | null,
};

type Selector = {
	addTag: (options: { id: number, entityId: string, title: string }) => unknown,
	removeTag: (tag: SelectorTag) => void,
	renderTo: (node: HTMLElement) => void,
	getDialog: () => { destroy: () => void } | null,
};

/**
 * Handing the own set of the employee to their direct subordinates. Who the set may be handed to is
 * asked of the server and nothing else is offered: the very same subordination is checked again when
 * a task of the subordinate is parsed, so a hand-out stops acting by itself once the employee leaves.
 *
 * A hand-out that lost its subordination is shown as void rather than hidden or dropped: it acts no
 * more, but the head is the one who sees it and takes it back - nothing is cleaned up behind them.
 */
export const Assignment = defineComponent({
	name: 'BizprocApprovalRulesAssignment',
	components: {
		UiLabel: Label,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		/** the id of the own set; null until it is saved, and an unsaved set cannot be handed out */
		setId: {
			type: Number,
			default: null,
		},
		assignments: {
			type: Array as PropType<AssignmentRow[]>,
			required: true,
		},
		/**
		 * Who the set may be handed to. The server decides who they are and the editor asks it while it
		 * reads the state, so the block opens on the answer instead of asking for it once more itself.
		 */
		assignableIds: {
			type: Array as PropType<number[]>,
			default: () => [],
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['assign', 'unassign'],
	setup(): { LabelSize: typeof LabelSize, LabelStyle: typeof LabelStyle, busyUserIds: Set<number> }
	{
		return {
			LabelSize,
			LabelStyle,
			// the employees whose hand-out is on its way: a second press on them waits for the first answer
			busyUserIds: new Set<number>(),
		};
	},
	data(): { names: Record<number, string>, selector: Selector | null }
	{
		return {
			names: {},
			selector: null,
		};
	},
	computed:
	{
		canAssign(): boolean
		{
			return !this.readOnly && this.setId !== null;
		},
		/** An employee with nobody under them hands the set to nobody: the whole block stays away. */
		isVisible(): boolean
		{
			return this.assignableIds.length > 0 || this.assignments.length > 0;
		},
		voidRows(): AssignmentRow[]
		{
			return voidAssignments(this.assignments);
		},
		hasVoidRows(): boolean
		{
			return this.voidRows.length > 0;
		},
	},
	watch: {
		assignments(): void
		{
			void this.loadNames();
		},
	},
	async created(): Promise<void>
	{
		await this.loadNames();
	},
	mounted(): void
	{
		this.renderSelector();
	},
	beforeUnmount(): void
	{
		this.selector?.getDialog()?.destroy();
		this.selector = null;
	},
	methods:
	{
		/** The names of the void hand-outs: their tags tell who they are, their rows have to as well. */
		async loadNames(): Promise<void>
		{
			const resolved = await resolveUserNames(this.voidRows.map((row: AssignmentRow) => row.userId));
			const names: Record<number, string> = {};

			resolved.forEach((name: string, userId: number) => {
				names[userId] = name;
			});

			this.names = names;
		},
		selectorOptions(): Record<string, unknown>
		{
			return {
				multiple: true,
				readonly: this.readOnly,
				locked: !this.canAssign,
				addButtonCaption: this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_ADD'),
				addButtonCaptionMore: this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_ADD_MORE'),
				events: {
					onTagAdd: this.onTagAdd,
					onTagRemove: this.onTagRemove,
				},
				dialogOptions: {
					context: SELECTOR_CONTEXT,
					width: SELECTOR_WIDTH,
					showCreateButton: false,
					entities: [
						{
							id: USER_ENTITY,
							options: {
								// the list of the picker is the list of the server and nothing beside it
								userId: this.assignableIds,
								inviteEmployeeLink: false,
								inviteExtranetLink: false,
								inviteGuestLink: false,
								showInvitationFooter: false,
							},
						},
					],
					// a hand-out that lost its subordination is preselected too: the head removes it here
					preselectedItems: this.assignments.map(
						(row: AssignmentRow) => [USER_ENTITY, row.userId],
					),
				},
			};
		},
		/**
		 * The selector is built on the list the server has named: a picker that offers everybody for a
		 * moment is a picker that hands the set to somebody it should not.
		 */
		renderSelector(): void
		{
			const container = this.$refs.selector as HTMLElement | undefined;
			if (!container || this.selector)
			{
				return;
			}

			const selector = new TagSelector(this.selectorOptions()) as unknown as Selector;
			selector.renderTo(container);
			// the selector is a class instance: Vue must not wrap it in a reactive proxy
			this.selector = markRaw(selector);
		},
		userIdOfTag(tag: SelectorTag | null): number
		{
			return tag?.getEntityId() === USER_ENTITY ? Number(tag.getId()) : 0;
		},
		/**
		 * The tags of the hand-outs that are already there arrive on load as well, so a tag the list
		 * already knows hands nothing out a second time. The parent is told only who was handed the set:
		 * it adds them to the list as it stands, so hand-outs answered out of order do not undo each other.
		 */
		async onTagAdd(event: TagEvent): Promise<void>
		{
			const tag = event.getData()?.tag ?? null;
			const userId = this.userIdOfTag(tag);
			if (userId <= 0 || hasAssignment(this.assignments, userId) || this.busyUserIds.has(userId))
			{
				return;
			}

			this.busyUserIds.add(userId);
			try
			{
				if (await assignTo(this.canAssign ? this.setId : null, userId))
				{
					this.$emit('assign', userId);

					return;
				}

				// nothing was handed out, so no tag is left saying otherwise
				this.selector?.removeTag(tag as SelectorTag);
			}
			finally
			{
				this.busyUserIds.delete(userId);
			}
		},
		async onTagRemove(event: TagEvent): Promise<void>
		{
			const tag = event.getData()?.tag ?? null;
			const userId = this.userIdOfTag(tag);
			if (userId <= 0 || !hasAssignment(this.assignments, userId) || this.busyUserIds.has(userId))
			{
				return;
			}

			this.busyUserIds.add(userId);
			try
			{
				if (await unassignFrom(this.setId, userId))
				{
					this.$emit('unassign', userId);

					return;
				}

				// the hand-out is still there, so the tag goes back where it was taken from
				this.selector?.addTag({
					id: userId,
					entityId: USER_ENTITY,
					title: tag?.getTitle() ?? '',
				});
			}
			finally
			{
				this.busyUserIds.delete(userId);
			}
		},
		userName(userId: number): string
		{
			return this.names[userId] ?? this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_UNKNOWN_USER');
		},
	},
	template: `
		<div
			v-if="isVisible"
			class="bizproc-approval-rules-assignment"
			data-testid="bizproc-approval-rules-assignment"
		>
			<div class="bizproc-approval-rules-assignment__header">
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_TITLE') }}</BxTextSm>
				<BxText3Xs class="bizproc-approval-rules-assignment__hint">
					{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_HINT') }}
				</BxText3Xs>
			</div>

			<div
				ref="selector"
				class="bizproc-approval-rules-assignment__selector"
				data-testid="bizproc-approval-rules-assignment-selector"
			></div>

			<BxText3Xs v-if="!canAssign && !readOnly" class="bizproc-approval-rules-assignment__note">
				{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_SAVE_FIRST') }}
			</BxText3Xs>

			<div
				v-if="hasVoidRows"
				class="bizproc-approval-rules-assignment__void"
				data-testid="bizproc-approval-rules-assignment-void"
			>
				<BxText3Xs class="bizproc-approval-rules-assignment__void-title">
					{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_VOID_TITLE') }}
				</BxText3Xs>
				<div
					v-for="row in voidRows"
					:key="row.userId"
					class="bizproc-approval-rules-assignment__void-row"
					:data-testid="'bizproc-approval-rules-assignment-void-' + row.userId"
				>
					<BxText3Xs>{{ userName(row.userId) }}</BxText3Xs>
					<UiLabel
						:value="loc('BIZPROC_APPROVAL_RULES_ASSIGN_VOID_LABEL')"
						:style="LabelStyle.TINTED_WARNING"
						:size="LabelSize.XS"
					/>
				</div>
			</div>
		</div>
	`,
});
