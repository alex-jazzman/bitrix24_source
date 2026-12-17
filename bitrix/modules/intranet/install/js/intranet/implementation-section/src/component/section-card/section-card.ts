import { Loc } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { formatCount, formatPercent } from 'intranet.implementation-section.format';

import { SubsectionCard } from '../subsection-card/subsection-card';
import { ResponsibleCard } from '../responsible/responsible-card';
import { HeadlineMd, TextSm, TextXs } from '../typography';
import { type StepModel, type SubsectionModel } from '../../model/implementation-section/types';

import './section-card.css';

const CONNECTOR_SOURCE_X = 54;
const SUBSECTION_BODY_PADDING_LEFT = 22;
const SUBSECTION_CONNECTOR_LEFT_OFFSET = CONNECTOR_SOURCE_X - SUBSECTION_BODY_PADDING_LEFT + 0.5;
const CONNECTOR_BRANCH_Y = 30;
const CONNECTOR_CORNER_RADIUS = 8;

type SubsectionConnectorTarget = {
	x: number,
	top: number,
};

export const getSubsectionConnectorPaths = (targets: Array<SubsectionConnectorTarget>): Array<string> => {
	if (targets.length === 0)
	{
		return [];
	}

	const targetsByX = new Map<number, number>();
	targets.forEach(({ x, top }) => {
		targetsByX.set(x, Math.max(targetsByX.get(x) ?? 0, top));
	});

	const targetXs = [...targetsByX.keys()].sort((first, second) => first - second);
	const horizontalStart = Math.min(CONNECTOR_SOURCE_X, ...targetXs);
	const branches = targetXs.map((x, index) => {
		const top = targetsByX.get(x) ?? CONNECTOR_BRANCH_Y;
		if (index === 0)
		{
			return {
				startX: x,
				path: `M ${x} ${CONNECTOR_BRANCH_Y} V ${top}`,
			};
		}

		const cornerRadius = Math.min(CONNECTOR_CORNER_RADIUS, top - CONNECTOR_BRANCH_Y);
		if (cornerRadius <= 0)
		{
			return {
				startX: x,
				path: `M ${x} ${CONNECTOR_BRANCH_Y} V ${top}`,
			};
		}

		const startX = x - cornerRadius;

		return {
			startX,
			path: `M ${startX} ${CONNECTOR_BRANCH_Y}`
				+ ` Q ${x} ${CONNECTOR_BRANCH_Y} ${x} ${CONNECTOR_BRANCH_Y + cornerRadius}`
				+ ` V ${top}`,
		};
	});
	const horizontalEnd = Math.max(CONNECTOR_SOURCE_X, ...branches.map(({ startX }) => startX));

	return [
		`M ${horizontalStart} ${CONNECTOR_BRANCH_Y} H ${horizontalEnd}`
			+ ` ${branches.map(({ path }) => path).join(' ')}`,
	];
};

export const SectionCard = {
	name: 'IntranetImplementationSectionCard',
	components: {
		HeadlineMd,
		ResponsibleCard,
		SubsectionCard,
		TextSm,
		TextXs,
		Button,
	},
	props: {
		section: {
			type: Object,
			required: true,
		},
		canManage: {
			type: Boolean,
			default: false,
		},
		responsibles: {
			type: Array,
			default: () => [],
		},
		chatId: { type: Number, default: null },
		assignResponsible: { type: Function, required: true },
		removeResponsible: { type: Function, required: true },
		joinChat: { type: Function, required: true },
		currentUserId: {
			type: Number,
			default: 0,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data(): Object
	{
		return {
			subsectionConnectorPaths: [],
			subsectionConnectorViewBox: '0 0 0 0',
			subsectionConnectorResizeObserver: null,
		};
	},
	computed: {
		completedText(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SECTION_COMPLETED', {
				'#COMPLETED#': formatCount(this.completedSubsections),
			}) ?? '';
		},
		completedSubsections(): number
		{
			return this.section.subsections.filter((subsection: SubsectionModel) => {
				if (subsection.disabled)
				{
					return false;
				}

				const availableSteps = subsection.steps.filter(
					(step: StepModel) => !step.disabled && step.status !== 'disabled',
				);

				return availableSteps.length > 0
					&& availableSteps.every((step: StepModel) => step.status === 'done');
			}).length;
		},
		progressAriaText(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SECTION_PROGRESS_ARIA', {
				'#TITLE#': this.title,
				'#PERCENT#': this.formattedPercent,
			}) ?? '';
		},
		responsibleSelectorAriaLabel(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SELECT') ?? '';
		},
		progressPercent(): number
		{
			return Math.max(0, Math.min(100, this.section.progress.percent));
		},
		formattedPercent(): string
		{
			return formatPercent(this.section.progress.percent);
		},
		title(): string
		{
			return this.section.title;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	mounted(this: any): void
	{
		this.observeSubsectionConnectorLayout();
	},
	beforeUnmount(this: any): void
	{
		this.subsectionConnectorResizeObserver?.disconnect();
	},
	methods: {
		updateSubsectionConnectorPaths(): void
		{
			const body = this.$refs.subsectionBody;
			const cards = this.$refs.subsectionCards;
			if (!(body instanceof HTMLElement) || !Array.isArray(cards))
			{
				return;
			}

			const bodyRect = body.getBoundingClientRect();
			this.subsectionConnectorPaths = getSubsectionConnectorPaths(cards.map((card: HTMLElement) => {
				const cardRect = card.getBoundingClientRect();

				return {
					x: cardRect.left - bodyRect.left + SUBSECTION_CONNECTOR_LEFT_OFFSET,
					top: Math.round(cardRect.top - bodyRect.top),
				};
			}));
			this.subsectionConnectorViewBox = `0 0 ${body.clientWidth} ${body.scrollHeight}`;
		},
		observeSubsectionConnectorLayout(): void
		{
			const body = this.$refs.subsectionBody;
			if (!(body instanceof HTMLElement))
			{
				return;
			}

			this.subsectionConnectorResizeObserver = new ResizeObserver(() => {
				this.updateSubsectionConnectorPaths();
			});
			this.subsectionConnectorResizeObserver.observe(body);
			this.updateSubsectionConnectorPaths();
		},
		openResponsibleSelector(): void
		{
			if (!this.canManage)
			{
				return;
			}

			if (this.isReadOnly)
			{
				return;
			}
			const responsibleSelector = this.$refs.responsibleSelector;
			if (!(responsibleSelector instanceof HTMLElement))
			{
				return;
			}

			(this.$refs.responsibleCard as { openSelector: (targetNode: HTMLElement) => void })
				.openSelector(responsibleSelector);
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<section
				class="intranet-implementation-section-section-card --ui-context-content-light"
				:data-testid="'razdel-vnedreniya-section-' + section.code"
		>
			<div class="intranet-implementation-section-section-card__header">
				<div class="intranet-implementation-section-section-card__header-left">
					<div
							class="intranet-implementation-section-section-card__ring"
							role="progressbar"
							:aria-label="progressAriaText"
							:aria-valuenow="section.progress.percent"
							aria-valuemin="0"
							aria-valuemax="100"
							:data-testid="'razdel-vnedreniya-section-' + section.code + '-ring'"
					>
							<svg
								class="intranet-implementation-section-section-card__ring-svg"
								viewBox="0 0 64 64"
								aria-hidden="true"
							>
								<defs>
									<linearGradient
										id="intranet-implementation-section-section-card-ring-gradient"
										x1="-6.38"
										y1="-0.04"
										x2="55.12"
										y2="53.58"
										gradientUnits="userSpaceOnUse"
									>
										<stop offset="0%" stop-color="#51A1FF" />
										<stop offset="100%" stop-color="#006FF2" />
									</linearGradient>
								</defs>
								<circle
									class="intranet-implementation-section-section-card__ring-track"
									cx="32"
									cy="32"
									r="28"
								/>
								<circle
									class="intranet-implementation-section-section-card__ring-progress"
									stroke="url(#intranet-implementation-section-section-card-ring-gradient)"
									cx="32"
									cy="32"
									r="28"
									pathLength="100"
									stroke-dasharray="100"
									:stroke-dashoffset="100 - progressPercent"
									stroke-linecap="round"
								/>
							</svg>
							<TextXs tag="div">
							{{ formattedPercent }}
						</TextXs>
					</div>
					<div class="intranet-implementation-section-section-card__title">
						<HeadlineMd tag="h2" wrap="break-words">
							{{ title }}
						</HeadlineMd>
						<TextSm
							class="intranet-implementation-section-section-card__meta"
							tag="div"
						>
							{{ completedText }}
						</TextSm>
					</div>
				</div>
				<div class="intranet-implementation-section-section-card__header-right">
					<ResponsibleCard
						ref="responsibleCard"
						:section="section"
						:responsibles="responsibles"
						:chat-id="chatId"
						:assign-responsible="assignResponsible"
						:remove-responsible="removeResponsible"
						:join-chat="joinChat"
						:current-user-id="currentUserId"
						:can-manage="canManage"
						:is-read-only="isReadOnly"
					/>
					<span
						v-if="canManage && !isReadOnly"
						ref="responsibleSelector" @click="openResponsibleSelector"
						class="intranet-implementation-section-section-card__responsible-selector-icon"
					>
						<Button
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.TINTED"
							:left-icon="Outline.CHEVRON_DOWN_S"
							:aria-label="responsibleSelectorAriaLabel"
							:data-testid="'razdel-vnedreniya-section-' + section.code + '-collapse-btn'"
						/>
					</span>
				</div>
			</div>
			<div ref="subsectionBody" class="intranet-implementation-section-section-card__body">
				<svg
					v-if="subsectionConnectorPaths.length > 0"
					class="intranet-implementation-section-section-card__connectors"
					:viewBox="subsectionConnectorViewBox"
					preserveAspectRatio="none"
					aria-hidden="true"
				>
					<path v-for="path in subsectionConnectorPaths" :key="path" :d="path" />
				</svg>
				<div
					v-for="subsection in section.subsections"
					:key="subsection.code"
					ref="subsectionCards"
					class="intranet-implementation-section-section-card__subsection"
				>
					<SubsectionCard
						:subsection="subsection"
						:is-read-only="isReadOnly"
					/>
				</div>
			</div>
		</section>
	`,
};
