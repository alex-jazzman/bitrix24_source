import { Loc, Reflection, Type } from 'main.core';
import { BMenu, type MenuOptions } from 'ui.system.menu.vue';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { formatPercent } from 'intranet.implementation-section.format';

import { LoadingSkeleton } from '../loading-skeleton/loading-skeleton';
import { HeadlineMd, Text2Xs, TextSm, TextXs } from '../typography';

import './hero.css';

export const HERO_PROGRESS_MARKERS = [0, 20, 40, 60, 80, 100];

const HERO_PROGRESS_COLORS = [
	[203, 235, 48],
	[138, 241, 28],
	[108, 255, 45],
	[11, 255, 113],
	[38, 187, 137],
];

const RESPONSIBLE_AVATAR_SIZE = 32;
const RESPONSIBLE_AVATAR_NATURAL_STEP = 24;
const RESPONSIBLE_AVATAR_HORIZONTAL_PADDING = 32;
const RESPONSIBLE_AVATAR_ADD_EFFECTIVE_WIDTH = 24;

const PATH_INDICATOR_IMAGE_NAMES = {
	choose: 'gear',
	self: 'person',
	integrator: 'company',
} as const;

const getPathIndicatorImageName = (pathState: 'choose' | 'self' | 'integrator'): string => {
	return PATH_INDICATOR_IMAGE_NAMES[pathState];
};

const getGradientColor = (percent: number): string => {
	const position = Math.min(Math.max(percent, 0), 100) / 25;
	const startIndex = Math.min(Math.floor(position), HERO_PROGRESS_COLORS.length - 2);
	const factor = position - startIndex;
	const start = HERO_PROGRESS_COLORS[startIndex];
	const end = HERO_PROGRESS_COLORS[startIndex + 1];
	const color = start.map((value, index) => Math.round(value + ((end[index] - value) * factor)));

	return `rgb(${color.join(', ')})`;
};

const getSafeLogoUrl = (logo: unknown): string | null => {
	if (!Type.isString(logo) || logo.trim() === '')
	{
		return null;
	}

	try
	{
		const url = new URL(logo, window.location.origin);

		return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
	}
	catch
	{
		return null;
	}
};

export const Hero = {
	name: 'IntranetImplementationSectionHero',
	components: {
		BIcon,
		BMenu,
		HeadlineMd,
		LoadingSkeleton,
		Text2Xs,
		TextSm,
		TextXs,
		Button,
	},
	props: {
		hero: {
			type: Object,
			default: null,
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		canManage: {
			type: Boolean,
			default: false,
		},
		canChoosePath: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['choosePath', 'chooseResponsible', 'openPartnerOrderForm'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			Outline,
			progressMarkers: HERO_PROGRESS_MARKERS,
		};
	},
	data(): Object
	{
		return {
			pathMenuTarget: null,
			responsibleAvatarContainerWidth: 0,
			responsibleAvatarResizeObserver: null,
			responsibleAvatarObservedElement: null,
		};
	},
	computed: {
		pathMenuOptions(): MenuOptions
		{
			return {
				bindElement: this.pathMenuTarget,
				items: [
					{
						id: 'razdel-vnedreniya-hero-path-change-menu-item',
						title: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_CHANGE'),
						onClick: () => this.$emit('choosePath'),
					},
				],
			};
		},
		percent(): number
		{
			const percent = Number(this.hero?.progress.percent ?? 0);

			return Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) : 0;
		},
		formattedPercent(): string
		{
			return formatPercent(this.percent);
		},
		progressStyle(): { '--implementation-section-progress-position': string, '--implementation-section-progress-color': string }
		{
			return {
				'--implementation-section-progress-position': `${this.percent}%`,
				'--implementation-section-progress-color': getGradientColor(this.percent),
			};
		},
		progressText(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PROGRESS') ?? '';
		},
		titleParts(): { before: string, after: string }
		{
			const title = this.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_TITLE');
			const separator = '—';
			const separatorPosition = title.indexOf(separator);

			if (separatorPosition < 0)
			{
				return { before: title, after: '' };
			}

			return {
				before: `${title.slice(0, separatorPosition).trimEnd()} ${separator}`,
				after: title.slice(separatorPosition + separator.length).trim(),
			};
		},
		usageParts(): { before: string, after: string }
		{
			const usage = Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_USAGE') ?? '';
			const marker = '[b]#PERCENT#[/b]';
			const markerPosition = usage.indexOf(marker);

			if (markerPosition < 0)
			{
				return { before: usage, after: '' };
			}

			return {
				before: usage.slice(0, markerPosition),
				after: usage.slice(markerPosition + marker.length),
			};
		},
		progressAriaText(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PROGRESS_ARIA', {
				'#PERCENT#': this.formattedPercent,
			}) ?? '';
		},
		pathState(): 'choose' | 'self' | 'integrator'
		{
			if (this.hero?.selectedPath === 'self')
			{
				return 'self';
			}

			if (this.hero?.selectedPath === 'integrator' || this.hero?.integrator)
			{
				return 'integrator';
			}

			return 'choose';
		},
		integratorName(): string
		{
			const name = this.hero?.integrator?.name;

			return Type.isString(name) ? name.trim() : '';
		},
		isIntegratorConnected(): boolean
		{
			const id = this.hero?.integrator?.id;

			return Type.isNumber(id) && id > 0;
		},
		integratorLogo(): string | null
		{
			return getSafeLogoUrl(this.hero?.integrator?.logo);
		},
		responsibles(): Array<{ id: number, name: string, avatar: string | null }>
		{
			if (!Array.isArray(this.hero?.responsibles))
			{
				return [];
			}

			const result: Array<{ id: number, name: string, avatar: string | null }> = [];
			(this.hero.responsibles as unknown[]).forEach((responsible: unknown) => {
				if (
					!Type.isPlainObject(responsible)
					|| !Type.isNumber(responsible.id)
					|| !Type.isString(responsible.name)
				)
				{
					return;
				}

				const responsibleData = responsible as { id: number, name: string, avatar?: unknown };
				result.push({
					id: responsibleData.id,
					name: responsibleData.name.trim(),
					avatar: getSafeLogoUrl(responsibleData.avatar),
				});
			});

			return result;
		},
		responsibleAvatarLayout(): { width: string, margins: Array<string> }
		{
			const stepsCount = this.responsibles.length - 1;

			if (stepsCount <= 0)
			{
				return {
					width: this.responsibles.length === 1 ? `${RESPONSIBLE_AVATAR_SIZE}px` : '0px',
					margins: ['0px'],
				};
			}

			const availableStepsWidth = Math.max(
				0,
				this.responsibleAvatarContainerWidth
					- RESPONSIBLE_AVATAR_HORIZONTAL_PADDING
					- RESPONSIBLE_AVATAR_ADD_EFFECTIVE_WIDTH
					- RESPONSIBLE_AVATAR_SIZE,
			);
			const naturalSteps = Array.from({ length: stepsCount }, (_, index) => {
				if (stepsCount === 1)
				{
					return RESPONSIBLE_AVATAR_NATURAL_STEP;
				}

				const position = index / (stepsCount - 1);

				return RESPONSIBLE_AVATAR_NATURAL_STEP * (0.2 + (0.8 * (position ** 1.4)));
			});
			const naturalStepsWidth = naturalSteps.reduce((sum, step) => sum + step, 0);
			const compressionRatio = Math.min(1, availableStepsWidth / naturalStepsWidth);
			const steps = naturalSteps.map((step) => step * compressionRatio);

			return {
				width: `${RESPONSIBLE_AVATAR_SIZE + steps.reduce((sum, step) => sum + step, 0)}px`,
				margins: ['0px', ...steps.map((step) => `${step - RESPONSIBLE_AVATAR_SIZE}px`)],
			};
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	watch: {
		pathState(this: any): void
		{
			this.pathMenuTarget = null;
			this.$nextTick(() => this.observeResponsibleAvatarContainer());
		},
	},
	mounted(this: any): void
	{
		this.observeResponsibleAvatarContainer();
	},
	beforeUnmount(this: any): void
	{
		this.responsibleAvatarResizeObserver?.disconnect();
	},
	methods: {
		formatPercent,
		handlePathMenuClick(targetNode: HTMLElement): void
		{
			this.pathMenuTarget = this.pathMenuTarget ? null : targetNode;
		},
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		getSafeLogoUrl(logo: unknown): string | null
		{
			return getSafeLogoUrl(logo);
		},
		openIntegratorHelp(): void
		{
			const helper = Reflection.getClass('BX.Helper') as { show: (params: string) => void } | null;
			helper?.show('redirect=detail&code=25822439');
		},
		getPathIndicatorSrc(pathState: 'choose' | 'self' | 'integrator'): string
		{
			return `/bitrix/images/intranet/implementation-section/${getPathIndicatorImageName(pathState)}_1x.webp`;
		},
		getPathIndicatorStyle(pathState: 'choose' | 'self' | 'integrator'): Record<string, string>
		{
			const imageName = getPathIndicatorImageName(pathState);

			return {
				'--path-indicator-image-1x': `url("/bitrix/images/intranet/implementation-section/${imageName}_1x.webp")`,
				'--path-indicator-image-2x': `url("/bitrix/images/intranet/implementation-section/${imageName}_2x.webp")`,
			};
		},
		updateResponsibleAvatarContainerWidth(): void
		{
			this.responsibleAvatarContainerWidth = this.$refs.selfPath?.clientWidth ?? 0;
		},
		observeResponsibleAvatarContainer(): void
		{
			const element = this.$refs.selfPath;

			if (!element || this.responsibleAvatarObservedElement === element)
			{
				return;
			}

			this.responsibleAvatarResizeObserver?.disconnect();
			this.responsibleAvatarResizeObserver = new ResizeObserver(() => {
				this.updateResponsibleAvatarContainerWidth();
			});
			this.responsibleAvatarResizeObserver.observe(element);
			this.responsibleAvatarObservedElement = element;
			this.updateResponsibleAvatarContainerWidth();
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
			<section
				class="intranet-implementation-section-hero --ui-context-content-light"
				:class="'--path-' + pathState"
				data-testid="razdel-vnedreniya-hero"
		>
			<BMenu
				v-if="pathMenuTarget && canChoosePath && !isLoading"
				:options="pathMenuOptions"
				@close="pathMenuTarget = null"
			/>
			<div class="intranet-implementation-section-hero__main-card">
				<div class="intranet-implementation-section-hero__content">
					<div class="intranet-implementation-section-hero__text">
						<HeadlineMd tag="h1" wrap="break-words">
							{{ titleParts.before }}<br>{{ titleParts.after }}
						</HeadlineMd>
						<TextSm
							class="intranet-implementation-section-hero__subtitle"
							tag="div"
							wrap="break-words"
						>
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SUBTITLE') }}
						</TextSm>
					</div>
					<div
						v-if="pathState === 'choose'"
						class="intranet-implementation-section-hero__path"
						data-testid="razdel-vnedreniya-hero-integrator-card"
					>
						<TextXs tag="div" wrap="break-words">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_TITLE') }}
						</TextXs>
						<span
							class="intranet-implementation-section-hero__path-indicator"
							:style="getPathIndicatorStyle(pathState)"
							aria-hidden="true"
						></span>
						<div v-if="canChoosePath" class="intranet-implementation-section-hero__path-action">
							<Button
								:text="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_BUTTON')"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.FILLED"
								:disabled="isLoading"
								:dataset="{ testid: 'razdel-vnedreniya-hero-integrator-choose-btn' }"
								@click="$emit('choosePath')"
							/>
						</div>
					</div>
					<div
						v-else-if="pathState === 'self'"
						class="intranet-implementation-section-hero__path intranet-implementation-section-hero__path-self"
						data-testid="razdel-vnedreniya-hero-self-card"
						ref="selfPath"
					>
						<div class="intranet-implementation-section-hero__path-self-copy">
							<TextXs tag="div" class="intranet-implementation-section-hero__path-title">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SELF_TITLE') }}
							</TextXs>
							<TextXs tag="div">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SELF_DESCRIPTION') }}
								<span class="intranet-implementation-section-hero__path-self-details">
									{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SELF_DETAILS') }}
								</span>
							</TextXs>
						</div>
						<button
							v-if="canChoosePath"
							class="intranet-implementation-section-hero__path-more"
							type="button"
							:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_CHANGE')"
							aria-haspopup="menu"
							aria-expanded="false"
							:disabled="isLoading"
							data-testid="razdel-vnedreniya-hero-path-change-btn"
							@click="handlePathMenuClick($event.currentTarget)"
						>
							<BIcon :name="Outline.MORE_M" :size="20" />
						</button>
						<span
							class="intranet-implementation-section-hero__path-indicator"
							:style="getPathIndicatorStyle(pathState)"
							aria-hidden="true"
						></span>
		<div
			class="intranet-implementation-section-hero__path-self-avatars"
		>
							<div
								v-if="responsibles.length > 0"
								class="intranet-implementation-section-hero__path-self-avatar-stack"
								:style="{ width: responsibleAvatarLayout.width }"
							>
			<span
				v-for="(responsible, responsibleIndex) in responsibles"
				:key="responsible.id"
				class="intranet-implementation-section-hero__path-self-avatar --responsible"
								:style="{
									marginLeft: responsibleAvatarLayout.margins[responsibleIndex],
									zIndex: responsibleIndex + 1,
								}"
			>
								<img
									v-if="responsible.avatar"
									class="intranet-implementation-section-hero__path-self-avatar-image"
									:src="responsible.avatar"
									:alt="responsible.name"
								>
				<span v-else class="ui-icon-set --person" :aria-label="responsible.name"></span>
			</span>
			</div>
							<button
								v-if="canManage"
								:class="[
									'intranet-implementation-section-hero__path-self-avatar',
									'--add',
									{ '--empty': responsibles.length === 0 },
								]"
								type="button"
								:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SELF_SELECT_RESPONSIBLE')"
								data-testid="razdel-vnedreniya-hero-responsible-add-btn"
								@click="$emit('chooseResponsible', $event.currentTarget)"
						>
								<BIcon :name="Outline.PLUS_S" :size="16" color="var(--ui-color-accent-main-primary)" />
							</button>
							<TextSm
								v-if="canManage && responsibles.length === 0"
								tag="button"
								class="intranet-implementation-section-hero__path-self-select"
								type="button"
								data-testid="razdel-vnedreniya-hero-responsible-select-btn"
								@click="$emit('chooseResponsible', $event.currentTarget)"
							>
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_SELF_SELECT_RESPONSIBLE') }}
							</TextSm>
						</div>
					</div>
					<div
						v-else-if="!isIntegratorConnected"
						class="intranet-implementation-section-hero__path intranet-implementation-section-hero__integrator-offer"
						data-testid="razdel-vnedreniya-hero-integrator-offer-card"
					>
						<button
							v-if="canChoosePath"
							class="intranet-implementation-section-hero__path-more"
							type="button"
							:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_CHANGE')"
							aria-haspopup="menu"
							aria-expanded="false"
							:disabled="isLoading"
							data-testid="razdel-vnedreniya-hero-path-change-btn"
							@click="handlePathMenuClick($event.currentTarget)"
						>
							<BIcon :name="Outline.MORE_M" :size="20" />
						</button>
						<span
							class="intranet-implementation-section-hero__path-indicator"
							:style="getPathIndicatorStyle(pathState)"
							aria-hidden="true"
						></span>
						<div class="intranet-implementation-section-hero__integrator-offer-icon" aria-hidden="true"></div>
						<div class="intranet-implementation-section-hero__integrator-copy">
							<div class="intranet-implementation-section-hero__integrator-offer-title">
								<TextSm tag="div">
									{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_INTEGRATOR_CAPTION') }}
								</TextSm>
								<button
									type="button"
									class="intranet-implementation-section-hero__integrator-help"
									:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_INTEGRATOR_HELP')"
									data-testid="razdel-vnedreniya-hero-integrator-help-btn"
									@click="openIntegratorHelp"
								>
									<BIcon :name="Outline.QUESTION" :size="14" />
								</button>
							</div>
							<TextXs tag="div" wrap="break-words">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_INTEGRATOR_DESCRIPTION') }}
							</TextXs>
						</div>
						<div v-if="canChoosePath" class="intranet-implementation-section-hero__path-action">
							<Button
								:text="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_BUTTON')"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.FILLED"
								:disabled="isLoading"
								:dataset="{ testid: 'razdel-vnedreniya-hero-integrator-choose-btn' }"
								@click="$emit('openPartnerOrderForm')"
							/>
						</div>
					</div>
					<div
						v-else
						class="intranet-implementation-section-hero__path intranet-implementation-section-hero__path-integrator"
						data-testid="razdel-vnedreniya-hero-connected-integrator-card"
					>
						<button
							v-if="canChoosePath"
							class="intranet-implementation-section-hero__path-more"
							type="button"
							:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_CHANGE')"
							aria-haspopup="menu"
							aria-expanded="false"
							:disabled="isLoading"
							data-testid="razdel-vnedreniya-hero-path-change-btn"
							@click="handlePathMenuClick($event.currentTarget)"
						>
							<BIcon :name="Outline.MORE_M" :size="20" />
						</button>
						<span
							class="intranet-implementation-section-hero__path-indicator"
							:style="getPathIndicatorStyle(pathState)"
							aria-hidden="true"
						></span>
						<div class="intranet-implementation-section-hero__integrator-logo">
							<img v-if="integratorLogo" :src="integratorLogo" :alt="integratorName">
							<span v-else class="ui-icon-set --company" aria-hidden="true"></span>
						</div>
						<div class="intranet-implementation-section-hero__integrator-copy">
							<TextXs tag="div" class="intranet-implementation-section-hero__integrator-name">
								{{ integratorName }}
							</TextXs>
							<Text2Xs tag="div">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_INTEGRATOR_CAPTION') }}
							</Text2Xs>
						</div>
						<Button
							:text="getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_INTEGRATOR_CONTACT')"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.OUTLINE"
							:disabled="isLoading"
							:dataset="{ testid: 'razdel-vnedreniya-hero-integrator-contact-btn' }"
							@click="$emit('openPartnerOrderForm')"
						/>
					</div>
				</div>
				<div
						class="intranet-implementation-section-hero__progress"
						:style="progressStyle"
						data-testid="razdel-vnedreniya-hero-battery"
				>
					<div class="intranet-implementation-section-hero__progress-note">
						<TextXs tag="div">
							{{ progressText }}
						</TextXs>
						<Text2Xs
							class="intranet-implementation-section-hero__progress-usage"
							tag="div"
						>
							{{ usageParts.before }}<span class="intranet-implementation-section-hero__progress-usage-value">{{ formattedPercent }}</span>{{ usageParts.after }}
						</Text2Xs>
					</div>
					<div class="intranet-implementation-section-hero__scale">
						<Text2Xs
							v-for="marker in progressMarkers"
							:key="marker"
							class="intranet-implementation-section-hero__scale-marker"
						>
							{{ formatPercent(marker) }}
						</Text2Xs>
					</div>
					<div
						class="intranet-implementation-section-hero__track"
						role="progressbar"
						:aria-label="progressAriaText"
						:aria-valuenow="percent"
						aria-valuemin="0"
						aria-valuemax="100"
					>
					<div class="intranet-implementation-section-hero__track-value"></div>
				</div>
				</div>
				<LoadingSkeleton
					v-if="isLoading"
					variant="hero"
					class="intranet-implementation-section-hero__loading"
				/>
			</div>
		</section>
	`,
};
