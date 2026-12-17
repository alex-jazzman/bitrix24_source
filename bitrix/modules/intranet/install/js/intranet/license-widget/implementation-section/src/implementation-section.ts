import { ajax, Cache, Dom, Event, Loc, Reflection, Runtime, Tag, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import { type PullClient } from 'pull.client';
import 'pull.client';
import { Line } from 'ui.system.skeleton';
import { formatCount, formatPercent } from 'intranet.implementation-section.format';

import type { ImplementationSectionApp } from 'intranet.implementation-section';

import './implementation-section.css';

type Progress = { completed?: number, percent?: number };
type Options = { progress?: Progress | null };

export class ImplementationSectionCard extends EventEmitter
{
	#cache = new Cache.MemoryCache();
	#options: Options;
	#application: { destroy(): void } | null = null;
	#destroyed = false;
	#unsubscribePull: (() => void) | null = null;

	constructor(options: Options)
	{
		super();
		this.setEventNamespace('BX.Intranet.LicenseWidget.ImplementationSectionCard');
		this.#options = options;
		const pull = Reflection.getClass('BX.PULL') as PullClient | null;
		this.#unsubscribePull = (pull?.subscribe({
			moduleId: 'intranet',
			command: 'onImplementationSectionStepUpdated',
			callback: () => {
				ajax.runAction('intranet.v2.ImplementationSection.getProgress', { method: 'GET' })
					.then(({ data }: { data: { isAvailable?: boolean, progress?: Progress } }) => {
						if (!this.#destroyed && data?.isAvailable === true)
						{
							EventEmitter.emit('BX.Intranet.ImplementationSection:stateChanged', {
								implementationSection: data,
							});
						}
					})
					.catch(() => {})
				;
			},
		}) as (() => void) | undefined) ?? null;
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#unsubscribePull?.();
		this.#unsubscribePull = null;
		this.#application?.destroy();
		this.#application = null;
	}

	getLayout(): HTMLElement
	{
		return this.#cache.remember('layout', () => {
			return Tag.render`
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

	updateProgress(progress: Progress | null): void
	{
		this.#options.progress = progress;

		const progressNode = this.#cache.get('progress', null);
		if (progressNode === null)
		{
			return;
		}

		const updatedProgress = this.#renderProgress();
		Dom.replace(progressNode, updatedProgress);
		this.#cache.set('progress', updatedProgress);
	}

	#getTitle(): HTMLElement
	{
		return this.#cache.remember('title', () => {
			return Tag.render`
				<div class="license-widget-implementation-section-card__title">
					<span>${Text.encode(Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_TITLE') ?? '')}</span>
				</div>
			`;
		});
	}

	#getDescription(): HTMLElement
	{
		return this.#cache.remember('description', () => {
			const description = Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_DESCRIPTION') ?? '';
			const separator = ' — ';
			const separatorPosition = description.indexOf(separator);
			const content = separatorPosition === -1
				? Text.encode(description)
				: Tag.render`
					<span>
						${Text.encode(description.slice(0, separatorPosition + separator.length))}
						<br>
						${Text.encode(description.slice(separatorPosition + separator.length))}
					</span>
				`;

			return Tag.render`
				<div class="license-widget-implementation-section-card__description">
					${content}
				</div>
			`;
		});
	}

	#getProgress(): HTMLElement
	{
		return this.#cache.remember('progress', () => {
			return this.#renderProgress();
		});
	}

	#renderProgress(): HTMLElement
	{
		if (this.#options.progress === null)
		{
			return Tag.render`<div hidden></div>`;
		}

		if (this.#options.progress === undefined)
		{
			return Tag.render`
				<div
					class="license-widget-implementation-section-progress"
					data-testid="razdel-vnedreniya-license-widget-progress-skeleton"
					aria-busy="true"
				>
					<div class="license-widget-implementation-section-progress__skeleton" aria-hidden="true">
						${Line(0, 26, 8)}
					</div>
				</div>
			`;
		}

		const percent = this.#getPercent();
		const progressText = this.#getProgressText();

		return Tag.render`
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
					aria-label="${Text.encode(this.#getProgressAriaLabel(percent))}"
				>
					<div
						class="license-widget-implementation-section-progress__value"
						style="width: ${percent}%"
					></div>
				</div>
				<span
					class="license-widget-implementation-section-progress__percent"
					style="inset: auto auto 37.58px ${percent * 208 / 100}px"
				>${Text.encode(formatPercent(percent))}</span>
				<div class="license-widget-implementation-section-progress__text">
					${progressText}
				</div>
			</div>
		`;
	}

	#getButton(): HTMLElement
	{
		return this.#cache.remember('button', () => {
			const button = Tag.render`
				<button
					class="license-widget-implementation-section-card__button"
					type="button"
					data-testid="razdel-vnedreniya-license-widget-open-btn"
				>
					<span>${Text.encode(Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_BUTTON') ?? '')}</span>
					<span class="license-widget-implementation-section-card__button-icon"></span>
				</button>
			`;

			Event.bind(button, 'click', () => {
				this.#openSection();
			});

			return button;
		});
	}

	#getProgressText(): HTMLElement
	{
		const completed = this.#getCompleted();
		if (completed === 0)
		{
			return Tag.render`
				<span>${Text.encode(Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_EMPTY') ?? '')}</span>
			`;
		}

		const count = Loc.getMessagePlural('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_TASK', completed, {
			'#COUNT#': formatCount(completed),
		}) ?? '';

		return Tag.render`
			<span>
				${Text.encode(Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS') ?? '')}
				<br>
				<b class="license-widget-implementation-section-progress__count">${Text.encode(count)}</b>
			</span>
		`;
	}

	#getCompleted(): number
	{
		const completed = Number(this.#options.progress?.completed ?? 0);
		if (!Number.isFinite(completed))
		{
			return 0;
		}

		return Math.max(0, Math.round(completed));
	}

	#getPercent(): number
	{
		const percent = Number(this.#options.progress?.percent ?? 0);
		if (!Number.isFinite(percent))
		{
			return 0;
		}

		return Math.max(0, Math.min(100, Math.round(percent)));
	}

	#getProgressAriaLabel(percent: number): string
	{
		return Loc.getMessage('INTRANET_LICENSE_WIDGET_IMPLEMENTATION_SECTION_PROGRESS_ARIA', {
			'#PERCENT#': formatPercent(percent),
		}) ?? '';
	}

	#openSection(): void
	{
		let isClosed = false;
		let application: ImplementationSectionApp | null = null;

		SidePanel.Instance.open('intranet:implementation-section', {
			width: 1282,
			cacheable: false,
			loader: 'default-loader',
			contentClassName: 'intranet-implementation-section-slider-content',
			contentCallback: async () => {
				const container = Tag.render`
					<div class="license-widget-implementation-section-slider"></div>
				`;
				const exports = await Runtime.loadExtension('intranet.implementation-section') as unknown as {
					ImplementationSectionApp: typeof ImplementationSectionApp,
				};
				if (isClosed || this.#destroyed)
				{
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
					if (this.#application === application)
					{
						this.#application = null;
					}
				},
			},
		});

		this.emit('openChild');
	}
}
