import { Dom, Event, Loc, Type } from 'main.core';
import { Loader } from 'main.loader';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import { AirButtonStyle, Button } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import { createCardView, type CardViewOptions } from '../component/card-view';
import { ASSET_PATH, METRIC_ART } from '../component/media';
import { CardParallax } from '../component/card-parallax';
import { MetricCountUp } from '../component/metric-count-up';
import { ShareActions } from './share-actions';
import { captureShareSnapshot } from '../model/share-snapshot';
import { MetricTimer } from './metric-timer';
import { DialogFocus } from './dialog-focus';
import { ViewerState, type ViewerScreen } from '../model/viewer-state';
import { type MetricType, type RawCard, type ReadySummaryDto } from '../model/web-contract';
import { mapCards } from '../infrastructure/service/card-mapper';
import '../component/viewer.css';

const METRIC_NAMES: Record<MetricType, string> = {
	'vibecodeconnector.cowork_active_minutes': 'cowork',
	'im.received_reactions': 'reactions',
	'ai.chat_requests_total': 'bitrixgpt',
	'tasks.created_audio_tasks': 'voice-tasks',
	'tasks.completed_tasks': 'tasks',
	'socialnetwork.created_ai_projects': 'projects',
	'im.sent_messages': 'messages',
	'crm.closed_deals': 'crm',
	'disk.created_boards': 'boards',
	'bizproc.started_workflows': 'automation',
	'stafftrack.checkins': 'checkin',
	'note.created_collections': 'knowledge',
	'call.calls_count': 'sync',
};
const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, [contenteditable], [role="button"]';
const PREFIX = 'intranet-annual-summary-viewer';
const VIEWER_HEIGHT = 793;
const AVATAR_METRIC_TYPES = new Map(Object.entries(METRIC_ART).map(([type, asset]) => [
	`${ASSET_PATH}${asset.replace('tool-', 'avatar-')}.webp`, type,
]));

type ViewerAnalytic = {
	show(stepId: string, type: string): void;
	next(stepId: string, type: string): void;
	prev(stepId: string, type: string): void;
	share(stepId: string, type: string): void;
	save(stepId: string, type: string): void;
	close(stepId: string, type: string): void;
	userAvatar?(stepId: string, type: string): void;
	finalCard?(stepId: string, type: string): void;
	presentClick?(stepId: string, type: string): void;
};

export type WebViewerOptions = Pick<
	CardViewOptions,
	'availableAssets' | 'reducedMotion' | 'shareDisabled' | 'devUseRawWelcome'
> & {
	allTypes?: boolean;
	onCloseRequested?: () => void;
	onShare?: (screen: ViewerScreen) => void;
	onDownload?: (screen: ViewerScreen) => void;
	analytic?: ViewerAnalytic;
};

export class WebViewer
{
	#dto: ReadySummaryDto;
	#shareActions = new ShareActions();
	#shareBusy = false;
	#shareLoader: Loader | null = null;
	#options: WebViewerOptions;
	#state = new ViewerState();
	#timer: MetricTimer | null = null;
	#parallax: CardParallax | null = null;
	#countUp: MetricCountUp | null = null;
	#unsubscribe: (() => void) | null = null;
	#content = document.createElement('div');
	#frame = document.createElement('div');
	#group = document.createElement('div');
	#previous: HTMLButtonElement;
	#next: HTMLButtonElement;
	#close: HTMLButtonElement;
	#focus: DialogFocus;
	#segments: HTMLElement[] = [];
	#animation: number | null = null;
	#active = false;
	#spacePaused = false;
	#pointer: { id: number; x: number; y: number } | null = null;

	constructor(cards: RawCard[], options: WebViewerOptions = {})
	{
		this.#dto = mapCards(cards, options.allTypes);
		this.#options = options;
		this.#content.className = `${PREFIX} --ui-context-edge-dark`;
		this.#group.className = `${PREFIX}__group`;
		this.#group.dataset.testid = 'intranet-annual-summary-viewer-group';
		this.#frame.className = `${PREFIX}__frame`;
		this.#content.dataset.testid = 'intranet-annual-summary-dialog';
		this.#content.setAttribute('role', 'dialog');
		this.#content.setAttribute('aria-modal', 'true');
		this.#content.setAttribute('aria-label', Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_ARIA_DIALOG') ?? '');
		this.#content.tabIndex = -1;
		this.#previous = this.#button('PREVIOUS', 'previous', Outline.CHEVRON_LEFT_M, () => this.previous());
		this.#next = this.#button('NEXT', 'next', Outline.CHEVRON_RIGHT_M, () => this.next());
		this.#close = this.#button('CLOSE', 'close', Outline.CROSS_M, () => this.#requestClose());
		this.#group.append(this.#frame, this.#previous, this.#next, this.#close);
		this.#content.append(this.#group);
		this.#focus = new DialogFocus(this.#content, () => this.#requestClose());
		this.#resize();
	}

	getContent(): HTMLElement
	{
		return this.#content;
	}

	open(initiator?: HTMLElement | null): void
	{
		this.close(false);
		this.#active = true;
		this.#timer = new MetricTimer(this.#state);
		this.#unsubscribe = this.#state.subscribe((change) => {
			if (change.kind === 'move' && change.reason === 'manual')
			{
				this.#spacePaused = false;
			}

			this.#render();
			if (change.kind === 'move' && change.reason === 'auto')
			{
				const previousIndex = change.index - 1;
				this.#sendAnalytic('next', this.#state.screens[previousIndex], previousIndex);
			}
		});
		this.#state.open(this.#dto);
		this.#sendAnalytic('show', this.#state.currentScreen, this.#state.index);
		Event.bind(document, 'keydown', this.#handleKeydown);
		Event.bind(document, 'pointerup', this.#handlePointerUp);
		Event.bind(document, 'pointercancel', this.#handlePointerCancel);
		Event.bind(document, 'visibilitychange', this.#handleVisibility);
		Event.bind(this.#content, 'pointerdown', this.#handlePointerDown);
		Event.bind(window, 'resize', this.#resize);
		Event.bind(window, 'blur', this.#handlePointerCancel);
		this.#resize();
		this.#handleVisibility();
		this.#focus.activate(initiator);
	}

	close(restoreFocus: boolean = true): void
	{
		this.#active = false;
		this.#shareActions.close();
		this.#shareLoader?.destroy();
		this.#shareLoader = null;
		this.#cancelAnimation();
		Event.unbind(document, 'keydown', this.#handleKeydown);
		Event.unbind(document, 'pointerup', this.#handlePointerUp);
		Event.unbind(document, 'pointercancel', this.#handlePointerCancel);
		Event.unbind(document, 'visibilitychange', this.#handleVisibility);
		Event.unbind(this.#content, 'pointerdown', this.#handlePointerDown);
		Event.unbind(window, 'resize', this.#resize);
		Event.unbind(window, 'blur', this.#handlePointerCancel);
		this.#focus.deactivate(restoreFocus);
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		this.#timer?.destroy();
		this.#timer = null;
		this.#state.close();
		this.#stopMedia();
		Dom.clean(this.#frame);
		this.#segments = [];
		this.#pointer = null;
		this.#spacePaused = false;
	}

	next(): void
	{
		const screen = this.#state.currentScreen;
		const index = this.#state.index;
		if (this.#state.move('next', 'manual'))
		{
			this.#sendAnalytic('next', screen, index);
		}
	}

	previous(): void
	{
		const screen = this.#state.currentScreen;
		const index = this.#state.index;
		if (this.#state.move('previous', 'manual'))
		{
			this.#sendAnalytic('prev', screen, index);
		}
	}

	#requestClose(): void
	{
		if (this.#active)
		{
			this.#sendAnalytic('close', this.#state.currentScreen, this.#state.index);
			this.#options.onCloseRequested?.();
		}
	}

	#sendAnalytic(action: keyof ViewerAnalytic, screen: ViewerScreen | null, index: number): void
	{
		if (!screen)
		{
			return;
		}

		this.#options.analytic?.[action]?.(String(index), this.#getAnalyticType(screen));
	}

	#getAnalyticType(screen: ViewerScreen): string
	{
		if (screen.kind === 'metric')
		{
			return screen.data.typeId;
		}

		if (screen.kind === 'avatar' && screen.data.kind === 'placeholder')
		{
			return 'winner_mistik';
		}

		if (screen.kind === 'avatar' && screen.data.kind === 'final')
		{
			const path = new URL(screen.data.illustration, document.baseURI).pathname;
			const winnerType = AVATAR_METRIC_TYPES.get(path);
			if (winnerType)
			{
				return `winner_${winnerType}`;
			}
		}

		return screen.kind;
	}

	#button(
		key: string,
		name: string,
		icon: (typeof Outline)[keyof typeof Outline],
		action: () => void,
	): HTMLButtonElement
	{
		return new Button({
			icon,
			useAirDesign: true,
			style: name === 'close' ? AirButtonStyle.TINTED : AirButtonStyle.OUTLINE,
			size: name === 'close' ? Button.Size.MEDIUM : Button.Size.LARGE,
			className: `${PREFIX}__control ${PREFIX}__${name}`,
			props: { 'aria-label': Loc.getMessage(`INTRANET_ANNUAL_SUMMARY_2026_ARIA_${key}`) ?? '' },
			dataset: { testid: `intranet-annual-summary-${name}` },
			onclick: action,
		}).render() as HTMLButtonElement;
	}

	#render(): void
	{
		const screen = this.#state.currentScreen;
		if (!screen)
		{
			return;
		}
		const index = this.#state.index;

		this.#shareActions.close();
		const frame = createCardView(screen, {
			...this.#options,
			welcomeMetricsCount: this.#dto.cards.length,
			onStart: () => this.next(),
			onClaimGift: () => {
				this.#sendAnalytic('presentClick', screen, index);
				if (screen.kind === 'gift' && screen.data.giftUrl)
				{
					window.open(screen.data.giftUrl, '_blank', 'noopener,noreferrer');
				}
			},
			onShare: () => {
				void this.#share(screen, index);
			},
			onDownload: () => {
				const snapshot = captureShareSnapshot(screen);
				this.#sendAnalytic('save', snapshot.card, index);
				this.#shareActions.download(snapshot);
				this.#options.onDownload?.(screen);
			},
		});
		frame.dataset.screenIndex = String(this.#state.index);
		frame.dataset.stepId = screen.kind === 'metric' || screen.kind === 'avatar'
			? screen.data.cardId : screen.kind;
		frame.dataset.cardId = frame.dataset.stepId;
		if (screen.kind === 'metric')
		{
			frame.dataset.metricType = METRIC_NAMES[screen.data.typeId];
		}

		const atStart = this.#state.index === 0;
		const atEnd = this.#state.index === this.#state.screens.length - 1;
		const focused = document.activeElement;
		if (
			this.#frame.contains(focused)
			|| (atStart && focused === this.#previous)
			|| (atEnd && focused === this.#next)
		)
		{
			FocusNavigator.focusContainer(this.#content, { preventScroll: true });
		}

		this.#stopMedia();
		this.#previous.disabled = atStart;
		this.#next.disabled = atEnd;
		Dom.style(this.#previous, 'visibility', atStart ? 'hidden' : 'visible');
		Dom.style(this.#next, 'visibility', atEnd ? 'hidden' : 'visible');
		const progress = document.createElement('div');
		progress.className = `${PREFIX}__progress`;
		this.#segments = this.#state.screens.map((_, index) => {
			const segment = document.createElement('div');
			segment.className = `${PREFIX}__segment`;
			segment.dataset.testid = 'intranet-annual-summary-progress-segment';
			segment.dataset.screenIndex = String(index);
			segment.setAttribute('role', 'progressbar');
			segment.setAttribute('aria-label', Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_ARIA_PROGRESS') ?? '');
			segment.setAttribute('aria-valuemin', '0');
			segment.setAttribute('aria-valuemax', '100');
			progress.append(segment);

			return segment;
		});
		frame.append(progress);
		Dom.clean(this.#frame);
		Dom.append(frame, this.#frame);
		this.#updateShareButton();
		if (screen.kind === 'avatar' && this.#getAnalyticType(screen).startsWith('winner_'))
		{
			this.#sendAnalytic('userAvatar', screen, index);
		}
		else if (screen.kind === 'gift')
		{
			this.#sendAnalytic('finalCard', screen, index);
		}
		this.#parallax = new CardParallax(frame, this.#options.reducedMotion);
		if (screen.kind === 'metric')
		{
			this.#countUp = new MetricCountUp(frame, screen.data.subtitle, this.#options.reducedMotion);
			this.#countUp.start();
		}
		this.#animateProgress();
	}

	async #share(screen: ViewerScreen, index: number): Promise<void>
	{
		if (this.#shareBusy || this.#options.shareDisabled)
		{
			return;
		}

		this.#shareBusy = true;
		this.#timer?.pause('share');
		try
		{
			this.#updateShareButton();
			const snapshot = captureShareSnapshot(screen);
			this.#sendAnalytic('share', snapshot.card, index);
			const target = this.#frame.querySelector<HTMLElement>('[data-testid="intranet-annual-summary-share"]');
			await this.#shareActions.share(snapshot, target ?? this.#frame);
			this.#options.onShare?.(screen);
		}
		catch (error)
		{
			console.error(error);
		}
		finally
		{
			this.#shareBusy = false;
			this.#timer?.resume('share');
			this.#updateShareButton();
		}
	}

	#updateShareButton(): void
	{
		this.#shareLoader?.destroy();
		this.#shareLoader = null;
		const button = this.#frame.querySelector<HTMLButtonElement>('[data-testid="intranet-annual-summary-share"]');
		if (!button)
		{
			return;
		}

		button.disabled = this.#shareBusy || this.#options.shareDisabled === true;
		button.setAttribute('aria-busy', String(this.#shareBusy));
		if (this.#shareBusy)
		{
			this.#shareLoader = new Loader({ target: button, size: 24, color: 'var(--annual-summary-ink)' });
			this.#shareLoader.createLayout().setAttribute('aria-hidden', 'true');
			void this.#shareLoader.show().catch(console.error);
		}
	}

	#stopMedia(): void
	{
		this.#countUp?.destroy();
		this.#countUp = null;
		this.#parallax?.destroy();
		this.#parallax = null;
		for (const video of this.#frame.querySelectorAll('video'))
		{
			video.pause();
			video.removeAttribute('src');
		}
	}

	#updateProgress(): void
	{
		const currentProgress = this.#state.currentScreen?.kind === 'metric' ? (this.#timer?.progress ?? 0) * 100 : 100;
		this.#segments.forEach((segment, index) => {
			const value = index < this.#state.index ? 100
				: (index === this.#state.index ? currentProgress : 0);
			segment.setAttribute('aria-valuenow', String(Number(value.toFixed(2))));
			Dom.style(segment, '--annual-summary-progress', String(value / 100));
		});
	}

	#cancelAnimation(): void
	{
		if (!Type.isNull(this.#animation))
		{
			cancelAnimationFrame(this.#animation);
			this.#animation = null;
		}
	}

	#animateProgress = (): void => {
		this.#cancelAnimation();
		this.#updateProgress();
		if (this.#active && this.#state.currentScreen?.kind === 'metric' && !this.#timer?.isPaused)
		{
			this.#animation = requestAnimationFrame(this.#animateProgress);
		}
	};

	#resize = (): void => {
		const scale = Math.min(1, Math.max(0.1, (window.innerHeight - 96) / VIEWER_HEIGHT));
		Dom.style(this.#content, { width: `${566 * scale}px`, height: `${VIEWER_HEIGHT * scale}px` });
		Dom.style(this.#group, 'transform', `scale(${scale})`);
	};

	#isInteractive(target: EventTarget | null): boolean
	{
		return Type.isElementNode(target) && Boolean((target as Element).closest(INTERACTIVE_SELECTOR));
	}

	#handleKeydown = (event: KeyboardEvent): void => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented)
		{
			return;
		}

		if (InteractivityChecker.isEditable(event.target as HTMLElement))
		{
			return;
		}

		if (event.key === 'ArrowRight' || event.key === 'ArrowLeft')
		{
			event.preventDefault();
			if (event.key === 'ArrowRight')
			{
				this.next();
			}
			else
			{
				this.previous();
			}
		}
		else if (event.code === 'Space' || event.key === ' ')
		{
			this.#handleSpace(event);
		}
	};

	#handleSpace(event: KeyboardEvent): void
	{
		if (this.#isInteractive(event.target))
		{
			return;
		}

		event.preventDefault();
		if (!event.repeat && this.#state.currentScreen?.kind === 'metric')
		{
			this.#spacePaused = !this.#spacePaused;
			if (this.#spacePaused)
			{
				this.#timer?.pause('space');
			}
			else
			{
				this.#timer?.resume('space');
			}

			this.#animateProgress();
		}
	}

	#handlePointerDown = (event: PointerEvent): void => {
		if (event.button !== 0 || this.#isInteractive(event.target) || this.#pointer)
		{
			return;
		}

		FocusNavigator.focusContainer(this.#content, { preventScroll: true });
		this.#pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
		this.#timer?.pause('hold');
		this.#animateProgress();
	};

	#handlePointerUp = (event: PointerEvent): void => {
		if (!this.#pointer || event.pointerId !== this.#pointer.id)
		{
			return;
		}

		const dx = event.clientX - this.#pointer.x;
		const dy = event.clientY - this.#pointer.y;
		this.#handlePointerCancel();
		if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy))
		{
			if (dx < 0)
			{
				this.next();
			}
			else
			{
				this.previous();
			}
		}
	};

	#handlePointerCancel = (): void => {
		this.#pointer = null;
		this.#timer?.resume('hold');
		this.#animateProgress();
	};

	#handleVisibility = (): void => {
		if (document.hidden)
		{
			this.#countUp?.finish();
			this.#timer?.pause('hidden');
		}
		else
		{
			this.#timer?.resume('hidden');
		}

		this.#animateProgress();
	};
}
