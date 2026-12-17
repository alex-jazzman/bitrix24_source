/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, main_core, main_core_events, main_sidepanel, pull_client, ui_system_skeleton, intranet_implementationSection_format) {
	'use strict';

	class ImplementationSectionCard extends main_core_events.EventEmitter {
		#cache = new main_core.Cache.MemoryCache();
		#options;
		#application = null;
		#destroyed = false;
		#unsubscribePull = null;
		constructor(options) {
			super();
			this.setEventNamespace('BX.Intranet.LicenseWidget.ImplementationSectionCard');
			this.#options = options;
			const pull = main_core.Reflection.getClass('BX.PULL');
			this.#unsubscribePull = pull?.subscribe({
				moduleId: 'intranet',
				command: 'onImplementationSectionStepUpdated',
				callback: () => {
					main_core.ajax.runAction('intranet.v2.ImplementationSection.getProgress', {
						method: 'GET'
					}).then(({
						data
					}) => {
						if (!this.#destroyed && data?.isAvailable === true) {
							main_core_events.EventEmitter.emit('BX.Intranet.ImplementationSection:stateChanged', {
								implementationSection: data
							});
						}
					}).catch(() => {});
				}
			}) ?? null;
		}
		destroy() {
			this.#destroyed = true;
			this.#unsubscribePull?.();
			this.#unsubscribePull = null;
			this.#application?.destroy();
			this.#application = null;
		}
		getLayout() {
			return this.#cache.remember('layout', () => {
				return main_core.Tag.render`
				<div
					data-id="license-widget-block-implementationSection"
					class="license-widget-implementation-section-card"
					data-testid="razdel-vnedreniya-license-widget-card"
				>
					<div class="license-widget-implementation-section-card__header">
						<div class="license-widget-implementation-section-card__image"></div>
						<div class="license-widget-implementation-section-card__content">
							<div class="license-widget-implementation-section-card__body">
								${this.#getTitle()}
								${this.#getDescription()}
							</div>
							${this.#getButton()}
						</div>
					</div>
					${this.#getProgress()}
				</div>
			`;
			});
		}
		updateProgress(progress) {
			this.#options.progress = progress;
			const progressNode = this.#cache.get('progress', null);
			if (progressNode === null) {
				return;
			}
			const updatedProgress = this.#renderProgress();
			main_core.Dom.replace(progressNode, updatedProgress);
			this.#cache.set('progress', updatedProgress);
		}
		#getTitle() {
			return this.#cache.remember('title', () => {
				return main_core.Tag.render`
				<div class="license-widget-implementation-section-card__title">
					<span>${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_TITLE') ?? '')}</span>
				</div>
			`;
			});
		}
		#getDescription() {
			return this.#cache.remember('description', () => {
				const description = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_DESCRIPTION') ?? '';
				const separator = ' — ';
				const separatorPosition = description.indexOf(separator);
				const content = separatorPosition === -1 ? main_core.Text.encode(description) : main_core.Tag.render`
					<span>
						${main_core.Text.encode(description.slice(0, separatorPosition + separator.length))}
						<br>
						${main_core.Text.encode(description.slice(separatorPosition + separator.length))}
					</span>
				`;
				return main_core.Tag.render`
				<div class="license-widget-implementation-section-card__description">
					${content}
				</div>
			`;
			});
		}
		#getProgress() {
			return this.#cache.remember('progress', () => {
				return this.#renderProgress();
			});
		}
		#renderProgress() {
			if (this.#options.progress === null) {
				return main_core.Tag.render`<div hidden></div>`;
			}
			if (this.#options.progress === undefined) {
				return main_core.Tag.render`
				<div
					class="license-widget-implementation-section-progress"
					data-testid="razdel-vnedreniya-license-widget-progress-skeleton"
					aria-busy="true"
				>
					<div class="license-widget-implementation-section-progress__skeleton" aria-hidden="true">
						${ui_system_skeleton.Line(0, 26, 8)}
					</div>
				</div>
			`;
			}
			const percent = this.#getPercent();
			const progressText = this.#getProgressText();
			return main_core.Tag.render`
			<div
				class="license-widget-implementation-section-progress"
				data-testid="razdel-vnedreniya-license-widget-progress"
			>
				<div
					class="license-widget-implementation-section-progress__battery"
					role="progressbar"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow="${percent}"
					aria-label="${main_core.Text.encode(this.#getProgressAriaLabel(percent))}"
				>
					<div
						class="license-widget-implementation-section-progress__value"
						style="width: ${percent}%"
					></div>
				</div>
				<span
					class="license-widget-implementation-section-progress__percent"
					style="inset: auto auto 37.58px ${percent * 208 / 100}px"
				>${main_core.Text.encode(intranet_implementationSection_format.formatPercent(percent))}</span>
				<div class="license-widget-implementation-section-progress__text">
					${progressText}
				</div>
			</div>
		`;
		}
		#getButton() {
			return this.#cache.remember('button', () => {
				const button = main_core.Tag.render`
				<button
					class="license-widget-implementation-section-card__button"
					type="button"
					data-testid="razdel-vnedreniya-license-widget-open-btn"
				>
					<span>${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_BUTTON') ?? '')}</span>
					<span class="license-widget-implementation-section-card__button-icon"></span>
				</button>
			`;
				main_core.Event.bind(button, 'click', () => {
					this.#openSection();
				});
				return button;
			});
		}
		#getProgressText() {
			const completed = this.#getCompleted();
			if (completed === 0) {
				return main_core.Tag.render`
				<span>${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_EMPTY') ?? '')}</span>
			`;
			}
			const count = main_core.Loc.getMessagePlural('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_TASK', completed, {
				'#COUNT#': intranet_implementationSection_format.formatCount(completed)
			}) ?? '';
			return main_core.Tag.render`
			<span>
				${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS') ?? '')}
				<br>
				<b class="license-widget-implementation-section-progress__count">${main_core.Text.encode(count)}</b>
			</span>
		`;
		}
		#getCompleted() {
			const completed = Number(this.#options.progress?.completed ?? 0);
			if (!Number.isFinite(completed)) {
				return 0;
			}
			return Math.max(0, Math.round(completed));
		}
		#getPercent() {
			const percent = Number(this.#options.progress?.percent ?? 0);
			if (!Number.isFinite(percent)) {
				return 0;
			}
			return Math.max(0, Math.min(100, Math.round(percent)));
		}
		#getProgressAriaLabel(percent) {
			return main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_ARIA', {
				'#PERCENT#': intranet_implementationSection_format.formatPercent(percent)
			}) ?? '';
		}
		#openSection() {
			let isClosed = false;
			let application = null;
			main_sidepanel.SidePanel.Instance.open('intranet:implementation-section', {
				width: 1282,
				cacheable: false,
				loader: 'default-loader',
				contentClassName: 'intranet-implementation-section-slider-content',
				contentCallback: async () => {
					const container = main_core.Tag.render`
					<div class="license-widget-implementation-section-slider"></div>
				`;
					const exports = await main_core.Runtime.loadExtension('intranet.implementation-section');
					if (isClosed || this.#destroyed) {
						return container;
					}
					application = exports.ImplementationSectionApp.mount(container);
					this.#application = application;
					return container;
				},
				events: {
					onCloseComplete: () => {
						isClosed = true;
						application?.destroy();
						if (this.#application === application) {
							this.#application = null;
						}
					}
				}
			});
			this.emit('openChild');
		}
	}

	exports.ImplementationSectionCard = ImplementationSectionCard;

})(this.BX.Intranet.LicenseWidgetImplementationSection = this.BX.Intranet.LicenseWidgetImplementationSection || {}, BX, BX.Event, BX.SidePanel, BX, BX.UI.System, BX.Intranet.ImplementationSection);
//# sourceMappingURL=implementation-section.bundle.js.map
