/* eslint-disable */
type SummaryViewer = {
	show(): void;
	close(): void;
	subscribe(eventName: string, callback: () => void): void;
};

type RawCard = CardData & {
	type: MetricType | 'welcome' | 'avatar' | 'gift';
	giftUrl?: string | null;
};

type CardData = {
	title: string;
	description: string;
	illustration: string;
	subtitle: string | null;
	bestMonthDescription: string | null;
	signedUserId?: string;
	signedType?: string;
};

type MetricType = 'vibecodeconnector.cowork_active_minutes' | 'im.received_reactions' | 'ai.chat_requests_total' | 'tasks.created_audio_tasks' | 'tasks.completed_tasks' | 'socialnetwork.created_ai_projects' | 'im.sent_messages' | 'crm.closed_deals' | 'disk.created_boards' | 'bizproc.started_workflows' | 'stafftrack.checkins' | 'note.created_collections' | 'call.calls_count';

type WebViewerOptions = Pick<CardViewOptions, 'availableAssets' | 'reducedMotion' | 'shareDisabled' | 'devUseRawWelcome'> & {
	allTypes?: boolean;
	onCloseRequested?: () => void;
	onShare?: (screen: ViewerScreen) => void;
	onDownload?: (screen: ViewerScreen) => void;
	analytic?: ViewerAnalytic;
};

type CardViewOptions = MediaOptions & {
	shareDisabled?: boolean;
	welcomeMetricsCount?: number;
	devUseRawWelcome?: boolean;
	onStart?: () => void;
	onShare?: () => void;
	onDownload?: () => void;
	onClaimGift?: () => void;
};

type MediaOptions = {
	availableAssets?: ReadonlySet<string>;
	reducedMotion?: boolean;
};

type ViewerScreen = {
	kind: 'welcome';
	data: WelcomeDto;
} | {
	kind: 'metric';
	data: MetricDto;
} | {
	kind: 'avatar';
	data: AvatarDto;
} | {
	kind: 'gift';
	data: GiftDto;
};

type WelcomeDto = CardData;

type MetricDto = CardData & {
	cardId: string;
	typeId: MetricType;
};

type AvatarDto = CardData & {
	kind: 'final' | 'placeholder';
	cardId: string;
};

type GiftDto = CardData & {
	giftUrl?: string | null;
};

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

type DevScenariosOptions = {
	cards: RawCard[];
	userButton: HTMLButtonElement;
	developerButton: HTMLButtonElement;
	emptyButton: HTMLButtonElement;
	scenarioUrl: string;
	loadScenario?: (scenario: DevScenario) => Promise<unknown>;
	createViewer: (cards: RawCard[], options: DevViewerOptions) => DevViewer;
};

type DevScenario = 'all' | 'empty';

type DevViewerOptions = {
	section: 'dev';
	initiator: HTMLElement;
	allTypes: boolean;
	shareDisabled: boolean;
	devUseRawWelcome?: boolean;
};

type DevViewer = {
	show(): void;
	close(): void;
};

type MediaDto = {
	image: string;
	fallbackImage: string;
	video?: string;
};

type PublicCardDto = RawCard;

declare namespace BX.Intranet.NotifyBanner {
	function markAnnualSummaryOnShow(viewer: SummaryViewer): void;

	class WebViewer {
		constructor(cards: RawCard[], options?: WebViewerOptions);
		getContent(): HTMLElement;
		open(initiator?: HTMLElement | null): void;
		close(restoreFocus?: boolean): void;
		next(): void;
		previous(): void;
	}

	class DevScenarios {
		constructor(options: DevScenariosOptions);
		startUser(): Promise<void>;
		startAll(): Promise<void>;
		startEmpty(): Promise<void>;
		destroy(): void;
	}

	class PublicCard {
		static show(container: HTMLElement, dto: PublicCardDto): HTMLElement;
	}

	class AnnualSummary {
		constructor(cards: RawCard[], options?: WebViewerOptions & {
			initiator?: HTMLElement;
			section?: string;
			showOverlay?: boolean;
		});
		close(): void;
		show(): void;
		subscribe(eventName: string, callback: Parameters<BX.Main.Popup['subscribe']>[1]): void;
		next(): void;
		previous(): void;
	}
}
