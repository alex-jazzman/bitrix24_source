/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_pinia, ui_vue3_mixins_locMixin, main_popup, ui_vue3_components_button, ui_system_menu_vue, ui_iconSet_api_vue, ui_iconSet_outline, intranet_implementationSection_format, ui_system_typography_vue, main_sidepanel, ui_system_chip_vue, ui_a11y) {
	'use strict';

	const LoadingSkeleton = {
		name: 'IntranetImplementationSectionLoadingSkeleton',
		props: {
			variant: {
				type: String,
				default: 'list'
			}
		},
		setup() {
			return {
				Loc: main_core.Loc
			};
		},
		template: `
		<div
			class="intranet-implementation-section-loading-skeleton"
			:class="'--' + variant"
			role="status"
			:aria-label="Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_LOADING')"
		>
			<div class="intranet-implementation-section-loading-skeleton__content" aria-hidden="true">
				<div class="intranet-implementation-section-loading-skeleton__line --title"></div>
				<div class="intranet-implementation-section-loading-skeleton__line --description"></div>
				<div class="intranet-implementation-section-loading-skeleton__line --description --short"></div>
				<div
					v-if="variant !== 'hero'"
					class="intranet-implementation-section-loading-skeleton__cards"
				>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
				</div>
			</div>
		</div>
	`
	};

	const HERO_PROGRESS_MARKERS = [0, 20, 40, 60, 80, 100];
	const HERO_PROGRESS_COLORS = [[203, 235, 48], [138, 241, 28], [108, 255, 45], [11, 255, 113], [38, 187, 137]];
	const RESPONSIBLE_AVATAR_SIZE = 32;
	const RESPONSIBLE_AVATAR_NATURAL_STEP = 24;
	const RESPONSIBLE_AVATAR_HORIZONTAL_PADDING = 32;
	const RESPONSIBLE_AVATAR_ADD_EFFECTIVE_WIDTH = 24;
	const PATH_INDICATOR_IMAGE_NAMES = {
		choose: 'gear',
		self: 'person',
		integrator: 'company'
	};
	const getPathIndicatorImageName = pathState => {
		return PATH_INDICATOR_IMAGE_NAMES[pathState];
	};
	const getGradientColor = percent => {
		const position = Math.min(Math.max(percent, 0), 100) / 25;
		const startIndex = Math.min(Math.floor(position), HERO_PROGRESS_COLORS.length - 2);
		const factor = position - startIndex;
		const start = HERO_PROGRESS_COLORS[startIndex];
		const end = HERO_PROGRESS_COLORS[startIndex + 1];
		const color = start.map((value, index) => Math.round(value + (end[index] - value) * factor));
		return `rgb(${color.join(', ')})`;
	};
	const getSafeLogoUrl = logo => {
		if (!main_core.Type.isString(logo) || logo.trim() === '') {
			return null;
		}
		try {
			const url = new URL(logo, window.location.origin);
			return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
		} catch {
			return null;
		}
	};
	const Hero = {
		name: 'IntranetImplementationSectionHero',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			LoadingSkeleton,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			Button: ui_vue3_components_button.Button
		},
		props: {
			hero: {
				type: Object,
				default: null
			},
			isLoading: {
				type: Boolean,
				default: false
			},
			canManage: {
				type: Boolean,
				default: false
			},
			canChoosePath: {
				type: Boolean,
				default: false
			}
		},
		emits: ['choosePath', 'chooseResponsible', 'openPartnerOrderForm'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline,
				progressMarkers: HERO_PROGRESS_MARKERS
			};
		},
		data() {
			return {
				pathMenuTarget: null,
				responsibleAvatarContainerWidth: 0,
				responsibleAvatarResizeObserver: null,
				responsibleAvatarObservedElement: null
			};
		},
		computed: {
			pathMenuOptions() {
				return {
					bindElement: this.pathMenuTarget,
					items: [{
						id: 'razdel-vnedreniya-hero-path-change-menu-item',
						title: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PATH_CHANGE'),
						onClick: () => this.$emit('choosePath')
					}]
				};
			},
			percent() {
				const percent = Number(this.hero?.progress.percent ?? 0);
				return Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) : 0;
			},
			formattedPercent() {
				return intranet_implementationSection_format.formatPercent(this.percent);
			},
			progressStyle() {
				return {
					'--implementation-section-progress-position': `${this.percent}%`,
					'--implementation-section-progress-color': getGradientColor(this.percent)
				};
			},
			progressText() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PROGRESS') ?? '';
			},
			titleParts() {
				const title = this.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_TITLE');
				const separator = '—';
				const separatorPosition = title.indexOf(separator);
				if (separatorPosition < 0) {
					return {
						before: title,
						after: ''
					};
				}
				return {
					before: `${title.slice(0, separatorPosition).trimEnd()} ${separator}`,
					after: title.slice(separatorPosition + separator.length).trim()
				};
			},
			usageParts() {
				const usage = main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_USAGE') ?? '';
				const marker = '[b]#PERCENT#[/b]';
				const markerPosition = usage.indexOf(marker);
				if (markerPosition < 0) {
					return {
						before: usage,
						after: ''
					};
				}
				return {
					before: usage.slice(0, markerPosition),
					after: usage.slice(markerPosition + marker.length)
				};
			},
			progressAriaText() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_HERO_PROGRESS_ARIA', {
					'#PERCENT#': this.formattedPercent
				}) ?? '';
			},
			pathState() {
				if (this.hero?.selectedPath === 'self') {
					return 'self';
				}
				if (this.hero?.selectedPath === 'integrator' || this.hero?.integrator) {
					return 'integrator';
				}
				return 'choose';
			},
			integratorName() {
				const name = this.hero?.integrator?.name;
				return main_core.Type.isString(name) ? name.trim() : '';
			},
			isIntegratorConnected() {
				const id = this.hero?.integrator?.id;
				return main_core.Type.isNumber(id) && id > 0;
			},
			integratorLogo() {
				return getSafeLogoUrl(this.hero?.integrator?.logo);
			},
			responsibles() {
				if (!Array.isArray(this.hero?.responsibles)) {
					return [];
				}
				const result = [];
				this.hero.responsibles.forEach(responsible => {
					if (!main_core.Type.isPlainObject(responsible) || !main_core.Type.isNumber(responsible.id) || !main_core.Type.isString(responsible.name)) {
						return;
					}
					const responsibleData = responsible;
					result.push({
						id: responsibleData.id,
						name: responsibleData.name.trim(),
						avatar: getSafeLogoUrl(responsibleData.avatar)
					});
				});
				return result;
			},
			responsibleAvatarLayout() {
				const stepsCount = this.responsibles.length - 1;
				if (stepsCount <= 0) {
					return {
						width: this.responsibles.length === 1 ? `${RESPONSIBLE_AVATAR_SIZE}px` : '0px',
						margins: ['0px']
					};
				}
				const availableStepsWidth = Math.max(0, this.responsibleAvatarContainerWidth - RESPONSIBLE_AVATAR_HORIZONTAL_PADDING - RESPONSIBLE_AVATAR_ADD_EFFECTIVE_WIDTH - RESPONSIBLE_AVATAR_SIZE);
				const naturalSteps = Array.from({
					length: stepsCount
				}, (_, index) => {
					if (stepsCount === 1) {
						return RESPONSIBLE_AVATAR_NATURAL_STEP;
					}
					const position = index / (stepsCount - 1);
					return RESPONSIBLE_AVATAR_NATURAL_STEP * (0.2 + 0.8 * position ** 1.4);
				});
				const naturalStepsWidth = naturalSteps.reduce((sum, step) => sum + step, 0);
				const compressionRatio = Math.min(1, availableStepsWidth / naturalStepsWidth);
				const steps = naturalSteps.map(step => step * compressionRatio);
				return {
					width: `${RESPONSIBLE_AVATAR_SIZE + steps.reduce((sum, step) => sum + step, 0)}px`,
					margins: ['0px', ...steps.map(step => `${step - RESPONSIBLE_AVATAR_SIZE}px`)]
				};
			}
		},
		watch: {
			pathState() {
				this.pathMenuTarget = null;
				this.$nextTick(() => this.observeResponsibleAvatarContainer());
			}
		},
		mounted() {
			this.observeResponsibleAvatarContainer();
		},
		beforeUnmount() {
			this.responsibleAvatarResizeObserver?.disconnect();
		},
		methods: {
			formatPercent: intranet_implementationSection_format.formatPercent,
			handlePathMenuClick(targetNode) {
				this.pathMenuTarget = this.pathMenuTarget ? null : targetNode;
			},
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			getSafeLogoUrl(logo) {
				return getSafeLogoUrl(logo);
			},
			openIntegratorHelp() {
				const helper = main_core.Reflection.getClass('BX.Helper');
				helper?.show('redirect=detail&code=25822439');
			},
			getPathIndicatorSrc(pathState) {
				return `/bitrix/images/intranet/implementation-section/${getPathIndicatorImageName(pathState)}_1x.webp`;
			},
			getPathIndicatorStyle(pathState) {
				const imageName = getPathIndicatorImageName(pathState);
				return {
					'--path-indicator-image-1x': `url("/bitrix/images/intranet/implementation-section/${imageName}_1x.webp")`,
					'--path-indicator-image-2x': `url("/bitrix/images/intranet/implementation-section/${imageName}_2x.webp")`
				};
			},
			updateResponsibleAvatarContainerWidth() {
				this.responsibleAvatarContainerWidth = this.$refs.selfPath?.clientWidth ?? 0;
			},
			observeResponsibleAvatarContainer() {
				const element = this.$refs.selfPath;
				if (!element || this.responsibleAvatarObservedElement === element) {
					return;
				}
				this.responsibleAvatarResizeObserver?.disconnect();
				this.responsibleAvatarResizeObserver = new ResizeObserver(() => {
					this.updateResponsibleAvatarContainerWidth();
				});
				this.responsibleAvatarResizeObserver.observe(element);
				this.responsibleAvatarObservedElement = element;
				this.updateResponsibleAvatarContainerWidth();
			}
		},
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
	`
	};

	const mobileAuthPopupCache = new main_core.Cache.MemoryCache();
	let mobileAuthPopupTarget = null;
	const StepCell = {
		name: 'IntranetImplementationSectionStepCell',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			step: {
				type: Object,
				required: true
			},
			parentDisabled: {
				type: Boolean,
				default: false
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		beforeUnmount() {
			const element = this.$el;
			const popup = mobileAuthPopupCache.get('popup');
			if (popup && element instanceof HTMLElement && element.contains(mobileAuthPopupTarget)) {
				void popup.then(instance => {
					if (element.contains(mobileAuthPopupTarget)) {
						instance.close();
						mobileAuthPopupTarget = null;
					}
				});
			}
		},
		computed: {
			isDisabled() {
				return this.parentDisabled || this.step.disabled || this.step.status === 'disabled';
			},
			isDone() {
				return this.step.status === 'done';
			},
			isActionAvailable() {
				return !this.isReadOnly && Boolean(this.step.action) && !this.isDone && !this.isDisabled;
			}
		},
		methods: {
			handleAction(event) {
				if (!this.isActionAvailable) {
					return;
				}
				const action = this.step.action;
				if (!action) {
					return;
				}
				switch (action.type) {
					case 'mobileAuth':
						void this.openMobileAuthPopup(event.currentTarget);
						break;
					case 'desktopDownload':
						{
							const target = event.currentTarget;
							if (target instanceof HTMLElement) {
								void main_core.Runtime.loadExtension('intranet.desktop-download').then(({
									DesktopDownload
								}) => {
									new DesktopDownload().handleDownloadClick(target);
								});
							}
						}
						break;
					case 'slider':
						if (main_core.Type.isStringFilled(action.url) && this.isLocalUrl(action.url)) {
							main_sidepanel.SidePanel.Instance.open(action.url);
						}
						break;
					case 'featurePromoter':
						if (main_core.Type.isStringFilled(action.code)) {
							void main_core.Runtime.loadExtension('ui.info-helper').then(({
								FeaturePromoter
							}) => {
								new FeaturePromoter({
									code: action.code
								}).show();
							});
						}
						break;
					case 'helpdesk':
						if (main_core.Type.isStringFilled(action.code)) {
							const helper = window.top.BX?.Helper;
							helper?.show(`redirect=detail&code=${action.code}`);
						}
						break;
					default:
						if (main_core.Type.isStringFilled(action.url)) {
							main_core.Page.redirect(action.url);
						}
				}
			},
			isLocalUrl(url) {
				try {
					return new URL(url, window.location.origin).origin === window.location.origin;
				} catch {
					return false;
				}
			},
			async openMobileAuthPopup(targetNode) {
				if (!(targetNode instanceof HTMLElement)) {
					return;
				}
				mobileAuthPopupTarget = targetNode;
				const popup = await mobileAuthPopupCache.remember('popup', async () => {
					const {
						ShortQrAuth
					} = await main_core.Runtime.loadExtension('ui.short-qr-auth');
					const qrAuth = new ShortQrAuth({
						intent: 'profile',
						small: false,
						stub: false
					});
					return new main_popup.Popup({
						bindElement: targetNode,
						titleBar: main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_MOBILE_AUTH_TITLE') ?? '',
						content: main_core.Tag.render`
						<div class="intranet-implementation-section-step-cell__mobile-auth-content">
							${qrAuth.render()}
							<div class="intranet-implementation-section-step-cell__mobile-auth-warning">
								${main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_MOBILE_AUTH_WARNING')}
							</div>
						</div>
					`,
						contentPadding: 4,
						contentColor: 'white',
						cacheable: true,
						autoHide: true,
						closeByEsc: true,
						closeIcon: true,
						width: 420
					});
				});
				popup.setBindElement(targetNode);
				popup.show();
			}
		},
		template: `
		<div
				class="intranet-implementation-section-step-cell"
				:class="{ '--done': isDone, '--disabled': isDisabled, '--clickable': isActionAvailable }"
				:role="isActionAvailable ? 'button' : null"
				:tabindex="isActionAvailable ? 0 : null"
				:data-testid="'razdel-vnedreniya-step-' + step.code"
				@click="handleAction"
				@keydown.enter="handleAction"
				@keydown.space.prevent="handleAction"
			>
				<div
					class="intranet-implementation-section-step-cell__status"
					aria-hidden="true"
					:data-testid="'razdel-vnedreniya-step-' + step.code + '-status'"
				>
					<BIcon
						v-if="isDone"
						:name="Outline.CHECK_L"
						:size="18"
						color="var(--ui-color-accent-main-success)"
					/>
					<div
						v-else
						class="intranet-implementation-section-step-cell__status-dot"
					></div>
				</div>
			<TextSm
				class="intranet-implementation-section-step-cell__title"
				tag="div"
				wrap="break-words"
			>
				{{ step.title }}
			</TextSm>
		</div>
	`
	};

	const SubsectionCard = {
		name: 'IntranetImplementationSubsectionCard',
		components: {
			StepCell,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			subsection: {
				type: Object,
				required: true
			},
			parentDisabled: {
				type: Boolean,
				default: false
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			isDisabled() {
				return this.parentDisabled || this.subsection.disabled;
			},
			availableSteps() {
				return this.subsection.steps.filter(step => !step.disabled && step.status !== 'disabled');
			},
			completedSteps() {
				return this.availableSteps.filter(step => step.status === 'done').length;
			},
			counterText() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SUBSECTION_COUNTER', {
					'#COMPLETED#': intranet_implementationSection_format.formatCount(this.completedSteps),
					'#TOTAL#': intranet_implementationSection_format.formatCount(this.availableSteps.length)
				}) ?? '';
			}
		},
		template: `
		<article
				class="intranet-implementation-section-subsection-card --ui-context-content-light"
				:class="{ '--disabled': isDisabled }"
				:data-testid="'razdel-vnedreniya-subsection-' + subsection.code"
		>
			<div class="intranet-implementation-section-subsection-card__header">
				<TextSm
					class="intranet-implementation-section-subsection-card__title"
					tag="div"
					wrap="break-words"
				>
					{{ subsection.title }}
				</TextSm>
				<TextXs
					class="intranet-implementation-section-subsection-card__counter"
					tag="div"
				>
					{{ counterText }}
				</TextXs>
				<div
					class="intranet-implementation-section-subsection-card__progress"
				>
					<div
						v-for="(step, index) in availableSteps"
						:key="step.code"
						class="intranet-implementation-section-subsection-card__progress-segment"
						:class="{ '--completed': index < completedSteps }"
					></div>
				</div>
			</div>
			<Text2Xs
				v-if="isDisabled && subsection.disabledReason"
				class="intranet-implementation-section-subsection-card__reason"
				tag="div"
				wrap="break-words"
			>
				{{ subsection.disabledReason }}
			</Text2Xs>
			<div class="intranet-implementation-section-subsection-card__steps">
				<StepCell
					v-for="step in availableSteps"
					:key="step.code"
					:step="step"
					:parent-disabled="isDisabled"
					:is-read-only="isReadOnly"
				/>
			</div>
		</article>
	`
	};

	const calculateProgress = subsections => {
		let completed = 0;
		let total = 0;
		for (const subsection of subsections) {
			for (const step of subsection.steps) {
				if (subsection.disabled || step.disabled || step.status === 'disabled') {
					continue;
				}
				total++;
				if (step.status === 'done') {
					completed++;
				}
			}
		}
		return {
			completed,
			total,
			percent: total > 0 ? Math.round(completed * 100 / total) : 0
		};
	};
	const sumProgress = progresses => {
		let completed = 0;
		let total = 0;
		for (const progress of progresses) {
			completed += progress.completed;
			total += progress.total;
		}
		return {
			completed,
			total,
			percent: total > 0 ? Math.round(completed * 100 / total) : 0
		};
	};

	const useImplementationSectionStore = ui_vue3_pinia.defineStore('intranetImplementationSectionPage', {
		state: () => ({
			page: null,
			isLoading: false,
			errorCode: null
		}),
		getters: {
			sections: state => state.page?.sections ?? [],
			canManage: state => state.page?.permissions.canManage ?? false,
			currentUserId: state => state.page?.currentUser.id ?? 0
		},
		actions: {
			setLoading(isLoading) {
				this.isLoading = isLoading;
			},
			setError(errorCode) {
				this.errorCode = errorCode;
			},
			replacePage(page) {
				this.page = page;
				this.errorCode = null;
			},
			applyStepUpdate(update, moduleId, sectionCode) {
				const section = this.page?.sections.find(currentSection => currentSection.moduleId === moduleId && currentSection.code === sectionCode);
				if (!section || !this.page) {
					return false;
				}
				const stepExists = section.subsections.some(subsection => subsection.steps.some(step => step.code === update.stepCode));
				if (!stepExists) {
					return false;
				}
				section.subsections = section.subsections.map(subsection => ({
					...subsection,
					steps: subsection.steps.map(step => step.code === update.stepCode ? {
						...step,
						status: update.status
					} : step)
				}));
				section.progress = update.sectionProgress;
				this.page.header.progress = update.overallProgress;
				this.page.overallProgress = update.sectionProgress;
				return true;
			},
			applyAssignment(assignment, moduleId, sectionCode, responsible = null) {
				const section = this.page?.sections.find(currentSection => currentSection.moduleId === moduleId && currentSection.code === sectionCode);
				if (!section || !this.page) {
					return false;
				}
				section.responsibleId = assignment.responsibleId;
				section.responsible = responsible;
				for (const subsection of section.subsections) {
					for (const step of subsection.steps) {
						if (Object.prototype.hasOwnProperty.call(assignment.steps, step.code)) {
							const status = assignment.steps[step.code];
							if (step.status !== 'done' || status !== 'not_started') {
								step.status = status;
							}
						}
					}
				}
				section.progress = calculateProgress(section.subsections);
				const overallProgress = sumProgress(this.page.sections.map(currentSection => currentSection.progress));
				this.page.header.chatId = assignment.chatId;
				this.page.header.progress = overallProgress.percent;
				this.page.overallProgress = overallProgress;
				return true;
			},
			clear() {
				this.page = null;
				this.errorCode = null;
				this.isLoading = false;
			}
		}
	});

	const stepStatuses$1 = new Set(['not_started', 'done', 'disabled']);
	const normalizeNumber = value => {
		return main_core.Type.isNumber(value) ? value : 0;
	};
	const normalizeProgress = progress => {
		const value = main_core.Type.isPlainObject(progress) ? progress : {};
		return {
			completed: normalizeNumber(value.completed),
			total: normalizeNumber(value.total),
			percent: normalizeNumber(value.percent)
		};
	};
	const mapPageDtoToModel = page => {
		const settings = main_core.Extension.getSettings('intranet.implementation-section');
		const currentUser = settings.get('currentUser', {});
		return {
			header: {
				setupPath: page.header?.setupPath === 'self' || page.header?.setupPath === 'integrator' ? page.header.setupPath : null,
				chatId: normalizeNumber(page.header?.chatId) || null,
				integrator: main_core.Type.isNumber(page.header?.integrator?.id) && page.header.integrator.id > 0 ? {
					id: page.header.integrator.id,
					name: main_core.Type.isString(page.header.integrator.name) ? page.header.integrator.name.trim() : '',
					logo: main_core.Type.isString(page.header.integrator?.logo) ? page.header.integrator.logo : null
				} : null,
				onboarding: page.header?.onboarding === true,
				progress: normalizeNumber(page.header?.progress)
			},
			sections: main_core.Type.isArray(page.sections) ? page.sections.map(section => ({
				code: main_core.Type.isString(section?.code) ? section.code : '',
				moduleId: main_core.Type.isString(section?.moduleId) ? section.moduleId : '',
				title: main_core.Type.isString(section?.title) ? section.title : '',
				responsibleId: normalizeNumber(section?.responsibleId) || null,
				responsible: section?.responsible && section.responsible.id === section.responsibleId ? {
					id: section.responsible.id,
					name: main_core.Type.isString(section.responsible.name) ? section.responsible.name : '',
					avatar: main_core.Type.isString(section.responsible.avatar) ? section.responsible.avatar : null,
					position: main_core.Type.isString(section.responsible.position) ? section.responsible.position : '',
					status: main_core.Type.isString(section.responsible.status) ? section.responsible.status : 'user'
				} : null,
				progress: normalizeProgress(section?.progress),
				subsections: main_core.Type.isArray(section?.subsections) ? section.subsections.map(subsection => ({
					code: main_core.Type.isString(subsection?.code) ? subsection.code : '',
					title: main_core.Type.isString(subsection?.title) ? subsection.title : '',
					disabled: subsection?.disabled === true,
					steps: main_core.Type.isArray(subsection?.steps) ? subsection.steps.map(step => ({
						code: main_core.Type.isString(step?.code) ? step.code : '',
						title: main_core.Type.isString(step?.title) ? step.title : '',
						status: stepStatuses$1.has(step?.status) ? step.status : 'not_started',
						disabled: step?.disabled === true,
						action: main_core.Type.isPlainObject(step?.action) ? step.action : null
					})) : []
				})) : []
			})) : [],
			overallProgress: normalizeProgress(page.overallProgress),
			permissions: {
				canManage: settings.get('isCurrentUserAdmin', false) === true
			},
			currentUser: {
				id: normalizeNumber(currentUser?.id),
				name: main_core.Type.isString(currentUser?.name) ? currentUser.name : ''
			}
		};
	};

	const defaultActionRunner = main_core.ajax;
	class ImplementationSectionClient {
		actionRunner;
		constructor(actionRunner = defaultActionRunner) {
			this.actionRunner = actionRunner;
		}
		async fetchPageData() {
			const response = await this.actionRunner.runAction('intranet.v2.ImplementationSection.getPageData', {
				method: 'GET',
				data: {}
			});
			return mapPageDtoToModel(response.data);
		}
		async selectSetupPath(setupPath) {
			return this.runMutation('selectSetupPath', {
				setupPath
			});
		}
		async joinChat() {
			const response = await this.actionRunner.runAction('intranet.v2.ImplementationSection.joinChat', {
				method: 'POST'
			});
			const data = response.data;
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isNumber(data.chatId) || !Number.isSafeInteger(data.chatId) || data.chatId <= 0) {
				throw new Error('Implementation section response does not contain a valid chat identifier.');
			}
			return {
				chatId: data.chatId
			};
		}
		async assignResponsible(request) {
			return this.runResponsibleAction('assignResponsible', request);
		}
		async removeResponsible(request) {
			return this.runResponsibleAction('removeResponsible', request);
		}
		async runResponsibleAction(action, request) {
			const response = await this.actionRunner.runAction(`intranet.v2.ImplementationSection.${action}`, {
				method: 'POST',
				data: request
			});
			const assignment = response.data;
			if (!main_core.Type.isPlainObject(assignment) || assignment.responsibleId !== null && !main_core.Type.isNumber(assignment.responsibleId) || assignment.chatId !== null && !main_core.Type.isNumber(assignment.chatId) || assignment.responsibleStatus !== undefined && assignment.responsibleStatus !== null && !main_core.Type.isString(assignment.responsibleStatus) || !main_core.Type.isPlainObject(assignment.steps)) {
				throw new Error('Implementation section response does not contain assignment state.');
			}
			for (const status of Object.values(assignment.steps)) {
				if (status !== 'not_started' && status !== 'done' && status !== 'disabled') {
					throw new Error('Implementation section response contains an invalid step status.');
				}
			}
			return {
				responsibleId: assignment.responsibleId,
				...(assignment.responsibleStatus !== undefined ? {
					responsibleStatus: assignment.responsibleStatus
				} : {}),
				chatId: assignment.chatId,
				steps: assignment.steps
			};
		}
		async runMutation(action, data) {
			await this.actionRunner.runAction(`intranet.v2.ImplementationSection.${action}`, {
				method: 'POST',
				data
			});
		}
	}
	const implementationSectionClient = new ImplementationSectionClient();

	const stepStatuses = new Set(['not_started', 'done', 'disabled']);
	const isProgress = value => {
		return main_core.Type.isPlainObject(value) && main_core.Type.isNumber(value.completed) && main_core.Type.isNumber(value.total) && Number.isInteger(value.completed) && Number.isInteger(value.total) && value.completed >= 0 && value.total >= value.completed && value.percent === (value.total > 0 ? Math.round(value.completed * 100 / value.total) : 0);
	};
	const tryApplyStepUpdate = (payload, store) => {
		if (!main_core.Type.isPlainObject(payload) || !main_core.Type.isPlainObject(payload.update)) {
			return false;
		}
		const update = payload.update;
		if (!main_core.Type.isStringFilled(payload.moduleId) || !main_core.Type.isStringFilled(payload.sectionCode) || !main_core.Type.isStringFilled(update.stepCode) || !stepStatuses.has(update.status) || !isProgress(update.sectionProgress) || !main_core.Type.isNumber(update.overallProgress)) {
			return false;
		}
		if (store.page) {
			const section = store.page.sections.find(item => item.moduleId === payload.moduleId && item.code === payload.sectionCode);
			const subsection = section?.subsections.find(item => item.steps.some(step => step.code === update.stepCode));
			const step = subsection?.steps.find(item => item.code === update.stepCode);
			if (!section || !subsection || !step || subsection.disabled || update.status === 'not_started' || step.disabled && (step.status !== 'disabled' || update.status !== 'disabled')) {
				return false;
			}
			if (step.status === update.status && update.sectionProgress.total === section.progress.total && update.sectionProgress.completed <= section.progress.completed && update.overallProgress <= store.page.header.progress && (!step.disabled || Number.isInteger(update.overallProgress) && update.overallProgress >= 0)) {
				return true;
			}
			if (step.disabled) {
				return false;
			}
			const progress = calculateProgress(section.subsections.map(item => ({
				...item,
				steps: item.steps.map(itemStep => itemStep.code === update.stepCode ? {
					...itemStep,
					status: update.status
				} : itemStep)
			})));
			const overall = sumProgress(store.page.sections.map(item => item === section ? progress : item.progress));
			if (progress.completed !== update.sectionProgress.completed || progress.total !== update.sectionProgress.total || progress.percent !== update.sectionProgress.percent || overall.percent !== update.overallProgress) {
				return false;
			}
		}
		return store.applyStepUpdate({
			stepCode: update.stepCode,
			status: update.status,
			sectionProgress: update.sectionProgress,
			overallProgress: update.overallProgress
		}, payload.moduleId, payload.sectionCode);
	};

	class LoadPage {
		store;
		client;
		onConfirmed;
		#pendingRead = null;
		#mutations = Promise.resolve();
		#generation = 0;
		#pointGeneration = 0;
		#disposed = false;
		#recover = false;
		#mutationCount = 0;
		constructor(store, client = implementationSectionClient, onConfirmed = () => {}) {
			this.store = store;
			this.client = client;
			this.onConfirmed = onConfirmed;
		}
		load() {
			if (this.#disposed) {
				return Promise.resolve();
			}
			if (this.#pendingRead) {
				return this.#pendingRead;
			}
			const generation = this.#generation;
			this.store.setLoading(true);
			this.store.setError(null);
			this.#pendingRead = this.client.fetchPageData().then(page => {
				if (this.#disposed) {
					return;
				}
				if (generation !== this.#generation || this.#mutationCount > 0) {
					this.#recover = true;
					return;
				}
				this.store.replacePage(page);
				this.onConfirmed(page);
			}).catch(() => {
				if (!this.#disposed && generation === this.#generation) {
					this.store.setError('LOAD_ERROR');
				}
			}).then(async () => {
				this.#pendingRead = null;
				if (!this.#disposed) {
					this.store.setLoading(false);
					if (this.#recover && this.#mutationCount === 0) {
						this.#recover = false;
						await this.load();
					}
				}
			});
			return this.#pendingRead;
		}
		async handleUpdate(payload) {
			if (this.#disposed) {
				return;
			}
			if (!this.store.page && this.#pendingRead) {
				await this.#pendingRead;
			}
			if (this.#disposed) {
				return;
			}
			if (tryApplyStepUpdate(payload, this.store)) {
				this.#generation++;
				this.#pointGeneration++;
				this.confirm();
				return;
			}
			if (this.#pendingRead) {
				this.#generation++;
				this.#recover = true;
			}
			await this.load();
		}
		async joinChat() {
			if (this.#disposed) {
				return null;
			}
			try {
				const {
					chatId
				} = await this.client.joinChat();
				if (this.#disposed) {
					return null;
				}
				this.store.setError(null);
				return chatId;
			} catch (error) {
				if (!this.#disposed) {
					this.store.setError('ACTION_ERROR');
				}
				throw error;
			}
		}
		runMutation(request, apply, isCompatibleWithPoints = () => false) {
			this.#mutationCount++;
			const operation = this.#mutations.then(async () => {
				if (this.#disposed) {
					return;
				}
				const generation = this.#generation;
				const pointGeneration = this.#pointGeneration;
				const value = await request();
				if (this.#disposed) {
					return;
				}
				const compatibleOverlap = this.#generation - generation === this.#pointGeneration - pointGeneration && isCompatibleWithPoints(value);
				if (generation !== this.#generation && !compatibleOverlap || !apply(value)) {
					this.#recover = true;
				} else {
					this.#generation++;
					this.store.setError(null);
					this.confirm();
				}
			}).catch(error => {
				if (!this.#disposed) {
					this.store.setError('ACTION_ERROR');
				}
				throw error;
			}).finally(async () => {
				this.#mutationCount--;
				if (this.#recover && this.#mutationCount === 0 && !this.#disposed) {
					this.#recover = false;
					await this.load();
				}
			});
			this.#mutations = operation.catch(() => {});
			return operation;
		}
		destroy() {
			this.#disposed = true;
			this.#generation++;
			this.#recover = false;
			this.store.clear();
		}
		confirm() {
			if (this.store.page) {
				this.onConfirmed(this.store.page);
			}
		}
	}

	async function updateResponsible(moduleId, sectionCode, responsibleId, responsible, lifecycle, mutation) {
		await lifecycle.runMutation(mutation, assignment => {
			const expectedId = responsibleId;
			if (assignment.responsibleId !== expectedId || expectedId !== null && responsible?.id !== expectedId) {
				return false;
			}
			const updatedResponsible = responsible && assignment.responsibleStatus ? {
				...responsible,
				status: assignment.responsibleStatus
			} : responsible;
			return lifecycle.store.applyAssignment(assignment, moduleId, sectionCode, updatedResponsible);
		}, assignment => {
			const section = lifecycle.store.sections.find(item => item.moduleId === moduleId && item.code === sectionCode);
			return section !== undefined && section.subsections.every(subsection => subsection.steps.every(step => step.status === 'not_started' || assignment.steps[step.code] === step.status));
		});
	}
	class AssignResponsible {
		static async execute(moduleId, sectionCode, responsibleId, responsible = null, lifecycle = new LoadPage(useImplementationSectionStore())) {
			await updateResponsible(moduleId, sectionCode, responsibleId, responsible, lifecycle, () => lifecycle.client.assignResponsible({
				moduleId,
				sectionCode,
				responsibleId
			}));
		}
	}
	class RemoveResponsible {
		static async execute(moduleId, sectionCode, lifecycle = new LoadPage(useImplementationSectionStore())) {
			await updateResponsible(moduleId, sectionCode, null, null, lifecycle, () => lifecycle.client.removeResponsible({
				moduleId,
				sectionCode
			}));
		}
	}

	const mapSelectedResponsible = item => ({
		id: Number(item.getId()),
		name: item.getTitle(),
		avatar: item.getAvatar(),
		position: item.getCustomData().get('position') ?? '',
		status: item.getEntityType() || 'user'
	});

	const RESPONSIBLE_ACTIONS_MENU_ID = 'intranet-implementation-section-responsible-actions';
	const responsibleSelectors = new WeakMap();
	const unmountedComponents = new WeakSet();
	const ResponsibleCard = {
		name: 'IntranetImplementationSectionResponsibleCard',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		props: {
			section: {
				type: Object,
				required: true
			},
			responsibles: {
				type: Array,
				default: () => []
			},
			chatId: {
				type: Number,
				default: null
			},
			assignResponsible: {
				type: Function,
				default: AssignResponsible.execute
			},
			removeResponsible: {
				type: Function,
				default: RemoveResponsible.execute
			},
			joinChat: {
				type: Function,
				required: true
			},
			currentUserId: {
				type: Number,
				default: 0
			},
			canManage: {
				type: Boolean,
				default: false
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isSaving: false,
				isActionsMenuOpen: false,
				isOpeningChat: false
			};
		},
		setup() {
			return {
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			responsibleUsers() {
				const responsible = this.section.responsible;
				return responsible ? [responsible] : [];
			},
			canChangeResponsible() {
				return this.canManage;
			}
		},
		beforeUnmount() {
			unmountedComponents.add(this);
			const selector = responsibleSelectors.get(this);
			responsibleSelectors.delete(this);
			selector?.destroy();
		},
		methods: {
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			getResponsibleStatusText(responsible) {
				const statusMessages = {
					employee: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_EMPLOYEE',
					integrator: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_INTEGRATOR',
					admin: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_ADMIN',
					external: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_EXTERNAL',
					user: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_USER'
				};
				return this.getMessage(statusMessages[responsible.status] ?? 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_USER');
			},
			openProfile(responsible) {
				if (this.isReadOnly) {
					return;
				}
				const siteDir = main_core.Loc.getMessage('SITE_DIR') ?? '/';
				main_sidepanel.SidePanel.Instance.open(`${siteDir}company/personal/user/${responsible.id}/`);
			},
			async openSelector(targetNode) {
				if (this.isReadOnly) {
					return;
				}
				const openedSelector = responsibleSelectors.get(this);
				if (openedSelector) {
					openedSelector.hide();
					return;
				}
				const {
					Dialog
				} = await main_core.Runtime.loadExtension('ui.entity-selector');
				if (unmountedComponents.has(this) || responsibleSelectors.has(this)) {
					return;
				}
				const targetContainer = targetNode.closest('.side-panel-content-container');
				const dialog = new Dialog({
					targetNode,
					dropdownMode: true,
					enableSearch: true,
					compactView: true,
					width: 360,
					height: 260,
					multiple: false,
					cacheable: false,
					popupOptions: targetContainer ? {
						targetContainer
					} : {},
					preselectedItems: this.responsibleUsers.map(user => ['user', user.id]),
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true,
							emailUsers: false
						},
						filters: [{
							id: 'intranet.implementationSectionResponsibleFilter'
						}]
					}],
					events: {
						onHide: () => responsibleSelectors.delete(this),
						onDestroy: () => responsibleSelectors.delete(this),
						'Item:onSelect': event => {
							const item = event.getData().item;
							if (item.getEntityId() !== 'user') {
								return;
							}
							const responsible = mapSelectedResponsible(item);
							void this.save(dialog, responsible.id, responsible);
						}
					}
				});
				responsibleSelectors.set(this, dialog);
				dialog.show();
			},
			async save(dialog, responsibleId, responsible = null) {
				if (this.isReadOnly) {
					return;
				}
				this.isSaving = true;
				try {
					await this.assignResponsible(this.section.moduleId, this.section.code, responsibleId, responsible);
					if (responsibleSelectors.get(this) === dialog) {
						dialog.hide();
					}
				} catch (error) {
					console.error('[ImplementationSection] responsible assignment failed', {
						source: 'card',
						sectionCode: this.section.code,
						error
					});
				} finally {
					this.isSaving = false;
				}
			},
			openActionsMenu(targetNode) {
				if (this.isReadOnly) {
					return;
				}
				main_popup.MenuManager.show({
					id: RESPONSIBLE_ACTIONS_MENU_ID,
					bindElement: targetNode,
					cacheable: false,
					events: {
						onShow: () => {
							this.isActionsMenuOpen = true;
						},
						onClose: () => {
							this.isActionsMenuOpen = false;
						}
					},
					items: [{
						text: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHANGE'),
						dataset: {
							testid: `razdel-vnedreniya-section-${this.section.code}-responsible-change`
						},
						onclick: () => {
							main_popup.MenuManager.getMenuById(RESPONSIBLE_ACTIONS_MENU_ID)?.close();
							this.openSelector(targetNode);
						}
					}, {
						text: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_REMOVE'),
						dataset: {
							testid: `razdel-vnedreniya-section-${this.section.code}-responsible-remove`
						},
						onclick: () => {
							void this.onRemoveResponsible(main_popup.MenuManager.getMenuById(RESPONSIBLE_ACTIONS_MENU_ID));
						}
					}]
				});
			},
			async onRemoveResponsible(menu) {
				if (this.isReadOnly) {
					return;
				}
				menu?.close();
				this.isSaving = true;
				try {
					await this.removeResponsible(this.section.moduleId, this.section.code);
				} catch (error) {
					console.error('[ImplementationSection] responsible removal failed', {
						source: 'card',
						sectionCode: this.section.code,
						error
					});
				} finally {
					this.isSaving = false;
				}
			},
			async openChat() {
				if (this.isReadOnly || this.isOpeningChat) {
					return;
				}
				if (!Number.isSafeInteger(this.chatId) || this.chatId <= 0) {
					return;
				}
				this.isOpeningChat = true;
				try {
					const chatId = this.canManage ? await this.joinChat() : this.chatId;
					if (this.isReadOnly || unmountedComponents.has(this) || chatId === null || !Number.isSafeInteger(chatId) || chatId <= 0) {
						return;
					}
					globalThis.BX?.Messenger?.Public?.openChat(`chat${chatId}`);
				} catch (error) {
					console.error('[ImplementationSection] chat opening failed', error);
				} finally {
					this.isOpeningChat = false;
				}
			},
			shouldShowImplementationSectionChat(responsible) {
				return this.chatId > 0 && responsible.id !== this.currentUserId;
			}
		},
		template: `
		<section
			class="intranet-implementation-section-responsible"
			:class="{ '--assigned': responsibleUsers.length > 0 }"
			:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible'"
		>
			<div
				v-for="responsible in responsibleUsers"
				:key="responsible.id"
				class="intranet-implementation-section-responsible__details"
			>
				<Chip
					class="intranet-implementation-section-responsible__status"
					:design="ChipDesign.FilledSuccess"
					:size="ChipSize.Xs"
					:text="getResponsibleStatusText(responsible)"
				/>
				<div class="intranet-implementation-section-responsible__details-main">
					<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
						<img
							v-if="responsible.avatar"
							class="intranet-implementation-section-responsible__avatar-image"
							:src="responsible.avatar"
							alt=""
						>
						<BIcon v-else :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-responsible__copy">
						<span class="intranet-implementation-section-responsible__title">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
							<button
								class="intranet-implementation-section-responsible__hint"
								type="button"
								:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
							>
								<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
							</button>
						</span>
						<button
							v-if="canChangeResponsible"
							class="intranet-implementation-section-responsible__action"
							type="button"
							:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-profile'"
							@click="openProfile(responsible)"
						>
							{{ responsible.name }}
						</button>
						<span v-else class="intranet-implementation-section-responsible__action">
							{{ responsible.name }}
						</span>
						<Text2Xs
							v-if="responsible.position"
							class="intranet-implementation-section-responsible__position"
							tag="div"
						>
							{{ responsible.position }}
						</Text2Xs>
					</span>
				</div>
				<button
					v-if="shouldShowImplementationSectionChat(responsible)"
					class="intranet-implementation-section-responsible__icon-button"
					type="button"
					:disabled="isOpeningChat"
					:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHAT')"
					:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-chat'"
					@click="openChat"
				>
					<BIcon :name="Outline.CHATS" :size="24" color="var(--ui-color-base-3)" />
				</button>
				<div class="intranet-implementation-section-responsible__actions">
					<button
						v-if="canChangeResponsible"
						class="intranet-implementation-section-responsible__icon-button intranet-implementation-section-responsible__icon-button--more"
						type="button"
						:disabled="isSaving"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_ACTIONS')"
						aria-haspopup="menu"
						:aria-expanded="isActionsMenuOpen"
						:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-actions-btn'"
						@click="openActionsMenu($event.currentTarget)"
					>
						<BIcon
							class="intranet-implementation-section-responsible__more-icon"
							:name="Outline.MORE_VERTICAL_M"
							:size="24"
							color="var(--ui-color-base-3)"
						/>
					</button>
				</div>
			</div>
			<button
				v-if="responsibleUsers.length === 0 && canChangeResponsible"
				class="intranet-implementation-section-responsible__selector"
				type="button"
				:disabled="isSaving"
				:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-selector'"
				@click="openSelector($refs.responsibleSelector)"
				ref="responsibleSelector"
			>
				<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
					<BIcon :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
				</span>
				<span class="intranet-implementation-section-responsible__copy">
					<span class="intranet-implementation-section-responsible__title">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
						<button
							class="intranet-implementation-section-responsible__hint"
							type="button"
							:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
						>
							<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
						</button>
					</span>
					<span class="intranet-implementation-section-responsible__action">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SELECT') }}
					</span>
				</span>
				</button>
			<div v-if="responsibleUsers.length === 0 && !canChangeResponsible" class="intranet-implementation-section-responsible__selector --read-only">
					<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
						<BIcon :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-responsible__copy">
						<span class="intranet-implementation-section-responsible__title">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
							<button
								class="intranet-implementation-section-responsible__hint"
								type="button"
								:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
							>
								<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
							</button>
						</span>
						<span class="intranet-implementation-section-responsible__action">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_EMPTY') }}
						</span>
				</span>
			</div>
			<button
				v-if="chatId > 0 && responsibleUsers.length === 0"
				class="intranet-implementation-section-responsible__icon-button"
				type="button"
				:disabled="isOpeningChat"
				:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHAT')"
				:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-chat'"
				@click="openChat"
			>
				<BIcon :name="Outline.CHATS" :size="24" color="var(--ui-color-base-3)" />
			</button>
		</section>
	`
	};

	const CONNECTOR_SOURCE_X = 54;
	const SUBSECTION_BODY_PADDING_LEFT = 22;
	const SUBSECTION_CONNECTOR_LEFT_OFFSET = CONNECTOR_SOURCE_X - SUBSECTION_BODY_PADDING_LEFT + 0.5;
	const CONNECTOR_BRANCH_Y = 30;
	const CONNECTOR_CORNER_RADIUS = 8;
	const getSubsectionConnectorPaths = targets => {
		if (targets.length === 0) {
			return [];
		}
		const targetsByX = new Map();
		targets.forEach(({
			x,
			top
		}) => {
			targetsByX.set(x, Math.max(targetsByX.get(x) ?? 0, top));
		});
		const targetXs = [...targetsByX.keys()].sort((first, second) => first - second);
		const horizontalStart = Math.min(CONNECTOR_SOURCE_X, ...targetXs);
		const branches = targetXs.map((x, index) => {
			const top = targetsByX.get(x) ?? CONNECTOR_BRANCH_Y;
			if (index === 0) {
				return {
					startX: x,
					path: `M ${x} ${CONNECTOR_BRANCH_Y} V ${top}`
				};
			}
			const cornerRadius = Math.min(CONNECTOR_CORNER_RADIUS, top - CONNECTOR_BRANCH_Y);
			if (cornerRadius <= 0) {
				return {
					startX: x,
					path: `M ${x} ${CONNECTOR_BRANCH_Y} V ${top}`
				};
			}
			const startX = x - cornerRadius;
			return {
				startX,
				path: `M ${startX} ${CONNECTOR_BRANCH_Y}` + ` Q ${x} ${CONNECTOR_BRANCH_Y} ${x} ${CONNECTOR_BRANCH_Y + cornerRadius}` + ` V ${top}`
			};
		});
		const horizontalEnd = Math.max(CONNECTOR_SOURCE_X, ...branches.map(({
			startX
		}) => startX));
		return [`M ${horizontalStart} ${CONNECTOR_BRANCH_Y} H ${horizontalEnd}` + ` ${branches.map(({
		path
	}) => path).join(' ')}`];
	};
	const SectionCard = {
		name: 'IntranetImplementationSectionCard',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			ResponsibleCard,
			SubsectionCard,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			Button: ui_vue3_components_button.Button
		},
		props: {
			section: {
				type: Object,
				required: true
			},
			canManage: {
				type: Boolean,
				default: false
			},
			responsibles: {
				type: Array,
				default: () => []
			},
			chatId: {
				type: Number,
				default: null
			},
			assignResponsible: {
				type: Function,
				required: true
			},
			removeResponsible: {
				type: Function,
				required: true
			},
			joinChat: {
				type: Function,
				required: true
			},
			currentUserId: {
				type: Number,
				default: 0
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				subsectionConnectorPaths: [],
				subsectionConnectorViewBox: '0 0 0 0',
				subsectionConnectorResizeObserver: null
			};
		},
		computed: {
			completedText() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SECTION_COMPLETED', {
					'#COMPLETED#': intranet_implementationSection_format.formatCount(this.completedSubsections)
				}) ?? '';
			},
			completedSubsections() {
				return this.section.subsections.filter(subsection => {
					if (subsection.disabled) {
						return false;
					}
					const availableSteps = subsection.steps.filter(step => !step.disabled && step.status !== 'disabled');
					return availableSteps.length > 0 && availableSteps.every(step => step.status === 'done');
				}).length;
			},
			progressAriaText() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SECTION_PROGRESS_ARIA', {
					'#TITLE#': this.title,
					'#PERCENT#': this.formattedPercent
				}) ?? '';
			},
			responsibleSelectorAriaLabel() {
				return main_core.Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SELECT') ?? '';
			},
			progressPercent() {
				return Math.max(0, Math.min(100, this.section.progress.percent));
			},
			formattedPercent() {
				return intranet_implementationSection_format.formatPercent(this.section.progress.percent);
			},
			title() {
				return this.section.title;
			}
		},
		mounted() {
			this.observeSubsectionConnectorLayout();
		},
		beforeUnmount() {
			this.subsectionConnectorResizeObserver?.disconnect();
		},
		methods: {
			updateSubsectionConnectorPaths() {
				const body = this.$refs.subsectionBody;
				const cards = this.$refs.subsectionCards;
				if (!(body instanceof HTMLElement) || !Array.isArray(cards)) {
					return;
				}
				const bodyRect = body.getBoundingClientRect();
				this.subsectionConnectorPaths = getSubsectionConnectorPaths(cards.map(card => {
					const cardRect = card.getBoundingClientRect();
					return {
						x: cardRect.left - bodyRect.left + SUBSECTION_CONNECTOR_LEFT_OFFSET,
						top: Math.round(cardRect.top - bodyRect.top)
					};
				}));
				this.subsectionConnectorViewBox = `0 0 ${body.clientWidth} ${body.scrollHeight}`;
			},
			observeSubsectionConnectorLayout() {
				const body = this.$refs.subsectionBody;
				if (!(body instanceof HTMLElement)) {
					return;
				}
				this.subsectionConnectorResizeObserver = new ResizeObserver(() => {
					this.updateSubsectionConnectorPaths();
				});
				this.subsectionConnectorResizeObserver.observe(body);
				this.updateSubsectionConnectorPaths();
			},
			openResponsibleSelector() {
				if (!this.canManage) {
					return;
				}
				if (this.isReadOnly) {
					return;
				}
				const responsibleSelector = this.$refs.responsibleSelector;
				if (!(responsibleSelector instanceof HTMLElement)) {
					return;
				}
				this.$refs.responsibleCard.openSelector(responsibleSelector);
			}
		},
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
	`
	};

	class SavePathChoice {
		static async execute(path, lifecycle = new LoadPage(useImplementationSectionStore())) {
			if (path !== 'self' && path !== 'integrator') {
				return;
			}
			await lifecycle.runMutation(() => lifecycle.client.selectSetupPath(path), () => {
				if (!lifecycle.store.page) {
					return false;
				}
				lifecycle.store.$patch({
					page: {
						header: {
							setupPath: path
						}
					}
				});
				return true;
			}, () => true);
		}
	}

	const ChoosePathDialog = {
		name: 'IntranetImplementationSectionChoosePathDialog',
		props: {
			savePath: {
				type: Function,
				default: SavePathChoice.execute
			}
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			Button: ui_vue3_components_button.Button
		},
		directives: {
			focusTrap: ui_a11y.FocusTrapDirective
		},
		emits: ['close', 'openPartnerOrderForm'],
		mounted() {
			main_core.Event.bind(window, 'keydown', this.handleEscape);
		},
		beforeUnmount() {
			main_core.Event.unbind(window, 'keydown', this.handleEscape);
		},
		data() {
			return {
				savingPath: null,
				errorCode: null
			};
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		methods: {
			handleClose(event) {
				event.stopPropagation();
				this.$emit('close');
			},
			handleEscape(event) {
				if (event.key === 'Escape') {
					this.$emit('close');
				}
			},
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			isPathSaving(path) {
				return this.savingPath === path;
			},
			async selectPath(path) {
				if (this.savingPath !== null || !['self', 'integrator'].includes(path)) {
					return;
				}
				this.savingPath = path;
				this.errorCode = null;
				try {
					const savePath = main_core.Type.isFunction(this.savePath) ? this.savePath : SavePathChoice.execute;
					await savePath(path);
					if (path === 'integrator') {
						this.$emit('openPartnerOrderForm');
					}
					this.$emit('close');
				} catch {
					this.errorCode = 'LOAD_ERROR';
				} finally {
					if (this.isPathSaving(path)) {
						this.savingPath = null;
					}
				}
			}
		},
		template: `
		<div
			class="intranet-implementation-section-path-dialog"
			v-focus-trap="{
				active: true,
				options: {
					initialFocus: 'first-tabbable',
					looped: true,
					restoreFocus: true,
				},
			}"
			role="dialog"
			aria-modal="true"
			:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_TITLE')"
			data-testid="razdel-vnedreniya-path-dialog"
			@click.self="handleClose"
		>
			<div class="intranet-implementation-section-path-dialog__panel --ui-context-content-light">
				<TextSm v-if="errorCode" tag="div" role="alert" aria-live="assertive">
					{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_ACTION_ERROR') }}
				</TextSm>
				<button
					class="intranet-implementation-section-path-dialog__close"
					type="button"
					:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_CLOSE')"
					data-testid="razdel-vnedreniya-path-dialog-close"
					@click="handleClose"
				></button>
				<div class="intranet-implementation-section-path-dialog__hero">
					<div class="intranet-implementation-section-path-dialog__company-card">
						<div class="intranet-implementation-section-path-dialog__company-avatar" aria-hidden="true"></div>
						<div class="intranet-implementation-section-path-dialog__company-copy">
						<HeadlineMd class="intranet-implementation-section-path-dialog__company-title" tag="h1" wrap="break-words">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_TITLE') }}
						</HeadlineMd>
						<TextSm
							class="intranet-implementation-section-path-dialog__subtitle intranet-implementation-section-path-dialog__company-description"
							tag="div"
							wrap="break-words"
						>
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_SUBTITLE') }}
						</TextSm>
						</div>
					</div>
				</div>
				<div class="intranet-implementation-section-path-dialog__choice-area">
					<div class="intranet-implementation-section-path-dialog__options">
						<button
							class="intranet-implementation-section-path-dialog__option"
							type="button"
							:disabled="savingPath !== null"
							data-testid="razdel-vnedreniya-path-self"
							@click="selectPath('self')"
						>
							<span class="intranet-implementation-section-path-dialog__option-head" data-testid="razdel-vnedreniya-dialog-option-1-head">
								<span class="intranet-implementation-section-path-dialog__option-avatar --self" aria-hidden="true">
									<BIcon :name="Outline.PERSON" :size="24" color="var(--ui-color-accent-main-primary)" />
								</span>
								<span class="intranet-implementation-section-path-dialog__option-copy">
									<TextSm tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_TITLE') }}</TextSm>
									<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_DESCRIPTION') }}</TextXs>
								</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__divider"></span>
							<span class="intranet-implementation-section-path-dialog__checklist">
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_1') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_2') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_3') }}</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__option-action">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_ACTION') }}</span>
						</button>
						<button
							class="intranet-implementation-section-path-dialog__option --integrator"
							type="button"
							:disabled="savingPath !== null"
							data-testid="razdel-vnedreniya-path-integrator"
							@click="selectPath('integrator')"
						>
							<span class="intranet-implementation-section-path-dialog__option-head" data-testid="razdel-vnedreniya-dialog-option-0-head">
								<span class="intranet-implementation-section-path-dialog__option-avatar --integrator" aria-hidden="true">
									<BIcon :name="Outline.COMPANY" :size="24" color="var(--ui-color-accent-main-success)" />
								</span>
								<span class="intranet-implementation-section-path-dialog__option-copy">
									<TextSm tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_TITLE') }}</TextSm>
									<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_DESCRIPTION') }}</TextXs>
								</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__divider"></span>
							<span class="intranet-implementation-section-path-dialog__checklist">
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_1') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_2') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_3') }}</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__option-action --integrator">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_ACTION') }}
								<div class="ui-icon-set --arrow-right" aria-hidden="true"></div>
							</span>
						</button>
					</div>
				</div>
				<div class="intranet-implementation-section-path-dialog__consultation">
					<span class="intranet-implementation-section-path-dialog__consultation-icon" aria-hidden="true">
						<BIcon :name="Outline.QUESTION" :size="20" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-path-dialog__consultation-copy">
						<TextSm class="intranet-implementation-section-path-dialog__consultation-title" tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_CONSULTATION_TITLE') }}</TextSm>
						<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_CONSULTATION_DESCRIPTION') }}</TextXs>
					</span>
					<Button
						:text="getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_CONSULTATION')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.LINK"
						:disabled="savingPath !== null"
						:dataset="{ testid: 'razdel-vnedreniya-path-consultation' }"
						@click="selectPath('integrator')"
					/>
				</div>
			</div>
		</div>
	`
	};

	const OnboardingPopupWindow = main_popup.Popup;
	const userOptions = main_core.Reflection.getClass('BX.userOptions');
	const OnboardingTour = {
		name: 'IntranetImplementationSectionOnboardingTour',
		props: {
			currentUserName: {
				type: String,
				default: ''
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['completed'],
		components: {
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextSm: ui_system_typography_vue.TextSm,
			Button: ui_vue3_components_button.Button
		},
		data() {
			return {
				currentStep: 0,
				isCompleting: false,
				popup: null,
				rootElement: null,
				sliderContainer: null,
				steps: [{
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_DESCRIPTION',
					side: 'top',
					align: 'center'
				}, {
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_2_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_2_DESCRIPTION',
					side: 'top',
					align: 'end'
				}, {
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_3_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_3_DESCRIPTION',
					side: 'bottom',
					align: 'center'
				}, {
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_4_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_4_DESCRIPTION',
					side: 'left',
					align: 'center'
				}]
			};
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			activeStep() {
				return this.steps[this.currentStep];
			},
			isFirstStep() {
				return this.currentStep === 0;
			},
			isLastStep() {
				return this.currentStep === this.steps.length - 1;
			}
		},
		mounted() {
			this.rootElement = this.$refs.content.closest('.intranet-implementation-section');
			this.sliderContainer = this.rootElement?.closest('.side-panel-content-container') ?? null;
			void this.createPopup();
		},
		beforeUnmount() {
			this.popup?.destroy();
			this.popup = null;
		},
		methods: {
			getStepTitle(step) {
				if ((step ?? this.currentStep) !== 0) {
					return this.getMessage(this.steps[step ?? this.currentStep].titleCode);
				}
				const name = this.currentUserName.trim();
				return name ? this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE', {
					'#NAME#': name
				}) : this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE_FALLBACK');
			},
			getNavigationSteps() {
				const slots = [null, null, null];
				const activeSlot = this.currentStep === 0 ? 0 : this.isLastStep ? 2 : 1;
				slots[activeSlot] = this.currentStep + 1;
				return slots;
			},
			getStepPosition(step) {
				const {
					side,
					align
				} = this.steps[step ?? this.currentStep];
				return {
					side,
					align
				};
			},
			getPopupBindOptions() {
				return {
					forceBindPosition: true,
					position: this.getStepPosition().side === 'top' ? 'top' : 'bottom'
				};
			},
			getPopupAnglePosition() {
				const side = this.getStepPosition().side;
				if (side === 'top') {
					return 'bottom';
				}
				if (side === 'bottom') {
					return 'top';
				}
				return side === 'left' ? 'right' : 'left';
			},
			setPopupPosition(event) {
				const position = event;
				const target = this.getTargetElement();
				if (!target || !this.popup) {
					return;
				}
				const targetPosition = this.popup.bindElementPos;
				if (!targetPosition) {
					return;
				}
				const popupContainer = this.popup.getPopupContainer();
				const {
					side,
					align
				} = this.getStepPosition();
				const popupWidth = popupContainer.offsetWidth;
				const popupHeight = popupContainer.offsetHeight;
				if (side === 'right') {
					position.left = targetPosition.right;
					position.top = targetPosition.top + (targetPosition.height - popupHeight) / 2;
					return;
				}
				if (side === 'left') {
					position.left = targetPosition.left - popupWidth;
					position.top = targetPosition.top + (targetPosition.height - popupHeight) / 2;
					return;
				}
				position.left = align === 'center' ? targetPosition.left + (targetPosition.width - popupWidth) / 2 : targetPosition.right - popupWidth;
			},
			getTargetSelector(step) {
				const targetStep = step ?? this.currentStep;
				return ['.intranet-implementation-section-hero__path', '.intranet-implementation-section-hero__track', '.intranet-implementation-section-section-card', '.intranet-implementation-section-responsible__selector, .intranet-implementation-section-responsible__details'][targetStep];
			},
			getTargetElement(step) {
				return this.rootElement?.querySelector(this.getTargetSelector(step)) ?? this.rootElement?.querySelector('.intranet-implementation-section-section-card') ?? null;
			},
			getTargetContainer() {
				return this.sliderContainer;
			},
			async createPopup() {
				await this.$nextTick();
				const target = this.getTargetElement();
				const targetContainer = this.getTargetContainer();
				const content = this.$refs.content;
				if (!target || !targetContainer || !content) {
					return;
				}
				this.popup = ui_vue3.markRaw(new OnboardingPopupWindow({
					bindElement: target,
					bindOptions: this.getPopupBindOptions(),
					angle: true,
					targetContainer,
					content,
					className: 'intranet-implementation-section-onboarding-popup',
					width: 368,
					padding: 0,
					contentPadding: 0,
					borderRadius: '16px',
					background: '#0056bf',
					contentBackground: '#0056bf',
					closeIcon: false,
					closeByEsc: true,
					autoHide: false,
					focusTrap: {
						initialFocus: 'first-tabbable',
						looped: true,
						restoreFocus: true
					},
					ariaLabel: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_TITLE'),
					role: 'dialog',
					events: {
						onBeforeAdjustPosition: event => this.setPopupPosition(event),
						onClose: () => {
							if (!this.isCompleting) {
								void this.complete();
							}
						}
					}
				}));
				this.popup.setAngle({
					offset: 0,
					position: this.getPopupAnglePosition()
				});
				this.popup.show();
			},
			async showStep(step) {
				if (step < 0 || step >= this.steps.length) {
					return;
				}
				const target = this.getTargetElement(step);
				if (!target) {
					return;
				}
				this.currentStep = step;
				await this.$nextTick();
				if (!this.popup) {
					await this.createPopup();
					return;
				}
				this.popup.setBindElement(target);
				this.popup.setAngle({
					offset: 0,
					position: this.getPopupAnglePosition()
				});
				this.popup.adjustPosition(this.getPopupBindOptions());
			},
			getMessage(code, replacements = {}) {
				return main_core.Loc.getMessage(code, replacements) ?? '';
			},
			previous() {
				if (!this.isFirstStep) {
					void this.showStep(this.currentStep - 1);
				}
			},
			next() {
				if (this.isLastStep) {
					void this.complete();
					return;
				}
				void this.showStep(this.currentStep + 1);
			},
			complete() {
				if (this.isCompleting) {
					return;
				}
				this.isCompleting = true;
				if (this.isReadOnly) {
					this.popup?.close();
					this.isCompleting = false;
					return;
				}
				userOptions.save('spotlight', 'view_date_intranet-implementation-section-onboarding', null, String(Math.floor(Date.now() / 1000)));
				userOptions.send(null);
				this.popup?.close();
				this.$emit('completed');
				this.isCompleting = false;
			}
		},
		template: `
		<section
			ref="content"
			class="intranet-implementation-section-onboarding --ui-context-content-light"
			data-testid="razdel-vnedreniya-onboarding"
		>
			<button
				class="intranet-implementation-section-onboarding__close"
				type="button"
				:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_CLOSE')"
				data-testid="razdel-vnedreniya-onboarding-close"
				@click="complete"
			></button>
			<HeadlineSm class="intranet-implementation-section-onboarding__title" tag="h2" wrap="break-words">
				{{ getStepTitle() }}
			</HeadlineSm>
			<TextSm
				class="intranet-implementation-section-onboarding__description"
				tag="div"
				wrap="break-words"
			>
				{{ getMessage(activeStep.descriptionCode) }}
			</TextSm>
			<div class="intranet-implementation-section-onboarding__footer">
				<div class="intranet-implementation-section-onboarding__navigation">
					<button
						class="intranet-implementation-section-onboarding__previous"
						type="button"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_PREVIOUS')"
						:disabled="isFirstStep"
						data-testid="razdel-vnedreniya-onboarding-previous-btn"
						@click="previous"
					></button>
					<span
						v-for="(step, index) in getNavigationSteps()"
						:key="index"
						:class="step ? 'intranet-implementation-section-onboarding__step-number' : 'intranet-implementation-section-onboarding__step-dot'"
						aria-hidden="true"
					>{{ step }}</span>
					<button
						class="intranet-implementation-section-onboarding__next"
						type="button"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_FORWARD')"
						:disabled="isLastStep"
						data-testid="razdel-vnedreniya-onboarding-forward-btn"
						@click="next"
					></button>
				</div>
				<Button
					:text="isLastStep ? getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_DONE') : getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_NEXT')"
					:size="ButtonSize.MEDIUM"
					:style="isLastStep ? AirButtonStyle.FILLED_SUCCESS : AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'razdel-vnedreniya-onboarding-next' }"
					@click="next"
				/>
			</div>
		</section>
	`
	};

	const responsiblePopups = new WeakMap();
	const ImplementationSectionPage = {
		name: 'IntranetImplementationSectionPage',
		components: {
			Hero,
			SectionCard,
			ChoosePathDialog,
			LoadingSkeleton,
			OnboardingTour,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			store: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isPathDialogShown: false
			};
		},
		computed: {
			page() {
				return this.store.page;
			},
			hero() {
				if (!this.page) {
					return null;
				}
				return {
					progress: {
						...this.page.overallProgress,
						percent: this.page.header.progress
					},
					selectedPath: this.page.header.setupPath,
					integrator: this.page.header.integrator,
					responsibles: this.page.sections.flatMap(section => section.responsible ? [section.responsible] : [])
				};
			}
		},
		beforeUnmount() {
			responsiblePopups.get(this)?.destroy();
		},
		methods: {
			openPathDialog() {
				if (!this.isReadOnly && this.store.canManage) {
					this.isPathDialogShown = true;
				}
			},
			openResponsibleSelection(target) {
				if (this.isReadOnly || !this.store.canManage || !(target instanceof HTMLElement)) {
					return;
				}
				responsiblePopups.get(this)?.destroy();
				const content = document.createElement('div');
				const popup = new main_popup.Popup({
					bindElement: target,
					targetContainer: target.closest('.side-panel-content-container') ?? undefined,
					titleBar: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SUBSECTION_TITLE'),
					ariaLabel: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SUBSECTION_TITLE'),
					role: 'dialog',
					content,
					className: 'intranet-implementation-section-responsible-popup-window',
					padding: 0,
					contentColor: 'var(--ui-color-bg-content-primary)',
					borderRadius: 'var(--ui-border-radius-2xl)',
					contentBorderRadius: 'var(--ui-border-radius-2xl)',
					width: 360,
					angle: true,
					closeIcon: true,
					autoHide: true,
					closeByEsc: true,
					events: {
						onClose: () => popup.destroy(),
						onDestroy: () => {
							ui_vue3.render(null, content);
							responsiblePopups.delete(this);
						}
					}
				});
				ui_vue3.render(ui_vue3.h('div', {
					class: 'intranet-implementation-section-responsible-popup',
					'data-testid': 'razdel-vnedreniya-responsible-popup'
				}, this.page.sections.map(section => ui_vue3.h(ui_vue3_components_button.Button, {
					text: `${section.title} · ${section.progress.completed} / ${section.progress.total}`,
					style: ui_vue3_components_button.AirButtonStyle.OUTLINE,
					size: ui_vue3_components_button.ButtonSize.MEDIUM,
					class: 'intranet-implementation-section-responsible-popup__item',
					dataset: {
						testid: `razdel-vnedreniya-responsible-popup-section-${section.moduleId}-${section.code}`
					},
					onClick: () => {
						popup.close();
						const card = this.$refs.sectionCards?.find(item => item.section.moduleId === section.moduleId && item.section.code === section.code);
						card?.$refs.responsibleCard.openSelector(target);
					}
				}))), content);
				responsiblePopups.set(this, popup);
				popup.show();
			},
			openPartnerOrderForm() {
				if (this.isReadOnly) {
					return;
				}
				const bitrix = globalThis;
				bitrix.BX?.Intranet?.Bitrix24?.PartnerForm?.showIntegrationOrderForm?.({
					title: bitrix.BX?.message?.('BITRIX24_AIR_PARTNER_POPUP_TITLE') ?? this.getMessage('INTRANET_IMPLEMENTATION_SECTION_PARTNER_ORDER_TITLE'),
					source: 'intranet.bitrix24.partner-order-form'
				});
			},
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			}
		},
		template: `
		<div class="intranet-implementation-section-drawer">
			<div class="intranet-implementation-section" data-testid="razdel-vnedreniya-page">
				<LoadingSkeleton v-if="store.isLoading && !page" variant="list" />
				<div v-if="store.errorCode" class="intranet-implementation-section__message --error">
					<TextSm role="alert" aria-live="assertive" tag="div">
						{{ getMessage(store.errorCode === 'LOAD_ERROR'
							? 'INTRANET_IMPLEMENTATION_SECTION_LOAD_ERROR' : 'INTRANET_IMPLEMENTATION_SECTION_ACTION_ERROR') }}
					</TextSm>
					<UiButton
						v-if="!isReadOnly && store.errorCode === 'LOAD_ERROR'"
						:text="getMessage('JS_CORE_WINDOW_CONTINUE')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED"
						:dataset="{ testid: 'razdel-vnedreniya-retry' }"
						:disabled="store.isLoading"
						@click="actions.load"
					/>
				</div>
				<template v-if="page">
					<Hero
						:hero="hero"
						:is-loading="store.isLoading"
						:can-manage="!isReadOnly && page.permissions.canManage"
						:can-choose-path="!isReadOnly && page.permissions.canManage"
						@choose-path="openPathDialog"
						@choose-responsible="openResponsibleSelection"
						@open-partner-order-form="openPartnerOrderForm"
					/>
					<SectionCard
						v-for="section in page.sections"
						:key="section.moduleId + ':' + section.code"
						ref="sectionCards"
						:section="section"
						:chat-id="page.header.chatId"
						:current-user-id="page.currentUser.id"
						:can-manage="page.permissions.canManage"
						:is-read-only="isReadOnly"
						:assign-responsible="actions.assignResponsible"
						:remove-responsible="actions.removeResponsible"
						:join-chat="actions.joinChat"
					/>
					<TextSm v-if="page.sections.length === 0" tag="div">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_EMPTY') }}
					</TextSm>
					<ChoosePathDialog
						v-if="isPathDialogShown"
						:save-path="actions.savePath"
						@close="isPathDialogShown = false"
						@open-partner-order-form="openPartnerOrderForm"
					/>
					<OnboardingTour
						v-if="page.header.onboarding"
						:current-user-name="page.currentUser.name"
						:is-read-only="isReadOnly"
						@completed="page.header.onboarding = false"
					/>
				</template>
			</div>
		</div>
	`
	};

	class ImplementationSectionApplication {
		#app = null;
		#loader;
		#pull = null;
		constructor(container, client, createPull, options = {}) {
			if (!main_core.Type.isDomNode(container)) {
				throw new TypeError('Implementation section container is required.');
			}
			const pinia = ui_vue3_pinia.createPinia();
			const store = useImplementationSectionStore(pinia);
			this.#loader = new LoadPage(store, client, page => {
				main_core_events.EventEmitter.emit('BX.Intranet.ImplementationSection:stateChanged', {
					implementationSection: {
						isAvailable: true,
						progress: {
							...page.overallProgress
						}
					}
				});
			});
			const actions = {
				load: () => options.isReadOnly ? Promise.resolve() : this.#loader.load(),
				savePath: path => options.isReadOnly ? Promise.resolve() : SavePathChoice.execute(path, this.#loader),
				joinChat: () => options.isReadOnly ? Promise.resolve(null) : this.#loader.joinChat(),
				assignResponsible: (moduleId, code, responsibleId, responsible = null) => options.isReadOnly ? Promise.resolve() : AssignResponsible.execute(moduleId, code, responsibleId, responsible, this.#loader),
				removeResponsible: (moduleId, code) => options.isReadOnly ? Promise.resolve() : RemoveResponsible.execute(moduleId, code, this.#loader)
			};
			if (options.isReadOnly) {
				if (options.initialPage) {
					store.replacePage(options.initialPage);
				}
				store.setLoading(options.isLoading ?? false);
				store.setError(options.errorCode ?? null);
			}
			const app = ui_vue3.BitrixVue.createApp(ImplementationSectionPage, {
				store,
				actions,
				isReadOnly: options.isReadOnly === true
			});
			app['use'](pinia);
			app.mixin(ui_vue3_mixins_locMixin.locMixin);
			app.mount(container);
			this.#app = app;
			if (!options.isReadOnly) {
				void this.#loader.load();
				this.#pull = createPull(payload => this.#loader.handleUpdate(payload));
				this.#pull.subscribe();
			}
		}
		destroy() {
			this.#pull?.destroy();
			this.#pull = null;
			this.#loader.destroy();
			this.#app?.unmount();
			this.#app = null;
		}
	}

	class SectionUpdateHandler {
		execute;
		#pullClient;
		#unsubscribe = null;
		#disposed = false;
		#wasOffline = false;
		constructor(pullClient, execute) {
			this.execute = execute;
			this.#pullClient = pullClient === undefined ? this.#getPullClient() : pullClient;
		}
		subscribe() {
			if (this.#disposed || this.#unsubscribe) {
				return;
			}
			this.#unsubscribe = this.#pullClient?.subscribe({
				moduleId: 'intranet',
				command: 'onImplementationSectionStepUpdated',
				callback: this.#handleUpdate
			}) ?? null;
			main_core_events.EventEmitter.subscribe('onPullStatus', this.#handleStatus);
		}
		destroy() {
			this.#disposed = true;
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			main_core_events.EventEmitter.unsubscribe('onPullStatus', this.#handleStatus);
		}
		#handleUpdate = async payload => {
			if (!this.#disposed) {
				await this.execute(payload);
			}
		};
		#handleStatus = event => {
			const [status] = event.getData() ?? [];
			if (status === 'online') {
				if (this.#wasOffline) {
					this.#wasOffline = false;
					void this.#handleUpdate(null);
				}
			} else {
				this.#wasOffline = true;
			}
		};
		#getPullClient() {
			const pullClient = main_core.Reflection.getClass('BX.PULL');
			return main_core.Type.isFunction(pullClient?.subscribe) ? pullClient : null;
		}
	}

	class ImplementationSectionApp extends ImplementationSectionApplication {
		constructor(container, options = {}) {
			super(container, implementationSectionClient, execute => new SectionUpdateHandler(undefined, execute), options);
		}
		static mount(container, options = {}) {
			return new this(container, options);
		}
	}

	exports.ImplementationSectionApp = ImplementationSectionApp;
	exports.tryApplyStepUpdate = tryApplyStepUpdate;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Pinia, BX.Vue3.Mixins, BX.Main, BX.Vue3.Components, BX.UI.System.Menu, BX.UI.IconSet, window, BX.Intranet.ImplementationSection, BX.UI.System.Typography.Vue, BX.SidePanel, BX.UI.System.Chip.Vue, BX.UI.Accessibility);
//# sourceMappingURL=implementation-section.bundle.js.map
