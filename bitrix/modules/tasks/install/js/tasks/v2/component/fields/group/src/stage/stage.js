import { Runtime } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { BMenu, type MenuOptions, type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { Icon } from 'ui.icon-set.api.core';
import { BIcon, CRM, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.crm';
import 'ui.icon-set.outline';

import { GroupType, Model } from 'tasks.v2.const';
import { Color } from 'tasks.v2.lib.color';
import { FieldAdd } from 'tasks.v2.component.elements.field-add';
import { groupService } from 'tasks.v2.provider.service.group-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { ScrumManager } from 'tasks.v2.lib.scrum-manager';
import type { GroupModel } from 'tasks.v2.model.groups';
import type { StageModel } from 'tasks.v2.model.stages';
import type { TaskModel } from 'tasks.v2.model.tasks';

import './stage.css';

// The backlog item is an action, not a stage, so it moves into a titleless section of its own below
// the stages: the separator then falls between them instead of inside the stage list.
const BACKLOG_SECTION_CODE = 'backlog';

// e2e anchors of the subfield, one per ALG-01 state: the chip, the add button and the skeleton
// carry theirs in the template, completed with the id of the task the way the neighbours of the
// same field list do (title.js, crm.js) - a stack of sliders keeps several cards in the DOM at
// once, and a bare name would answer for every one of them. The stage items of the menu get theirs
// from the constant below, completed with the id of the stage, and stay unparameterized on purpose:
// the menu is teleported to the body and lives in a single instance. Two of them are worth a note:
// - the anchor of the add button is written on the <FieldAdd> tag and not inside the shared
//   component: it falls through to the ROOT of the pill, so the trigger is reached from it by
//   .b24-hover-pill-content (the root is a wrapper, the trigger is the inner node);
// - the backlog item needs no key of its own: ui.system.menu turns the id of an item into its
//   data-testid, so the id of the backlog item is already its anchor (the e2e spec of the feature
//   uses it), and a second key would only split the name in two. That it therefore stands outside
//   the -menu-item- family is deliberate: no single selector takes both, but renaming the anchor
//   the spec is built on would cost more than the second read it saves.
const STAGE_MENU_ITEM_TEST_ID = 'tasks-field-group-stage-menu-item';

// e2e anchors of the confirmation of the backlog move: a new interactive surface of the feature,
// and its OK button is the point of no return of the operation. Neither ui.dialogs.messagebox nor
// main.popup takes a data-* through its options, so they are written on the instance instead, see
// markConfirmAnchors() below.
const CONFIRM_TEST_ID = 'tasks-field-group-stage-backlog-confirm';
const CONFIRM_BUTTON_TEST_IDS = Object.freeze({
	[MessageBoxButtons.OK]: 'tasks-field-group-stage-backlog-confirm-ok',
	[MessageBoxButtons.CANCEL]: 'tasks-field-group-stage-backlog-confirm-cancel',
});

// Focus anchors of the row. Both moves rewrite the state of the subfield, so v-if/v-else-if
// unmount the control the user is standing on and the focus has to be handed over to the one that
// takes its place. The container is the last thing left standing when the whole row goes away.
const HOVER_PILL_TRIGGER_SELECTOR = '.b24-hover-pill-content';
const FIELD_CONTAINER_SELECTOR = '[data-field-container]';
const LOST_FOCUS_ANCHOR_SELECTOR = '.tasks-field-group-group [role="button"]';

// The refusals of a move the server answers with a phrase of the portal next to the code
// (Scrum.php buildPlacementError, plus the refusal of the right of BaseController): that text is
// written for the user, so it is announced as it is. Everything else that can answer these two
// endpoints carries an internal text or none at all - an engine filter answers a code of its own
// with an English message ('Wrong method for current action'), a broken transport answers no code
// at all - and the row speaks its own phrase instead of reading diagnostics out loud. A code the
// server adds later lands in the same place, and its own common phrase says the same thing
// (TASKS_V2_SCRUM_PLACEMENT_ERROR_DEFAULT).
const LOCALIZED_MOVE_ERROR_CODES = new Set([
	'TASK_NOT_IN_SCRUM',
	'TASK_ALREADY_PLACED',
	'TASK_IN_ANOTHER_SCRUM_PROJECT',
	'SCRUM_ENTITY_NOT_FOUND',
	'BACKLOG_NOT_FOUND',
	'ACTIVE_SPRINT_NOT_FOUND',
	'COMPLETED_SPRINT_IS_CLOSED',
	'COULD_NOT_MOVE_TASK',
	'access_denied',
]);

// ALG-01 states. RowHidden is executed by the card row condition (app.js): the row must be gone
// together with its title, not emptied out.
const StageState = Object.freeze({
	Skeleton: 'skeleton',
	StageChip: 'stageChip',
	AddToSprint: 'addToSprint',
	RowHidden: 'rowHidden',
});

// @vue/component
export const Stage = {
	components: {
		BIcon,
		BMenu,
		BLine,
		FieldAdd,
	},
	inject: {
		task: {},
		taskId: {},
	},
	setup(): { task: TaskModel }
	{
		return {
			Outline,
		};
	},
	data(): Object
	{
		const scrumInfoState = groupService.getScrumInfoState(this.taskId);

		return {
			isMenuShown: false,
			isStageLoading: false,
			isStageUnmounted: false,
			stageLoadGen: 0,
			stageMenuGen: 0,
			stageRequests: new Map(),
			// The backlog move is reached through the stage menu, and the menu takes the focus into
			// itself, so whether the focus belonged to the row is decided when the menu opens.
			hadFieldFocus: false,
			hasScrumInfo: scrumInfoState === 'loaded',
			scrumInfoFailed: scrumInfoState === 'error' || scrumInfoState === 'missing',
			unsubscribeScrumInfoState: null,
			// Ordering guard of the two flags above, by the shape of #scrumInfoGen in group-service and
			// of the operation window in epic-dialog.js: bumped before every fetch of the subfield and
			// captured before its await, so a stale continuation - the mount fetch of the previous
			// project, an earlier force of a burst - cannot take the field out of the skeleton for an
			// answer that never came.
			scrumInfoGen: 0,
		};
	},
	computed: {
		group(): GroupModel
		{
			return this.$store.getters[`${Model.Groups}/getById`](this.groupId);
		},
		groupId(): number
		{
			return this.task?.groupId ?? 0;
		},
		stageId(): number
		{
			return this.task?.stageId ?? 0;
		},
		projectContext(): string
		{
			return `${this.taskId}:${this.groupId}:${Boolean(this.task)}:${Boolean(this.group)}`;
		},
		stage(): StageModel
		{
			return this.$store.getters[`${Model.Stages}/getById`](this.stageId);
		},
		menuOptions(): Function
		{
			return (): MenuOptions => ({
				id: 'tasks-field-group-stage-menu',
				bindElement: this.$refs.stage,
				offsetTop: 8,
				maxWidth: 500,
				items: this.menuItems,
				sections: this.menuSections,
				maxHeight: window.innerHeight / 2,
				targetContainer: document.body,
			});
		},
		// The new item is gated on the state that allows the move and not on the type of the project:
		// ALG-01 reaches StageChip two ways, the active sprint and a failed request, and in the second
		// one the place of the task is not known - the stage stays filled outside the active sprint
		// too, so the chip alone proves nothing. Offered there, the move would take a task out of a
		// PLANNED sprint under a confirmation saying it leaves the active one (BRIEF, the table of
		// states: a failed request gains no new actions).
		// The failed request is excluded by its own flag and not by the place, in the order ALG-01
		// checks them: the failure comes BEFORE the place, so a place still standing in the store is
		// exactly what the failure leaves stale. The way in is a project change that arrives by push:
		// the delayed branch writes the new groupId and resets the epic and the story points, but not
		// the place (task-pull-handler mapPushToModel); the watcher here then forces a refetch, and a
		// refetch that fails writes nothing at all (group-service getScrumInfo), so 'activeSprint' from
		// the answer of the PREVIOUS project stays in the store. Reading it there would offer a move out
		// of a sprint the task has already left.
		isBacklogItemShown(): boolean
		{
			return this.state === StageState.StageChip
				&& !this.scrumInfoFailed
				&& this.task.placement === 'activeSprint'
			;
		},
		menuSections(): MenuSectionOptions[]
		{
			// The titleless section is the one the backlog item lives in, so it exists exactly as long
			// as that item: a section declared with nothing in it would draw a bare separator.
			return this.isBacklogItemShown ? [{ code: BACKLOG_SECTION_CODE }] : [];
		},
		menuItems(): MenuItemOptions[]
		{
			const stages = this.$store.getters[`${Model.Stages}/getByIds`](this.group?.stagesIds ?? [])
				.sort(({ sort: a }, { sort: b }) => a - b)
			;

			const stageItems = stages.map((stage: StageModel): MenuItemOptions => ({
				title: stage.title,
				svg: this.getStageSvg(new Color(stage.color).limit(250).toRgb()),
				isSelected: stage.id === this.stage?.id,
				// The item is labelled by the stage it leads to, not by its place in the list: the
				// order follows the sort of the project and is not stable. ui.system.menu renders
				// the key as data-testid on the action node (menu-item.js #applyDataset).
				dataset: { testid: `${STAGE_MENU_ITEM_TEST_ID}-${stage.id}` },
				// The refusal of a stage change is reported the same way the refusal of a place move
				// is: the control changed optimistically and silently came back, and nothing else
				// tells the user why (WCAG 4.1.3, 3.3.1).
				onClick: async () => {
					const error = await this.setStage(stage.id);
					if (error)
					{
						void this.announceMoveFailure(error);
					}
				},
			}));

			if (!this.isBacklogItemShown)
			{
				return stageItems;
			}

			return [
				...stageItems,
				{
					id: 'tasks-field-group-stage-backlog',
					title: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG'),
					sectionCode: BACKLOG_SECTION_CODE,
					// The icon and the coloured stage svg share one slot, and the icon wins it.
					icon: Outline.UNDO,
					onClick: () => this.moveToBacklog(),
				},
			];
		},
		backgroundColor(): string
		{
			return new Color(this.stage.color).setOpacity(0.1).limit(250).toRgb();
		},
		isDarkColor(): boolean
		{
			return new Color(this.stage.color).isDark();
		},
		readonly(): boolean
		{
			return !this.task?.rights?.sort;
		},
		isScrum(): boolean
		{
			return this.group?.type === GroupType.Scrum;
		},
		// ALG-01 (NORMATIVE): the order of the checks is normative, keep it as written.
		state(): string
		{
			if (!this.task)
			{
				return StageState.RowHidden;
			}

			// A non-scrum project never requests scrum info, so any check above this one would
			// hang a regular field in the skeleton forever.
			if (!this.isScrum)
			{
				return StageState.StageChip;
			}

			// The stage and the stage list are already there from the main load, so a failed
			// request degrades to today's behavior instead of taking the row away.
			if (this.scrumInfoFailed)
			{
				return StageState.StageChip;
			}

			if (!this.hasScrumInfo)
			{
				return StageState.Skeleton;
			}

			if (this.task.placement === 'completedSprint')
			{
				return StageState.RowHidden;
			}

			if (this.task.placement === 'activeSprint')
			{
				return StageState.StageChip;
			}

			// Two ways to a row that goes away instead of offering a control that cannot act, and the
			// place is already known by this point: no active sprint means nowhere to move the task,
			// and 'none' is the answer for a task without a scrum item of its own - a domain value of
			// DTO-01 (the ADR keeps 'the place is unknown' out of the model), which the server refuses
			// to move with TASK_NOT_IN_SCRUM. Executed by the row condition in app.js.
			if (this.task.placement === 'none' || !this.task.hasActiveSprint)
			{
				return StageState.RowHidden;
			}

			return StageState.AddToSprint;
		},
		isStageChipShown(): boolean
		{
			return this.state === StageState.StageChip && Boolean(this.stage?.id);
		},
		isAddShown(): boolean
		{
			return this.state === StageState.AddToSprint;
		},
		isSkeletonShown(): boolean
		{
			return this.state === StageState.Skeleton
				|| (this.state === StageState.StageChip && this.isStageLoading)
			;
		},
		// The empty name is what takes the button role and the tab stop off the pill content
		// (HoverPill derives the trigger from the name), and the pill root then takes a tab stop of
		// its own, hence the withTabStop of the template: without it a user who cannot sort tasks
		// gets a focusable control that does nothing.
		addAriaLabel(): string
		{
			return this.readonly ? '' : this.loc('TASKS_V2_GROUP_STAGE_ADD_TO_SPRINT');
		},
		// The system start stage (NEW), falling back to the first kanban stage by sort.
		defaultStageId(): number
		{
			const stages = this.$store.getters[`${Model.Stages}/getByIds`](this.group?.stagesIds ?? []);
			const defaultStage = stages.find((stage: StageModel) => stage.systemType === 'NEW')
				?? [...stages].sort(({ sort: a }, { sort: b }) => a - b)[0];

			return defaultStage?.id ?? 0;
		},
	},
	watch: {
		taskId(): void
		{
			this.subscribeScrumInfoState(this.taskId);
		},
		projectContext(): void
		{
			this.stageMenuGen += 1;
			this.isMenuShown = false;
			void this.ensureStage();
			void this.fetchScrumInfo({ force: true });
		},
	},
	created(): void
	{
		void this.ensureStage();
	},
	async mounted(): Promise<void>
	{
		this.subscribeScrumInfoState(this.taskId);

		// A registered request is not an answered one, and "the service reports the info while the
		// place is still 'none'" is exactly the entry a group change left already resolved: a plain
		// refetch would short-circuit on it (group-service getScrumInfo) and confirm a flag that
		// stands for nothing. A recreated subfield mounts right there - the field list keys its rows
		// by index, so the appearance of the row builds a new instance whose data() snapshot is taken
		// after that reset - hence the force, which the service does not coalesce.
		const force = groupService.hasScrumInfo(this.taskId) && this.task?.placement === 'none';

		await this.fetchScrumInfo({ force });
	},
	beforeUnmount(): void
	{
		this.isStageUnmounted = true;
		this.unsubscribeScrumInfoState?.();
		this.unsubscribeScrumInfoState = null;
		this.stageLoadGen += 1;
		this.stageMenuGen += 1;
		this.scrumInfoGen += 1;
		this.isStageLoading = false;
		this.isMenuShown = false;
		this.stageRequests.clear();
	},
	methods: {
		subscribeScrumInfoState(taskId: number | string): void
		{
			this.unsubscribeScrumInfoState?.();
			this.unsubscribeScrumInfoState = groupService.subscribeScrumInfoState(taskId, (state) => {
				if (!this.isStageUnmounted && taskId === this.taskId)
				{
					this.syncScrumInfo(state);
				}
			});
			this.syncScrumInfo();
		},
		// The single way the subfield asks for the scrum info, and every write of the two flags goes
		// through its guard: the generation and the group are captured before the await and compared
		// after it, so a stale continuation cannot take the field out of the skeleton for an answer
		// that belongs to another project (the guard of the service protects the store, not these
		// flags: it drops the write and returns, and the continuation here would run all the same).
		async fetchScrumInfo(options: { force?: boolean } = {}): Promise<void>
		{
			if (this.isStageUnmounted || !this.task)
			{
				return;
			}

			this.scrumInfoGen += 1;
			const gen = this.scrumInfoGen;
			const { projectContext } = this;

			// A group change resets the place synchronously and leaves hasScrumInfo() true, so the
			// literal ALG-01 would show the unavailable button to a task whose new place is not known
			// yet. The local flag goes back to "loading" until the answer for the new group lands.
			if (options.force === true)
			{
				this.hasScrumInfo = false;
				this.scrumInfoFailed = false;
			}

			await groupService.getScrumInfo(this.taskId, options);

			if (
				this.isStageUnmounted
				|| gen !== this.scrumInfoGen
				|| projectContext !== this.projectContext
			)
			{
				return;
			}

			this.syncScrumInfo();
		},
		syncScrumInfo(state: string = groupService.getScrumInfoState(this.taskId)): void
		{
			const wasReady = this.hasScrumInfo || this.scrumInfoFailed;
			this.hasScrumInfo = state === 'loaded';
			this.scrumInfoFailed = state === 'error' || state === 'missing';
			if (!wasReady && (state === 'loaded' || state === 'error'))
			{
				this.applyDefaultStage();
			}
		},
		getStageSvg(color: string): SVGElement
		{
			return new Icon({ icon: CRM.STAGE, color }).render();
		},
		async loadStages(groupId: number): Promise<void>
		{
			const group = this.$store.getters[`${Model.Groups}/getById`](groupId);
			if (group?.stagesIds?.length)
			{
				return;
			}

			let request = this.stageRequests.get(groupId);
			if (!request)
			{
				request = groupService.getStages(groupId);
				this.stageRequests.set(groupId, request);
			}

			try
			{
				await request;
			}
			catch (error)
			{
				console.error('Stage: getStages error', error);
			}
			finally
			{
				if (this.stageRequests.get(groupId) === request)
				{
					this.stageRequests.delete(groupId);
				}
			}
		},
		async handleClick(): Promise<void>
		{
			if (this.isStageUnmounted || !this.task || !this.groupId || !this.group || this.readonly)
			{
				return;
			}

			const gen = ++this.stageMenuGen;
			const { projectContext, groupId } = this;
			this.hadFieldFocus = this.hasFieldFocus();

			if (!this.group.stagesIds?.length)
			{
				await this.loadStages(groupId);
			}

			if (
				this.isStageUnmounted
				|| gen !== this.stageMenuGen
				|| projectContext !== this.projectContext
				|| this.readonly
				|| !this.group?.stagesIds?.length
			)
			{
				return;
			}

			this.isMenuShown = true;
		},
		handleMenuClose(): void
		{
			this.stageMenuGen += 1;
			this.isMenuShown = false;
		},
		async handleAddClick(): Promise<void>
		{
			if (this.readonly)
			{
				return;
			}

			const hadFieldFocus = this.hasFieldFocus();
			const fieldContainer = this.getFieldContainer();

			const error = await taskService.moveToActiveSprint(this.taskId, this.defaultStageId);

			// The result of a move dropped as stale does not belong to what is on screen any more
			// (task-service #buildStaleMoveResult): nothing is announced and the focus stays where the
			// newer state of the card has put it.
			if (error?.isStale === true)
			{
				return;
			}

			if (error)
			{
				void this.announceMoveFailure(error);

				// A failure owes the focus just like a success does: the optimistic write unmounted the
				// button before the POST, and the rollback (task-service #movePlacement) mounts a NEW
				// node in its place, so the focus of the user is left on the body (WCAG 2.4.3). The
				// control that took the place of the unmounted one is here the very one they pressed.
				await this.passFocusTo(() => this.getAddTrigger(), { hadFieldFocus, fieldContainer });

				return;
			}

			// The add button is gone, its place is taken by the stage chip.
			await this.passFocusTo(() => this.$refs.stage, { hadFieldFocus, fieldContainer });
		},
		async moveToBacklog(): Promise<void>
		{
			if (this.readonly)
			{
				return;
			}

			const isConfirmed = await this.confirmBacklogMove();
			if (!isConfirmed)
			{
				return;
			}

			const { hadFieldFocus } = this;
			const fieldContainer = this.getFieldContainer();

			const error = await taskService.moveToBacklog(this.taskId);

			// On the way back too: a stale result steers neither the voice nor the focus of the row.
			if (error?.isStale === true)
			{
				return;
			}

			if (error)
			{
				void this.announceMoveFailure(error);

				// The same on the way back: the rollback brings the chip back as a new node, and the
				// focus is owed to it.
				await this.passFocusTo(() => this.$refs.stage, { hadFieldFocus, fieldContainer });

				return;
			}

			// The chip is gone, its place is taken by the trigger of the add button.
			await this.passFocusTo(() => this.getAddTrigger(), { hadFieldFocus, fieldContainer });
		},
		// Both moves write the place and the stage to the store synchronously, before the POST
		// (task-service #movePlacement), so the state of the subfield is recomputed at once and the
		// node holding the focus of the user is unmounted; the focus then leaks to the body and the
		// row owes it to the control that took the place of the unmounted one (WCAG 2.4.3, 4.1.3).
		// The shape is the one of hover-pill.js handleClear(): after the render, and only when the
		// focus is actually lost: a user who moved on inside the card keeps theirs.
		async passFocusTo(
			getTarget: () => ?HTMLElement,
			{ hadFieldFocus, fieldContainer }: { hadFieldFocus: boolean, fieldContainer: ?HTMLElement },
		): Promise<void>
		{
			if (!hadFieldFocus)
			{
				return;
			}

			await this.$nextTick();

			if (document.activeElement !== document.body)
			{
				return;
			}

			// The row can also disappear entirely: with a stale hasActiveSprint (the sprint was
			// completed by someone else) the card row condition hides it by task.placement, and
			// nothing of the subfield is left. The nearest anchor is then the project field of the
			// same field container: the row right above the vanished one, and a real tab stop.
			const target = getTarget() ?? fieldContainer?.querySelector(LOST_FOCUS_ANCHOR_SELECTOR);
			if (target?.isConnected)
			{
				target.focus();
			}
		},
		hasFieldFocus(): boolean
		{
			const active = document.activeElement;

			// No focus at all, or the element that had it is already gone: there is nothing to steal
			// and nowhere to go back to, so the row takes care of the focus.
			if (!active || active === document.body || !active.isConnected)
			{
				return true;
			}

			return [this.$refs.stage, this.$refs.add?.$el]
				.some((element: ?HTMLElement) => element?.contains(active) === true)
			;
		},
		getFieldContainer(): ?HTMLElement
		{
			const element = this.$refs.stage ?? this.$refs.add?.$el;

			return element?.closest(FIELD_CONTAINER_SELECTOR) ?? null;
		},
		getAddTrigger(): ?HTMLElement
		{
			return this.$refs.add?.$el?.querySelector(HOVER_PILL_TRIGGER_SELECTOR) ?? null;
		},
		// A failed move rolls the place and the stage back (task-service #movePlacement) and nothing
		// else reports it: for the user the control just changed optimistically and silently came
		// back to what it was (WCAG 4.1.3, 3.3.1). ui.a11y is loaded lazily, the same way
		// epic-dialog.js does it.
		async announceMoveFailure(error: Error): Promise<void>
		{
			const message = this.getMoveFailureMessage(error);

			try
			{
				const { LiveAnnouncer } = await Runtime.loadExtension('ui.a11y');
				LiveAnnouncer.announce(message, 'assertive');
			}
			catch
			{
				// Announcement is best-effort; a failed extension load must not break the flow.
			}
		},
		// The code of the refusal decides whose words the user hears: the server localizes the codes
		// of the move and the refusal of the right, and only those are its own text for a human. A
		// failure of the transport brings no code and an internal message, and the phrase of the row
		// says the same thing as the common phrase of the server would.
		// A message equal to its own code is not a text for a human either: that is the last fallback
		// of the server (Scrum.php buildPlacementError), taken when the portal holds no phrase for the
		// language of the answer at all, and saying "COMPLETED_SPRINT_IS_CLOSED" out loud is worse than
		// the common phrase of the row.
		getMoveFailureMessage(error: ?Error): string
		{
			const isPhrase = LOCALIZED_MOVE_ERROR_CODES.has(error?.code) && error.message !== error.code;
			const message = isPhrase ? error.message : '';

			return message || this.loc('TASKS_V2_GROUP_STAGE_MOVE_ERROR');
		},
		confirmBacklogMove(): Promise<boolean>
		{
			return new Promise((resolve) => {
				// create() and not show(): show() builds the very same box and drops the instance
				// (messagebox.js), and the instance is the only place the anchors of the dialog can be
				// written from the outside. Everything below is the option set show() would have used.
				const confirmation = MessageBox.create({
					useAirDesign: true,
					title: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM_TITLE'),
					message: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM'),
					buttons: MessageBoxButtons.OK_CANCEL,
					okCaption: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM_BUTTON'),
					// The answer is resolved BEFORE the box is closed, and the order is the whole
					// point: close() fires onClose synchronously, so closing first would settle the
					// promise with the refusal below and the confirmed move would never run.
					onOk: (box) => {
						resolve(true);
						box.close();
					},
					onCancel: (box) => {
						resolve(false);
						box.close();
					},
					popupOptions: {
						closeByEsc: true,
						// Neither ui.dialogs.messagebox nor main.popup gives the trap by default: the
						// built-in one is gated behind the ui.a11y setting, on for dev environments
						// only. Without it the dialog gets no initial focus, no Tab kept inside and no
						// focus returned on close: ui.system.menu would hand it back to the chip under
						// the modal overlay (WCAG 2.1.2, 2.4.3).
						//
						// The trap is an object and not `true` because of the target of the return: the
						// box is created synchronously inside the onClick of the menu item, so
						// FocusTrap.captureActiveElement() (popup.ts) remembers the MENU ITEM, and by the
						// time the dialog closes that node is gone. The default restore then finds it
						// unfocusable, falls through to FocusMonitor, and every way out of the dialog
						// (Esc, "Cancel", the overlay) leaves the focus on the body (WCAG 2.4.3). An
						// explicit target covers all of them at once. The object does not turn the trap
						// off: only `focusTrap: false` does, a plain object is merged over the defaults
						// (popup.ts #initFocusTrap), and a function target is a documented shape of
						// restoreFocus (ui.a11y focus-trap.ts).
						focusTrap: { restoreFocus: () => this.$refs.stage },
						events: {
							// Closing without a button is a refusal; an already settled promise ignores this.
							onClose: () => resolve(false),
						},
					},
				});

				this.markConfirmAnchors(confirmation);

				confirmation.show();
			});
		},
		// PopupOptions carries a className and no data-*, and the buttons come from the OK_CANCEL
		// preset, so the anchors are written onto the nodes themselves: setDataSet() puts one into the
		// dataset of the button container (ui.buttons base-button.js), and the popup container is the
		// node the ui-message-box class sits on, the one the suite reads as the dialog. Nothing is
		// replaced by this: the preset keeps its own callbacks, and popupOptions - the focus trap of
		// the dialog included - is passed through untouched.
		markConfirmAnchors(box: MessageBox): void
		{
			for (const button of box.getButtons())
			{
				const testId = CONFIRM_BUTTON_TEST_IDS[button.getId()];
				if (testId)
				{
					button.setDataSet({ testid: testId });
				}
			}

			// Reading the popup builds it, which is what show() is about to do a line later anyway.
			const container = box.getPopupWindow().getPopupContainer();
			if (container)
			{
				container.dataset.testid = CONFIRM_TEST_ID;
			}
		},
		async setStage(stageId: number): Promise<?Error>
		{
			const scrumManager = new ScrumManager({
				taskId: this.task.id,
				parentId: this.task.parentId,
				groupId: this.task.groupId,
			});

			const isScrum = scrumManager.isScrum(this.group?.type);
			let isFinishStage = false;
			if (isScrum)
			{
				const stage: ?StageModel = await this.$store.getters[`${Model.Stages}/getById`](stageId) ?? null;
				isFinishStage = stage?.systemType === 'FINISH';
			}

			if (isFinishStage)
			{
				try
				{
					const { checkListCompletionService, isCompletionSuccessful } = await Runtime.loadExtension(
						'tasks.v2.lib.check-list-completion',
					);
					// V2 always delegates checklist completion to the server, even for an empty client snapshot
					const moveToFinishStage = () => taskService.setStage(
						this.taskId,
						stageId,
						{ completeWithChecklist: true },
					);
					const completionResult = await checkListCompletionService.run({
						taskId: this.taskId,
						complete: moveToFinishStage,
						completeWithChecklist: moveToFinishStage,
						completeAsIs: () => taskService.setStage(this.taskId, stageId),
						beforeComplete: () => scrumManager.handleDodDisplay(),
					});

					if (!isCompletionSuccessful(completionResult))
					{
						return completionResult.error;
					}
				}
				catch (error)
				{
					console.error('Stage: setStage error', error);

					return error;
				}
			}
			else
			{
				const error = await taskService.setStage(this.taskId, stageId);
				if (error)
				{
					return error;
				}
			}

			if (isScrum)
			{
				void scrumManager?.handleParentState();
			}

			return null;
		},
		async ensureStage(): Promise<void>
		{
			const gen = ++this.stageLoadGen;
			const { projectContext, groupId } = this;
			this.isStageLoading = false;

			if (this.isStageUnmounted || !this.task || !groupId || this.stage?.id)
			{
				return;
			}

			if (!this.group?.stagesIds?.length)
			{
				this.isStageLoading = true;
				try
				{
					await this.loadStages(groupId);
				}
				finally
				{
					if (gen === this.stageLoadGen)
					{
						this.isStageLoading = false;
					}
				}
			}

			if (
				!this.isStageUnmounted
				&& gen === this.stageLoadGen
				&& projectContext === this.projectContext
			)
			{
				this.applyDefaultStage();
			}
		},
		applyDefaultStage(): void
		{
			// A freshly created project has no assigned stage yet, so the server returns
			// no stage on update.
			if (this.stage?.id)
			{
				return;
			}

			// The pick belongs to the state that draws a chip, and to that state alone: outside the
			// active sprint a scrum task has no stage at all, and while its place is unknown a guess is
			// just as wrong - a default would show a stage the task does not have. A failed request is
			// the state that needs it: ALG-01 degrades to the chip there, and a task of the backlog has
			// no stage of its own to draw (removeTasksFromKanban writes STAGE_ID = 0), so without the
			// pick the row keeps its title and an empty right side until the card is reopened. Criterion
			// 11 promises the chip here, and so does the contract of the field in the knowledge base: a
			// missing stage is a recoverable state, not a terminal loading one.
			if (this.state !== StageState.StageChip)
			{
				return;
			}

			if (this.defaultStageId)
			{
				taskService.updateStoreTask(this.taskId, { stageId: this.defaultStageId });
			}
		},
	},
	template: `
		<!-- aria-expanded stays false: the menu stamps the open state itself and writes this value back on close. -->
		<component
			:is="readonly ? 'div' : 'button'"
			v-if="isStageChipShown"
			:type="readonly ? null : 'button'"
			class="tasks-field-group-stage"
			:class="{ '--dark': isDarkColor, '--readonly': readonly }"
			:style="{
				'--stage-color': '#' + stage.color,
				'--stage-background': backgroundColor,
			}"
			:title="stage?.title"
			:aria-label="readonly ? null : loc('TASKS_V2_GROUP_STAGE_ARIA_LABEL')"
			:aria-haspopup="readonly ? null : 'menu'"
			:aria-expanded="readonly ? null : false"
			:data-task-id="taskId"
			:data-task-field-id="'stageId'"
			:data-task-field-value="stageId"
			:data-task-stage-title="stage?.title"
			:data-testid="'tasks-field-group-stage-chip-' + taskId"
			ref="stage"
			@click="handleClick"
		>
			<div class="tasks-field-group-stage-text-container print-background-white print-font-weight-normal print-no-padding-left print-font-size-lg">
				<div class="tasks-field-group-stage-text print-font-color-base-1">{{ stage.title }}</div>
			</div>
			<div class="tasks-field-group-stage-arrow print-ignore"/>
			<BIcon v-if="!readonly" :name="Outline.CHEVRON_DOWN_S" class="print-ignore" aria-hidden="true"/>
		</component>
		<FieldAdd
			v-else-if="isAddShown"
			:icon="Outline.STAGE_PLUS"
			:text="loc('TASKS_V2_GROUP_STAGE_ADD_TO_SPRINT')"
			:ariaLabel="addAriaLabel"
			:withTabStop="!readonly"
			:data-testid="'tasks-field-group-stage-add-btn-' + taskId"
			ref="add"
			@click="handleAddClick"
		/>
		<div
			v-else-if="isSkeletonShown"
			class="tasks-field-group-stage-loader"
			:data-testid="'tasks-field-group-stage-skeleton-' + taskId"
		>
			<BLine :width="80" :height="10"/>
		</div>
		<BMenu v-if="isMenuShown" :options="menuOptions()" @close="handleMenuClose"/>
	`,
};
