/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_vue3, ui_designTokens, main_core, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_label, ui_system_label_vue, ui_system_typography_vue, ui_a11y) {
	'use strict';

	const VersionHistoryAccordion = ui_vue3.defineComponent({
		name: 'MarketVersionHistoryAccordion',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			Label: ui_system_label_vue.Label
		},
		props: {
			versions: {
				type: Array,
				default: () => []
			},
			installedVersion: {
				type: Number,
				default: null
			}
		},
		data() {
			return {
				isExpanded: true,
				listId: `market-version-history-list-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			title() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_TITLE') ?? '';
			},
			chevronIcon() {
				return this.isExpanded ? ui_iconSet_api_vue.Outline.CHEVRON_TOP_M : ui_iconSet_api_vue.Outline.CHEVRON_DOWN_M;
			},
			installedLabel() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_INSTALLED') ?? '';
			},
			updateLabel() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_IN_UPDATE') ?? '';
			},
			installedStyle() {
				return ui_system_label.LabelStyle.TINTED_SUCCESS;
			},
			updateStyle() {
				return ui_system_label.LabelStyle.TINTED_NO_ACCENT;
			},
			labelSize() {
				return ui_system_label.LabelSize.SM;
			}
		},
		methods: {
			toggle() {
				this.isExpanded = !this.isExpanded;
			},
			getVersionTitle(version) {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_VERSION', {
					'#VERSION#': String(version)
				}) ?? '';
			},
			isInstalled(version) {
				return this.installedVersion !== null && Number(version) === this.installedVersion;
			},
			isInUpdate(version) {
				return this.installedVersion !== null && Number(version) > this.installedVersion;
			}
		},
		template: `
		<section
			v-if="versions.length > 0"
			class="market-version-history"
			data-testid="market-version-history"
		>
			<button
				type="button"
				class="market-version-history__title"
				data-testid="market-version-history-toggle"
				:aria-expanded="isExpanded ? 'true' : 'false'"
				:aria-controls="listId"
				@click="toggle"
			>
				<HeadlineMd tag="span">{{ title }}</HeadlineMd>
				<BIcon
					:name="chevronIcon"
					:size="20"
					color="var(--ui-color-base-3)"
					aria-hidden="true"
				/>
			</button>
			<div
				v-if="isExpanded"
				:id="listId"
				class="market-version-history__list"
				data-testid="market-version-history-list"
			>
				<div
					v-for="record in versions"
					:key="record.VERSION"
					class="market-version-history__item"
					data-testid="market-version-history-item"
					:data-version="record.VERSION"
				>
					<div class="market-version-history__item-main">
						<div class="market-version-history__item-version">
							{{ getVersionTitle(record.VERSION) }}
							<Label
								v-if="isInstalled(record.VERSION)"
								:style="installedStyle"
								:size="labelSize"
								:value="installedLabel"
								data-testid="market-version-history-label-installed"
							/>
							<Label
								v-else-if="isInUpdate(record.VERSION)"
								:style="updateStyle"
								:size="labelSize"
								:value="updateLabel"
								data-testid="market-version-history-label-update"
							/>
						</div>
						<div
							v-if="record.TEXT"
							class="market-version-history__item-text"
							data-testid="market-version-history-item-text"
							v-html="record.TEXT"
						></div>
					</div>
					<div
						v-if="record.DATE"
						class="market-version-history__item-date"
						data-testid="market-version-history-item-date"
					>
						{{ record.DATE }}
					</div>
				</div>
			</div>
		</section>
	`
	});

	const VersionHistorySlider = ui_vue3.defineComponent({
		name: 'MarketVersionHistorySlider',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			versions: {
				type: Array,
				default: () => []
			}
		},
		data() {
			return {
				currentIndex: 0
			};
		},
		computed: {
			currentVersion() {
				return this.versions[this.currentIndex] ?? null;
			},
			previousIcon() {
				return ui_iconSet_api_vue.Outline.CHEVRON_LEFT_M;
			},
			nextIcon() {
				return ui_iconSet_api_vue.Outline.CHEVRON_RIGHT_M;
			},
			hasMultipleVersions() {
				return this.versions.length > 1;
			},
			versionTitle() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_VERSION', {
					'#VERSION#': String(this.currentVersion?.VERSION ?? '')
				}) ?? '';
			},
			previousLabel() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_PREVIOUS_VERSION_ARIA') ?? '';
			},
			nextLabel() {
				return main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_NEW_VERSION_ARIA') ?? '';
			}
		},
		methods: {
			announceCurrentVersion() {
				if (!this.currentVersion) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MARKET_VERSION_HISTORY_JS_VERSION_SELECTED_ARIA', {
					'#VERSION#': String(this.currentVersion.VERSION)
				}) ?? '');
			},
			handlePreviousVersion() {
				const count = this.versions.length;
				this.currentIndex = (this.currentIndex + 1) % count;
				this.announceCurrentVersion();
			},
			handleNextVersion() {
				const count = this.versions.length;
				this.currentIndex = (this.currentIndex - 1 + count) % count;
				this.announceCurrentVersion();
			}
		},
		template: `
		<div
			v-if="currentVersion"
			class="market-version-history-slider"
			data-testid="market-version-history-slider"
		>
			<div class="market-version-history-slider__header">
				<slot name="title"/>
				<div class="market-version-history-slider__nav">
					<button
						v-if="hasMultipleVersions"
						type="button"
						class="market-version-history-slider__button"
						data-testid="market-popup-install-version-previous-button"
						:aria-label="previousLabel"
						@click="handlePreviousVersion"
					>
						<BIcon
							:name="previousIcon"
							:size="20"
							color="var(--ui-color-base-3)"
						/>
					</button>
					<TextSm
						className="market-version-history-slider__version"
						data-testid="market-version-history-slider-version"
						:data-version="currentVersion.VERSION"
					>
						{{ versionTitle }}
					</TextSm>
					<button
						v-if="hasMultipleVersions"
						type="button"
						class="market-version-history-slider__button"
						data-testid="market-popup-install-version-next-button"
						:aria-label="nextLabel"
						@click="handleNextVersion"
					>
						<BIcon
							:name="nextIcon"
							:size="20"
							color="var(--ui-color-base-3)"
						/>
					</button>
				</div>
			</div>
			<div
				v-if="currentVersion.TEXT"
				class="market-version-history-slider__content"
				data-testid="market-version-history-slider-text"
				v-html="currentVersion.TEXT"
			></div>
		</div>
	`
	});

	const VersionHistory = ui_vue3.defineComponent({
		name: 'MarketVersionHistory',
		components: {
			VersionHistoryAccordion,
			VersionHistorySlider
		},
		props: {
			versions: {
				type: Array,
				default: () => []
			},
			installedVersion: {
				type: [String, Number],
				default: null
			},
			active: {
				type: String,
				default: null
			},
			view: {
				type: String,
				required: true
			}
		},
		computed: {
			normalizedInstalledVersion() {
				if (this.active !== 'Y') {
					return null;
				}
				const version = Number(this.installedVersion);
				return Number.isInteger(version) && version > 0 ? version : null;
			},
			sliderVersions() {
				if (this.versions.length === 0) {
					return [];
				}
				const installed = this.normalizedInstalledVersion;
				const fallback = [this.versions[0]];
				if (installed === null || !this.versions.some(record => Number(record.VERSION) === installed)) {
					return fallback;
				}
				const newer = this.versions.filter(record => Number(record.VERSION) > installed);
				return newer.length > 0 ? newer : fallback;
			}
		},
		template: `
		<VersionHistoryAccordion
			v-if="view === 'accordion'"
			:versions="versions"
			:installedVersion="normalizedInstalledVersion"
		/>
		<VersionHistorySlider
			v-else-if="view === 'slider'"
			:versions="sliderVersions"
		>
			<template #title>
				<slot name="title"/>
			</template>
		</VersionHistorySlider>
	`
	});

	exports.VersionHistory = VersionHistory;

})(this.BX.Market = this.BX.Market || {}, BX.Vue3, window, BX, BX.UI.IconSet, window, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.UI.System.Typography.Vue, BX.UI.Accessibility);
//# sourceMappingURL=version-history.bundle.js.map
