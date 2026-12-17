export type MetricType = 'vibecodeconnector.cowork_active_minutes'
	| 'im.received_reactions'
	| 'ai.chat_requests_total'
	| 'tasks.created_audio_tasks'
	| 'tasks.completed_tasks'
	| 'socialnetwork.created_ai_projects'
	| 'im.sent_messages'
	| 'crm.closed_deals'
	| 'disk.created_boards'
	| 'bizproc.started_workflows'
	| 'stafftrack.checkins'
	| 'note.created_collections'
	| 'call.calls_count';

export type MediaDto = {
	image: string;
	fallbackImage: string;
	video?: string;
};

export type CardData = {
	title: string;
	description: string;
	illustration: string;
	subtitle: string | null;
	bestMonthDescription: string | null;
	signedUserId?: string;
	signedType?: string;
};

export type MetricDto = CardData & {
	cardId: string;
	typeId: MetricType;
};

export type AvatarDto = CardData & {
	kind: 'final' | 'placeholder';
	cardId: string;
};

export type WelcomeDto = CardData;
export type GiftDto = CardData & { giftUrl?: string | null };

export type ReadySummaryDto = {
	cards: MetricDto[];
	welcome: WelcomeDto;
	avatar: AvatarDto;
	avatars?: AvatarDto[];
	gift: GiftDto;
};

export type RawCard = CardData & {
	type: MetricType | 'welcome' | 'avatar' | 'gift';
	giftUrl?: string | null;
};
