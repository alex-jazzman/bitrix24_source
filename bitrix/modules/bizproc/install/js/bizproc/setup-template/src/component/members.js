import { ajax, Text, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Dialog } from 'ui.entity-selector';
import { Avatar } from 'ui.vue3.components.avatar';

const MEMBERSHIP_ACTION = Object.freeze({
	LIST: 'bizproc.v2.Integration.AiAgent.Membership.list',
	ADD: 'bizproc.v2.Integration.AiAgent.Membership.add',
	REMOVE: 'bizproc.v2.Integration.AiAgent.Membership.remove',
});

/**
 * Published for the list of agents: the columns "Used by" and "Action" of the row are built from the
 * composition, so the row is re-requested as soon as the owner changed it here. The event carries the
 * copy it happened to and nothing else - the list reads the new state from the server itself.
 */
export const MEMBERS_CHANGED_EVENT = 'Bizproc.SetupTemplate:membersChanged';

const SELECTOR_ENTITY_USER = 'user';
const SELECTOR_CONTEXT = 'BIZPROC_AI_AGENT_MEMBERS';
const SELECTOR_WIDTH = 440;
const SELECTOR_HEIGHT = 300;

const AVATAR_SIZE = 32;

const TEST_ID = Object.freeze({
	BLOCK: 'bizproc-setup-template__members',
	ITEM: 'bizproc-setup-template__members-item',
	ADD: 'bizproc-setup-template__members-add-btn',
	REMOVE: 'bizproc-setup-template__members-remove-btn',
	ERROR: 'bizproc-setup-template__members-error',
});

type MemberItem = {
	id: number,
	fullName: string,
	photoUrl: string,
	isOwner: boolean,
};

type Composition = {
	members?: Array<MemberItem>,
	canManage?: boolean,
};

type AvatarOptions = {
	size: number,
	userName: string,
	userpicPath: string,
};

/**
 * The composition of a launched copy as its owner manages it: the people the agent is addressed to,
 * the owner among them, the add of an employee and the exclusion of a member.
 *
 * The block lives on its own actions and is no constant of the form: the composition is written right
 * away by the action it belongs to, so it never travels into the submit of the wizard.
 *
 * Whether the reader may see and manage the composition is answered by the server alone: a member
 * reads it narrowed down to himself and the owner and gets canManage: false, a stranger gets a
 * refusal - and in both cases the block shows nothing.
 */
// @vue/component
export const SetupTemplateMembers = {
	name: 'BizprocSetupTemplateMembers',
	components: {
		Avatar,
	},
	props: {
		templateId: {
			type: Number,
			required: true,
		},
	},
	data(): {
		members: Array<MemberItem>,
		canManage: boolean,
		isLoaded: boolean,
		isSaving: boolean,
		errorMessage: string,
		}
	{
		return {
			members: [],
			canManage: false,
			isLoaded: false,
			isSaving: false,
			errorMessage: '',
		};
	},
	computed: {
		isVisible(): boolean
		{
			return this.isLoaded && this.canManage;
		},
		testId(): { [key: string]: string }
		{
			return TEST_ID;
		},
		/**
		 * One prepared object per member: written as a literal in the template it would be a new
		 * object on every render of the block, and every avatar would be drawn anew for a change
		 * that concerns none of them.
		 */
		avatarOptions(): { [key: number]: AvatarOptions }
		{
			return Object.fromEntries(this.members.map((member: MemberItem) => [
				member.id,
				{ size: AVATAR_SIZE, userName: member.fullName, userpicPath: member.photoUrl },
			]));
		},
	},
	async created(): Promise<void>
	{
		// Both stay out of the reactive state: the selector is a vanilla class, and a Proxy around it
		// breaks the access to its private fields on destroy; the buffer of the chosen people is read
		// only while the selector is open.
		this.selectorDialog = null;
		this.chosenUserIds = [];

		await this.loadComposition();
	},
	beforeUnmount(): void
	{
		this.selectorDialog?.destroy();
		this.selectorDialog = null;
	},
	methods: {
		async loadComposition(): Promise<void>
		{
			const composition = await this.request(MEMBERSHIP_ACTION.LIST, { templateId: this.templateId });

			if (composition)
			{
				this.applyComposition(composition);
			}
			else
			{
				// The block is not shown at all after a refusal, so there is nothing to report inside it.
				this.errorMessage = '';
			}

			this.isLoaded = true;
		},
		async addMembers(userIds: Array<number>): Promise<void>
		{
			const ids = (userIds ?? [])
				.map((userId: mixed): number => Text.toInteger(userId))
				.filter((userId: number): boolean => userId > 0)
			;

			if (ids.length === 0)
			{
				return;
			}

			await this.writeComposition(MEMBERSHIP_ACTION.ADD, { templateId: this.templateId, userIds: ids });
		},
		async removeMember(userId: number): Promise<void>
		{
			const id = Text.toInteger(userId);

			if (id <= 0)
			{
				return;
			}

			await this.writeComposition(MEMBERSHIP_ACTION.REMOVE, { templateId: this.templateId, userId: id });
		},
		/**
		 * A write answers with the composition the copy ended up with, so the list is replaced by the
		 * answer instead of being guessed from the request. The add is written for everybody or for
		 * nobody, so a refusal leaves the previous list in place and says why.
		 */
		async writeComposition(action: string, payload: Object): Promise<void>
		{
			if (this.isSaving)
			{
				return;
			}

			this.isSaving = true;
			this.errorMessage = '';

			try
			{
				const composition = await this.request(action, payload);

				if (!composition)
				{
					return;
				}

				this.applyComposition(composition);
				this.emitMembersChanged();
			}
			finally
			{
				this.isSaving = false;
			}
		},
		applyComposition(composition: Composition): void
		{
			this.members = Type.isArray(composition.members) ? composition.members : [];
			this.canManage = composition.canManage === true;
		},
		async request(action: string, payload: Object): Promise<?Composition>
		{
			try
			{
				const response = await ajax.runAction(action, { method: 'POST', json: payload });

				return response?.data ?? null;
			}
			catch (error)
			{
				this.errorMessage = this.getErrorMessage(error);

				return null;
			}
		},
		getErrorMessage(response: Object): string
		{
			const [firstError] = response?.errors ?? [];

			return firstError?.message
				|| this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_MEMBERS_ERROR')
			;
		},
		emitMembersChanged(): void
		{
			EventEmitter.emit(
				MEMBERS_CHANGED_EVENT,
				new BaseEvent({ data: { templateId: this.templateId } }),
			);
		},
		/**
		 * One selector for the whole life of the block: a dialog of its own per opening asks
		 * ui.entityselector.load anew and builds the popup from scratch every time, while a reused one
		 * keeps both. What must not survive an opening is the choice of the previous one, so that is
		 * what is dropped - the people chosen last time would otherwise be offered as a new choice.
		 */
		handleAdd(): void
		{
			if (this.isSaving)
			{
				return;
			}

			const dialog = this.getSelectorDialog();

			this.chosenUserIds = [];
			dialog.deselectAll();
			dialog.show();
		},
		getSelectorDialog(): Dialog
		{
			this.selectorDialog ??= new Dialog({
				targetNode: this.$refs.addButton,
				context: SELECTOR_CONTEXT,
				multiple: true,
				dropdownMode: true,
				showAvatars: true,
				compactView: true,
				enableSearch: true,
				width: SELECTOR_WIDTH,
				height: SELECTOR_HEIGHT,
				entities: [
					{
						id: SELECTOR_ENTITY_USER,
						options: { inviteEmployeeLink: false },
					},
				],
				events: {
					'Item:onSelect': (event: BaseEvent) => this.rememberChosenUser(event),
					'Item:onDeselect': (event: BaseEvent) => this.forgetChosenUser(event),
					onHide: () => {
						void this.addChosenUsers();
					},
				},
			});

			return this.selectorDialog;
		},
		rememberChosenUser(event: BaseEvent): void
		{
			const item = event.getData()?.item;

			if (!item || item.getEntityId() !== SELECTOR_ENTITY_USER)
			{
				return;
			}

			const userId = Text.toInteger(item.getId());

			if (userId > 0 && !this.chosenUserIds.includes(userId))
			{
				this.chosenUserIds.push(userId);
			}
		},
		forgetChosenUser(event: BaseEvent): void
		{
			const item = event.getData()?.item;

			if (!item || item.getEntityId() !== SELECTOR_ENTITY_USER)
			{
				return;
			}

			const userId = Text.toInteger(item.getId());
			this.chosenUserIds = this.chosenUserIds.filter((chosenUserId: number): boolean => chosenUserId !== userId);
		},
		/**
		 * People who already take part are left out of the request: the add is atomic, and one of them
		 * would turn the whole choice of the owner into a refusal.
		 */
		async addChosenUsers(): Promise<void>
		{
			const ids = this.chosenUserIds.filter(
				(userId: number): boolean => !this.members.some((member: MemberItem) => member.id === userId),
			);

			this.chosenUserIds = [];

			await this.addMembers(ids);
		},
		handleRemove(userId: number): void
		{
			void this.removeMember(userId);
		},
	},
	template: `
		<div
			v-if="isVisible"
			class="ui-slider-section bizproc-setup-template__members"
			:data-test-id="testId.BLOCK"
		>
			<div class="bizproc-setup-template__heading">
				{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_MEMBERS_TITLE') }}
			</div>
			<div
				v-if="errorMessage"
				class="ui-alert ui-alert-danger"
				role="alert"
				:data-test-id="testId.ERROR"
			>
				<span class="ui-alert-message">{{ errorMessage }}</span>
			</div>
			<div class="bizproc-setup-template__members-list">
				<div
					v-for="member in members"
					:key="member.id"
					class="bizproc-setup-template__members-item"
					:data-test-id="testId.ITEM"
				>
					<Avatar :options="avatarOptions[member.id]"/>
					<span class="bizproc-setup-template__members-name">{{ member.fullName }}</span>
					<span v-if="member.isOwner" class="bizproc-setup-template__members-role">
						{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_MEMBERS_OWNER') }}
					</span>
					<button
						v-else
						class="ui-btn --air ui-btn-sm --style-plain ui-btn-no-caps"
						type="button"
						:disabled="isSaving"
						:aria-label="$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_MEMBERS_REMOVE')"
						:data-test-id="testId.REMOVE"
						@click="handleRemove(member.id)"
					>
						<span class="ui-btn-text">
							<span class="ui-btn-text-inner">
								{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_MEMBERS_REMOVE') }}
							</span>
						</span>
					</button>
				</div>
			</div>
			<button
				ref="addButton"
				class="ui-btn --air ui-btn-sm --style-tinted ui-btn-no-caps"
				type="button"
				:disabled="isSaving"
				:data-test-id="testId.ADD"
				@click="handleAdd"
			>
				<span class="ui-btn-text">
					<span class="ui-btn-text-inner">
						{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_ADD_USER') }}
					</span>
				</span>
			</button>
		</div>
	`,
};
