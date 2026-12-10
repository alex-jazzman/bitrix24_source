import { TextMd, TextXs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { RegularityType } from 'tasks.v2.const';

import './replication-type.css';

type RegularityTypeValue = $Values<typeof RegularityType>;

type TypeCard = {
	type: RegularityTypeValue,
	modifier: string,
	titleKey: string,
	descriptionKey: string,
};

// @vue/component
export const ReplicationType = {
	name: 'ReplicationType',
	components: {
		TextMd,
		TextXs,
		BIcon,
	},
	props: {
		modelValue: {
			type: Number,
			default: RegularityType.Schedule,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue'],
	setup(): { Outline: typeof Outline }
	{
		return {
			Outline,
		};
	},
	computed: {
		cards(): TypeCard[]
		{
			return [
				{
					type: RegularityType.Schedule,
					modifier: 'schedule',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE_DESC',
				},
				{
					type: RegularityType.Deadline,
					modifier: 'deadline',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_DEADLINE',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_DEADLINE_DESC',
				},
				{
					type: RegularityType.AfterCompletion,
					modifier: 'after',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION_DESC',
				},
			];
		},
	},
	methods: {
		isActive(type: RegularityTypeValue): boolean
		{
			return this.modelValue === type;
		},
		select(type: RegularityTypeValue): void
		{
			if (this.disabled || this.isActive(type))
			{
				return;
			}

			this.$emit('update:modelValue', type);
		},
		onKeydown(event: KeyboardEvent, index: number): void
		{
			if (this.disabled)
			{
				return;
			}

			const { key } = event;

			if (key === 'Enter' || key === ' ' || key === 'Spacebar')
			{
				event.preventDefault();
				this.select(this.cards[index].type);

				return;
			}

			const lastIndex = this.cards.length - 1;
			let nextIndex = null;
			if (key === 'ArrowRight' || key === 'ArrowDown')
			{
				nextIndex = index === lastIndex ? 0 : index + 1;
			}
			else if (key === 'ArrowLeft' || key === 'ArrowUp')
			{
				nextIndex = index === 0 ? lastIndex : index - 1;
			}

			if (nextIndex === null)
			{
				return;
			}

			event.preventDefault();
			this.select(this.cards[nextIndex].type);
			// navigate by DOM order (guaranteed), not by $refs array order
			event.currentTarget.parentElement?.children[nextIndex]?.focus?.();
		},
	},
	template: `
		<div
			class="tasks-field-replication-type"
			role="radiogroup"
			:aria-label="loc('TASKS_V2_REPLICATION_SECTION_HOW')"
		>
			<div
				v-for="(card, index) in cards"
				:key="card.type"
				class="tasks-field-replication-type-card"
				:class="[
					'--' + card.modifier,
					{
						'--active': isActive(card.type),
						'--disabled': disabled,
					},
				]"
				role="radio"
				:aria-checked="isActive(card.type) ? 'true' : 'false'"
				:aria-disabled="disabled ? 'true' : 'false'"
				:tabindex="isActive(card.type) ? 0 : -1"
				@click="select(card.type)"
				@keydown="onKeydown($event, index)"
			>
				<span class="tasks-field-replication-type-card-media" aria-hidden="true">
					<span
						v-if="card.modifier === 'schedule'"
						class="tasks-field-replication-type-viz --schedule"
					>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
					</span>
					<span
						v-else-if="card.modifier === 'deadline'"
						class="tasks-field-replication-type-viz --deadline"
					>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dash"></span>
						<BIcon
							class="tasks-field-replication-type-viz-icon"
							:name="Outline.FLAG"
							:size="20"
						/>
					</span>
					<span
						v-else
						class="tasks-field-replication-type-viz --after"
					>
						<span class="tasks-field-replication-type-viz-box --filled">
							<BIcon :name="Outline.CHECK_S" :size="16"/>
						</span>
						<BIcon
							class="tasks-field-replication-type-viz-arrow"
							:name="Outline.ARROW_RIGHT_S"
							:size="18"
						/>
						<span class="tasks-field-replication-type-viz-box --dashed"></span>
					</span>
				</span>
				<span class="tasks-field-replication-type-card-text">
					<TextMd tag="div" className="tasks-field-replication-type-card-title">
						{{ loc(card.titleKey) }}
					</TextMd>
					<TextXs tag="div" className="tasks-field-replication-type-card-description">
						{{ loc(card.descriptionKey) }}
					</TextXs>
				</span>
			</div>
		</div>
	`,
};
