import { Type } from 'main.core';

import { computed } from 'ui.vue3';
import { HeadlineMd, HeadlineXs, TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import 'ui.icon-set.outline';

import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import type { TaskModel, TaskReplicateParams } from 'tasks.v2.model.tasks';
import { replicationService } from 'tasks.v2.provider.service.replication-service';
import { ReplicateCreator, taskService } from 'tasks.v2.provider.service.task-service';
import { Core } from 'tasks.v2.core';
import { analytics } from 'tasks.v2.lib.analytics';
import { deepToRaw } from 'tasks.v2.lib.reactive-utils';
import { calendar } from 'tasks.v2.lib.calendar';
import { getEffectiveDeadlineOffset } from 'tasks.v2.lib.deadline-offset';
import { highlighter } from 'tasks.v2.lib.highlighter';
import { GroupType, Model, ReplicationPeriod, RegularityType } from 'tasks.v2.const';

import { ReplicationType } from './replication-type/replication-type';
import { ReplicationDeadlineType } from './replication-deadline-type/replication-deadline-type';
import { ReplicationAfterCompletion } from './replication-after-completion/replication-after-completion';
import { ReplicationSettings } from './replication-settings/replication-settings';
import { ReplicationStart } from './replication-start/replication-start';
import { ReplicationFinish } from './replication-finish/replication-finish';
import { ReplicationStartTime } from './replication-start-time/replication-start-time';
import { ReplicationDatepicker } from './replication-datepicker/replication-datepicker';
import { ReplicationDeadline } from './replication-deadline/replication-deadline';
import { ReplicationWeekend } from './replication-weekend/replication-weekend';
import { ReplicationSheetFooter } from './footer/replication-sheet-footer';

import './replication-sheet-content.css';

type RegularityTypeValue = $Values<typeof RegularityType>;

type Inject = { task: TaskModel, isTemplate: boolean };
type SaveState = {
	replicateParams: TaskReplicateParams,
	regularityType: RegularityTypeValue,
	type: RegularityTypeValue,
	matchesWorkTime: boolean,
};

// @vue/component
export const ReplicationSheetContent = {
	name: 'ReplicationSheetContent',
	components: {
		BIcon,
		HeadlineMd,
		HeadlineXs,
		TextSm,
		HoverPill,
		ReplicationType,
		ReplicationDeadlineType,
		ReplicationAfterCompletion,
		ReplicationSettings,
		ReplicationStart,
		ReplicationStartTime,
		ReplicationDatepicker,
		ReplicationFinish,
		ReplicationDeadline,
		ReplicationWeekend,
		ReplicationSheetFooter,
	},
	inject: {
		analytics: {},
		cardType: {},
		embedded: { default: false },
		task: {},
		taskId: {},
		isTemplate: {},
		isEdit: {},
	},
	props: {
		// ReplicationSheetSection.* the opener pointed at; empty means "no particular section"
		highlightSection: {
			type: String,
			default: '',
		},
	},
	provide(): { replicateParams: TaskReplicateParams }
	{
		return {
			replicateParams: computed(() => this.replicateParams),
		};
	},
	emits: ['close'],
	setup(): { Outline: typeof Outline } & Inject
	{
		return {
			Outline,
		};
	},
	data(): { replicateParams: TaskReplicateParams, isSaving: boolean }
	{
		return {
			replicateParams: ReplicateCreator.createEmptyReplicateParams(),
			initialReplicateParams: {},
			regularityType: this.task?.regularityType ?? ReplicateCreator.createDefaultRegularityType(),
			initialRegularityType: ReplicateCreator.createDefaultRegularityType(),
			matchesWorkTime: Boolean(this.task?.matchesWorkTime),
			initialMatchesWorkTime: Boolean(this.task?.matchesWorkTime),
			sessionParamsByType: {},
			deadlineError: '',
			isDeadlineTouched: false,
			isSaving: false,
		};
	},
	computed: {
		isTypeSelectorEnabled(): boolean
		{
			return Boolean(Core.getParams().features?.isRegularTaskTypesEnabled);
		},
		linkedTemplate(): ?TaskModel
		{
			return this.task?.forkedByTemplate ?? this.task?.replicateTemplate;
		},
		canEditType(): boolean
		{
			if (!this.isEdit)
			{
				return true;
			}

			if (this.isTemplate)
			{
				return true;
			}

			// Adding regularity to a task with no linked template yet means defining a brand-new
			// rule (save() -> replicationService.add), so the type is free to choose — consistent
			// with the rest of the sheet, whose fields are editable in this state. Once a linked
			// template exists, editability follows the template rights (AC-T-00D); the server
			// enforces Task.Replication.add access either way.
			if (!this.linkedTemplate)
			{
				return true;
			}

			return Boolean(this.linkedTemplate?.rights?.edit);
		},
		type: {
			get(): RegularityTypeValue
			{
				return this.isTypeSelectorEnabled ? this.regularityType : RegularityType.Schedule;
			},
			set(type: RegularityTypeValue): void
			{
				this.changeRegularityType(type);
			},
		},
		isSchedule(): boolean
		{
			return this.type === RegularityType.Schedule;
		},
		isDeadline(): boolean
		{
			return this.type === RegularityType.Deadline;
		},
		isAfterCompletion(): boolean
		{
			return this.type === RegularityType.AfterCompletion;
		},
		// ERR-T-001 (AC-T-004): a deadline rhythm must be configured; the only
		// reachable "unset" state is a weekly rhythm with no weekdays selected.
		isDeadlineRitmValid(): boolean
		{
			if (this.replicateParams.period === ReplicationPeriod.Weekly)
			{
				const weekDays = this.replicateParams.weekDays;

				return Array.isArray(weekDays) && weekDays.length > 0;
			}

			return true;
		},
		hasChanges(): boolean
		{
			return (
				JSON.stringify(this.replicateParams) !== JSON.stringify(this.initialReplicateParams)
				|| this.regularityType !== this.initialRegularityType
				|| this.matchesWorkTime !== this.initialMatchesWorkTime
			);
		},
	},
	created(): void
	{
		this.initReplicateParams();

		// The single "working days" toggle reads its state from workdayOnly, so seed it
		// from the task's initial matchesWorkTime — otherwise unchecking wouldn't stick for
		// tasks/templates that already had matchesWorkTime on. mounted() captures the initial
		// snapshot after this, so the normalization doesn't create a false dirty state.
		const workdayOnly = (this.matchesWorkTime || this.replicateParams.workdayOnly === 'Y') ? 'Y' : 'N';
		this.replicateParams = { ...this.replicateParams, workdayOnly };
	},
	mounted(): void
	{
		this.initialReplicateParams = deepToRaw(this.replicateParams);
		this.initialRegularityType = this.regularityType;
		this.initialMatchesWorkTime = this.matchesWorkTime;

		void this.$nextTick(() => this.highlightRequestedSection());
	},
	methods: {
		// The opener (a grid column, a row action) names the setting it is about: bring that card
		// into view and highlight it, so the sheet does not drop the user at its top every time.
		highlightRequestedSection(): void
		{
			if (!this.highlightSection)
			{
				return;
			}

			const section = this.$el?.querySelector?.(
				`[data-replication-section="${CSS.escape(this.highlightSection)}"]`,
			);
			if (!section)
			{
				return;
			}

			this.scrollSectionToTop(section);
			void highlighter.highlight(section);
		},
		/**
		 * Brings the card to the top of the sheet's own scroll area.
		 *
		 * Not `scrollIntoView()`: it walks every scrollable ancestor, and the sheet is rendered
		 * inside the card's scroll container ({@see createSheetBindProps}) - so it scrolled the card
		 * under the sheet too, which reads as the whole card jumping. Offsetting the body's own
		 * `scrollTop` keeps the movement inside the sheet.
		 */
		scrollSectionToTop(section: HTMLElement): void
		{
			const body = this.$el?.querySelector?.('.tasks-field-replication-sheet-body');
			if (!body)
			{
				return;
			}

			body.scrollTo({
				top: body.scrollTop + section.getBoundingClientRect().top - body.getBoundingClientRect().top,
				behavior: 'smooth',
			});
		},
		initReplicateParams(): void
		{
			this.isDeadlineTouched = false;

			if (Type.isObject(this.task?.replicateParams || null))
			{
				this.replicateParams = {
					...this.replicateParams,
					...this.task.replicateParams,
					weekDays: [...(this.task.replicateParams.weekDays || [])],
				};
			}

			this.seedTemplateDeadlineOffset();
		},
		// For a template the sheet's per-task deadline offset (seconds) and the template's
		// own deadlineAfter (ms) are the same value — the backend keeps DEADLINE_OFFSET and
		// DEADLINE_AFTER in sync. Seed the offset from the freshest deadlineAfter so the sheet
		// never shows a stale value and never overwrites the field on save. The deadline rhythm
		// type keeps its own null offset (the deadline comes from the schedule).
		//
		// Only a positive deadlineAfter is worth seeding: an empty DEADLINE_AFTER column reads
		// back as zero, so seeding it would turn "no deadline" into "on the creation day". The
		// repeat rule keeps those two apart, and the deadline field writes both values at once,
		// so its own offset is already the freshest value in that case.
		seedTemplateDeadlineOffset(): void
		{
			if (!this.isTemplate || this.isDeadline)
			{
				return;
			}

			const deadlineAfter = this.task?.deadlineAfter;
			if (!Type.isNumber(deadlineAfter) || deadlineAfter <= 0)
			{
				return;
			}

			this.replicateParams = {
				...this.replicateParams,
				deadlineOffset: deadlineAfter / 1000,
			};
		},
		updateReplicateParams(params: Partial<TaskReplicateParams> = {}): void
		{
			this.deadlineError = '';
			this.replicateParams = {
				...this.replicateParams,
				...params,
			};
		},
		// Only an explicit choice in the deadline control may clear the linked template's deadline:
		// the task loads the rule params alone, so a legacy template keeps its deadline in
		// DEADLINE_AFTER only, and the sheet cannot tell that state from "no deadline".
		updateDeadline(params: Partial<TaskReplicateParams> = {}): void
		{
			this.isDeadlineTouched = true;
			this.updateReplicateParams(params);
		},
		// The single "working days" toggle keeps the replication workdayOnly and the
		// template-wide matchesWorkTime in sync — both are persisted on save.
		updateWorkTime({ workdayOnly, matchesWorkTime }: { workdayOnly: string, matchesWorkTime: boolean }): void
		{
			this.matchesWorkTime = matchesWorkTime;
			this.updateReplicateParams({ workdayOnly });
		},
		typeSpecificKeys(type: RegularityTypeValue): string[]
		{
			switch (type)
			{
				case RegularityType.Deadline:
					return ['createOffset'];
				case RegularityType.AfterCompletion:
					return ['completionDelay'];
				default:
					return [];
			}
		},
		pickTypeParams(type: RegularityTypeValue): Partial<TaskReplicateParams>
		{
			const params = {};
			this.typeSpecificKeys(type).forEach((key) => {
				params[key] = this.replicateParams[key];
			});

			return params;
		},
		clearTypeParams(type: RegularityTypeValue): Partial<TaskReplicateParams>
		{
			const params = {};
			this.typeSpecificKeys(type).forEach((key) => {
				params[key] = null;
			});

			return params;
		},
		getDefaultTypeParams(type: RegularityTypeValue): Partial<TaskReplicateParams>
		{
			switch (type)
			{
				case RegularityType.Deadline:
					return ReplicateCreator.createDefaultReplicationParamsDeadline();
				case RegularityType.AfterCompletion:
					return ReplicateCreator.createDefaultReplicationParamsAfterCompletion();
				default:
					return {};
			}
		},
		changeRegularityType(type: RegularityTypeValue): void
		{
			const prevType = this.regularityType;

			if (prevType === type)
			{
				return;
			}

			// keep this session's edits for the type we are leaving (AC-T-00B)
			this.sessionParamsByType[prevType] = this.pickTypeParams(prevType);

			// common params (start date, finish condition, creation time, weekends)
			// are intentionally preserved across type switches (AC-T-015)
			const restored = this.sessionParamsByType[type];

			this.regularityType = type;
			this.deadlineError = '';
			this.updateReplicateParams({
				...this.clearTypeParams(prevType),
				...(restored ?? this.getDefaultTypeParams(type)),
			});
		},
		getSaveState(): SaveState
		{
			return {
				replicateParams: deepToRaw(this.replicateParams),
				regularityType: this.regularityType,
				type: this.type,
				matchesWorkTime: this.matchesWorkTime,
			};
		},
		getSaveStateSignature(state: SaveState): string
		{
			return JSON.stringify(state);
		},
		applySavedState(state: SaveState): void
		{
			this.initialReplicateParams = deepToRaw(state.replicateParams);
			this.initialRegularityType = state.regularityType;
			this.initialMatchesWorkTime = state.matchesWorkTime;
		},
		async updateReplication(state: SaveState = this.getSaveState()): Promise<boolean>
		{
			const payload = {
				replicate: true,
				replicateParams: state.replicateParams,
				regularityType: state.type,
				matchesWorkTime: state.matchesWorkTime,
			};

			if (
				(this.isTemplate || (this.isEdit && this.linkedTemplate && this.isDeadlineTouched))
				&& state.type !== RegularityType.Deadline
			)
			{
				const deadlineOffset = getEffectiveDeadlineOffset(state.replicateParams);
				payload.deadlineAfter = Type.isNumber(deadlineOffset) ? deadlineOffset * 1000 : null;
			}

			if (!this.isEdit)
			{
				const deadlineOffset = state.replicateParams.deadlineOffset;
				if (deadlineOffset)
				{
					const deadlineOffsetTs = deadlineOffset * 1000;
					const now = Date.now();

					payload.deadlineTs = state.matchesWorkTime
						? calendar.calculateEndTs(now, now, deadlineOffsetTs)
						: now + deadlineOffsetTs;
				}

				taskService.updateStoreTask(this.taskId, payload);

				return true;
			}

			return replicationService.update(this.task, payload);
		},
		// The dialog is shown only when leaving via the close icon, so its Cancel closes the sheet:
		// the user is leaving anyway, the changes are simply dropped.
		showConfirmDialog(message: string, onConfirm: () => void): void
		{
			MessageBox.show({
				title: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_TITLE'),
				message,
				useAirDesign: true,
				popupOptions: {
					closeByEsc: true,
				},
				buttons: MessageBoxButtons.YES_NO,
				yesCaption: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_SAVE'),
				noCaption: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_CANCEL'),
				onYes: (box) => {
					box.close();
					onConfirm();
				},
				onNo: (box) => {
					box.close();
					this.$emit('close');
				},
			});
		},
		async addReplication(state: SaveState = this.getSaveState()): Promise<boolean>
		{
			if (!this.isEdit || this.isTemplate)
			{
				return this.updateReplication(state);
			}

			return replicationService.add(this.taskId, {
				...this.task,
				replicate: true,
				replicateParams: state.replicateParams,
				regularityType: state.type,
				matchesWorkTime: state.matchesWorkTime,
			});
		},
		validateBeforeSave(): boolean
		{
			if (this.isDeadline && !this.isDeadlineRitmValid)
			{
				this.deadlineError = this.loc('TASKS_V2_REPLICATION_ERROR_SCHEDULE_REQUIRED');

				return false;
			}

			this.deadlineError = '';

			return true;
		},
		async performSave(): Promise<boolean>
		{
			if (this.isSaving)
			{
				return false;
			}

			this.isSaving = true;
			const state = this.getSaveState();
			const stateSignature = this.getSaveStateSignature(state);

			try
			{
				const hasExistingReplication = this.isEdit && Boolean(this.task?.replicateParams);
				const saved = hasExistingReplication
					? await this.updateReplication(state)
					: await this.addReplication(state);

				// Editing an existing schedule is not the act of making the task recurring.
				if (!hasExistingReplication)
				{
					this.sendAnalytics(saved);
				}

				if (!saved)
				{
					return false;
				}

				const hasNewChanges = stateSignature !== this.getSaveStateSignature(this.getSaveState());
				this.applySavedState(state);

				if (!hasNewChanges)
				{
					this.$emit('close');
				}

				return true;
			}
			finally
			{
				this.isSaving = false;
			}
		},
		sendAnalytics(isSuccess: boolean): void
		{
			const group = this.$store.getters[`${Model.Groups}/getById`](this.task?.groupId);

			analytics.sendRecurringSet(this.analytics, {
				cardType: this.cardType,
				embedded: this.embedded,
				isSuccess,
				taskId: this.taskId,
				viewersCount: this.task?.auditorsIds?.length ?? 0,
				coexecutorsCount: this.task?.accomplicesIds?.length ?? 0,
				collabId: group?.type === GroupType.Collab ? group.id : null,
			});
		},
		// Explicit footer Save is a direct action: no confirmation dialog. The "save changes?" question
		// stays only on leaving via the close icon ({@see saveWithConfirm}).
		save(): void
		{
			if (this.isSaving)
			{
				return;
			}

			if (!this.validateBeforeSave())
			{
				return;
			}

			if (this.isEdit && Boolean(this.task?.replicateParams) && !this.hasChanges)
			{
				this.$emit('close');

				return;
			}

			void this.performSave();
		},
		saveWithConfirm(): void
		{
			if (this.isSaving)
			{
				return;
			}

			if (!this.hasChanges)
			{
				this.$emit('close');

				return;
			}

			if (!this.validateBeforeSave())
			{
				return;
			}

			const hasExistingReplication = this.isEdit && Boolean(this.task?.replicateParams);

			const message = hasExistingReplication
				? this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_MESSAGE')
				: this.loc('TASKS_V2_REPLICATION_ADD_CHANGES_MESSAGE');

			this.showConfirmDialog(message, () => this.performSave());
		},
	},
	template: `
		<div
			class="tasks-field-replication-sheet"
			:aria-busy="isSaving"
			data-testid="tasks-replication-sheet"
		>
			<div class="tasks-field-replication-sheet-header">
				<div class="tasks-field-replication-sheet-header-text">
					<HeadlineMd tag="h2">{{ loc('TASKS_V2_REPLICATION_TITLE_SHEET') }}</HeadlineMd>
					<TextSm tag="div" className="tasks-field-replication-sheet-subtitle">
						{{ loc('TASKS_V2_REPLICATION_SHEET_SUBTITLE') }}
					</TextSm>
				</div>
				<button
					type="button"
					class="tasks-field-replication-sheet-close"
					:aria-label="loc('TASKS_V2_REPLICATION_CLOSE')"
					:disabled="isSaving"
					data-testid="tasks-replication-sheet-close-btn"
					@click="saveWithConfirm"
				>
					<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
				</button>
			</div>
			<div class="tasks-field-replication-sheet-body">
				<section v-if="isTypeSelectorEnabled" class="tasks-field-replication-card">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_HOW') }}
					</HeadlineXs>
					<ReplicationType v-model="type" :disabled="!canEditType"/>
				</section>

				<section v-if="isSchedule" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_REPEAT') }}
					</HeadlineXs>
					<ReplicationSettings @update="updateReplicateParams"/>
				</section>
				<section v-else-if="isDeadline" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_DEADLINE') }}
					</HeadlineXs>
					<ReplicationDeadlineType :error="deadlineError" @update="updateReplicateParams"/>
				</section>
				<section v-else-if="isAfterCompletion" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_CREATE') }}
					</HeadlineXs>
					<ReplicationAfterCompletion @update="updateReplicateParams"/>
				</section>

				<section class="tasks-field-replication-card" data-replication-section="common">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_COMMON') }}
					</HeadlineXs>
					<div class="tasks-field-replication-rows">
						<ReplicationStart @update="updateReplicateParams"/>
						<ReplicationStartTime @update="updateReplicateParams"/>
						<ReplicationDeadline v-if="!isDeadline" @update="updateDeadline"/>
						<ReplicationFinish @update="updateReplicateParams"/>
						<ReplicationWeekend @update="updateWorkTime"/>
					</div>
				</section>
			</div>
			<ReplicationSheetFooter
				:replicateParams
				:isSaving
				@close="$emit('close')"
				@save="save"
			/>
		</div>
	`,
};
