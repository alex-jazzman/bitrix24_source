import { AvatarRound } from 'ui.avatar';
import { Loc } from 'main.core';

import { resolveUserRowState } from '../user-row-state';

import '../styles/user-item.css';

export const UserItem = {
	name: 'UserItem',

	props: {
		item: {
			type: Object,
			required: true,
		},
		mode: {
			type: String,
			required: true,
		},
		// What the window of document preparation knows about the participants beside the rows: the sets
		// answered by the server and the parameters the window was opened with.
		documentPreparation: {
			type: Object,
			required: false,
			default: () => ({}),
		},
	},

	emits: [
		'excludeUser',
		'removeFromSigning',
	],

	mounted(): void
	{
		if (this.mode === 'direct')
		{
			this.getUserAvatarEntity().renderTo(this.$refs.avatarContainer);
		}
	},

	watch: {
		// The exclusion takes the action that carried it away with the state of the row, and a focus left
		// on a removed node falls through to the body.
		rowState(state: Object, previous: Object): void
		{
			const excludeActionGone = previous.canExclude && !state.canExclude;
			if (excludeActionGone && this.$refs.excludeAction === document.activeElement)
			{
				this.moveFocusOffExcludeAction();
			}
		},
	},

	methods: {
		getUserAvatarEntity(): AvatarRound {
			return new AvatarRound({
				size: 36,
				userName: this.item.name,
				baseColor: '#FF7C78',
				userpicPath: this.item.avatarLink,
			});
		},
		onExclude(): void
		{
			this.$emit('excludeUser', this.item.id);
		},
		onRemoveFromSigning(): void
		{
			this.$emit('removeFromSigning', this.item.id);
		},
		/**
		 * The neighbouring action outlives the change of state, so it takes the focus while the button
		 * that held it is still on the screen. A row without a neighbour keeps the focus on its own
		 * status, which appears with the very render that removes the button.
		 */
		moveFocusOffExcludeAction(): void
		{
			if (this.$refs.removeAction)
			{
				this.$refs.removeAction.focus();

				return;
			}

			this.$nextTick(() => {
				this.$refs.status?.focus();
			});
		},
	},

	computed: {
		displayName(): string {
			return this.item.fullName ?? this.item.name;
		},
		rowState(): Object {
			return resolveUserRowState(this.item.id, this.mode, this.documentPreparation);
		},
		excludedText(): string {
			return Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_STATUS');
		},
		noLegalDataText(): string {
			return Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_NO_DATA');
		},
		excludeActionText(): string {
			return Loc.getMessage('HCMLINK_MAPPER_EXCLUDE_ACTION');
		},
		// The phrase belongs to sign: the action is about the document, and the window only shows it.
		removeFromSigningText(): string {
			return this.documentPreparation.removeFromSigningLabel;
		},
		// Both actions read the same in every row, so each of them is named by its own text plus the
		// name of the participant it belongs to. One row per participant, so the id holds within the list.
		nameId(): string {
			return `hr-hcmlink-item-user-name-${this.mode}-${this.item.id}`;
		},
		excludeActionId(): string {
			return `hr-hcmlink-item-user-exclude-${this.mode}-${this.item.id}`;
		},
		removeFromSigningActionId(): string {
			return `hr-hcmlink-item-user-remove-${this.mode}-${this.item.id}`;
		},
		// One row per participant, so the row of a participant is addressed by their identifier.
		rowTestId(): string {
			return `hr-hcmlink-mapper-user-${this.item.id}`;
		},
	},

	template: `
		<div
			class="hr-hcmlink-item-user__container"
			:class="{'hr-hcmlink-item-user__container_person': mode === 'reverse'}"
			:data-testid="rowTestId"
			ref="container"
		>
			<div v-if="this.mode === 'direct'" class="hr-hcmlink-item-user__avatar" ref="avatarContainer"></div>
			<div class="hr-hcmlink-item-user_info">
				<div class="hr-hcmlink-item-user__info-name" :id="nameId" :title="displayName">{{ displayName }}</div>
				<div class="hr-hcmlink-item-user__info-position" :title="item.position">{{ item.position }}</div>
				<div
					v-if="rowState.excluded"
					ref="status"
					class="hr-hcmlink-item-user__status"
					data-testid="hr-hcmlink-mapper-user-excluded"
					tabindex="-1"
				>
					<span class="hr-hcmlink-item-user__status-value">{{ excludedText }}</span>
					<span
						v-if="rowState.legalDataMissing"
						class="hr-hcmlink-item-user__status-note"
						data-testid="hr-hcmlink-mapper-user-no-legal-data"
					>{{ noLegalDataText }}</span>
				</div>
				<div v-if="rowState.canExclude || rowState.canRemoveFromSigning" class="hr-hcmlink-item-user__actions">
					<button
						v-if="rowState.canExclude"
						:id="excludeActionId"
						type="button"
						class="hr-hcmlink-item-user__action"
						data-testid="hr-hcmlink-mapper-user-exclude"
						ref="excludeAction"
						:aria-labelledby="excludeActionId + ' ' + nameId"
						@click="onExclude"
					>{{ excludeActionText }}</button>
					<button
						v-if="rowState.canRemoveFromSigning"
						:id="removeFromSigningActionId"
						type="button"
						class="hr-hcmlink-item-user__action"
						data-testid="hr-hcmlink-mapper-user-remove-from-signing"
						ref="removeAction"
						:aria-labelledby="removeFromSigningActionId + ' ' + nameId"
						@click="onRemoveFromSigning"
					>{{ removeFromSigningText }}</button>
				</div>
			</div>
		</div>
	`,
};
