import { Type } from 'main.core';

import { type RawCard, type ReadySummaryDto } from '../../model/web-contract';
import { type ViewerScreen } from '../../model/viewer-state';

const METRIC_TYPES = new Set([
	'vibecodeconnector.cowork_active_minutes',
	'im.received_reactions',
	'ai.chat_requests_total',
	'tasks.created_audio_tasks',
	'tasks.completed_tasks',
	'socialnetwork.created_ai_projects',
	'im.sent_messages',
	'crm.closed_deals',
	'disk.created_boards',
	'bizproc.started_workflows',
	'stafftrack.checkins',
	'note.created_collections',
	'call.calls_count',
]);

export function validateCards(cards: unknown): asserts cards is RawCard[]
{
	requireValid(Type.isArray(cards));
	for (const card of cards as unknown[])
	{
		validateCard(card);
	}
}

export function mapCard(card: RawCard): ViewerScreen
{
	validateCard(card);
	switch (card.type)
	{
		case 'welcome':
		case 'gift':
		{
			const { type, ...data } = card;

			return { kind: type, data } as ViewerScreen;
		}

		case 'avatar':
		{
			const { type, ...data } = card;

			return {
				kind: type,
				data: {
					...data,
					cardId: type,
					kind: data.illustration.endsWith('/avatar-stub.webp') ? 'placeholder' : 'final',
				},
			};
		}

		default:
		{
			const { type, ...data } = card;

			return { kind: 'metric', data: { ...data, cardId: type, typeId: type } };
		}
	}
}

export function mapCards(cards: RawCard[], allTypes: boolean = false): ReadySummaryDto
{
	requireValid(Type.isArray(cards));
	const screens = cards.map(mapCard);
	const welcome = screens.find((screen) => screen.kind === 'welcome');
	const avatar = screens.find((screen) => screen.kind === 'avatar');
	const gift = screens.find((screen) => screen.kind === 'gift');
	if (!welcome || !avatar || !gift)
	{
		throw new TypeError('Incomplete annual summary cards');
	}
	const ordinaryCards = allTypes ? cards.filter((card) => card.type !== 'avatar') : cards;
	requireValid(new Set(ordinaryCards.map((card) => card.type)).size === ordinaryCards.length);
	const avatars = screens.filter((screen) => screen.kind === 'avatar').map((screen) => screen.data);
	if (allTypes)
	{
		requireValid(new Set(avatars.map((item) => item.illustration)).size === avatars.length);
		if (avatars.length > 1)
		{
			for (const item of avatars)
			{
				item.cardId = `avatar:${item.illustration}`;
			}
		}
	}
	const metrics = screens.filter((screen) => screen.kind === 'metric').map((screen) => screen.data);

	return {
		welcome: welcome.data,
		cards: allTypes ? metrics : metrics.slice(0, 5),
		avatar: avatar.data,
		...(allTypes ? { avatars } : {}),
		gift: gift.data,
	};
}

function validateCard(value: unknown): asserts value is RawCard
{
	requireValid(Type.isPlainObject(value));
	const card = value as Record<string, unknown>;
	requireValid(['welcome', 'avatar', 'gift'].includes(card.type as string) || METRIC_TYPES.has(card.type as string));
	requireValid(['title', 'description', 'illustration'].every((field) => Type.isString(card[field])));
	for (const field of ['subtitle', 'bestMonthDescription'])
	{
		requireValid(card[field] === null || Type.isString(card[field]));
	}
	validateUrl(card.illustration);
	if (card.type === 'gift' && card.giftUrl !== undefined && card.giftUrl !== null)
	{
		validateGiftUrl(card.giftUrl);
	}
}

function validateGiftUrl(value: unknown): void
{
	requireValid(Type.isString(value));
	try
	{
		const url = new URL(value as string);
		requireValid(
			['https://offers.bitrix24.ru', 'https://offers.bitrix24.by'].includes(url.origin)
			&& url.pathname === '/offers'
			&& url.username === '' && url.password === '',
		);
	}
	catch
	{
		throw new TypeError('Invalid annual summary gift URL');
	}
}

function validateUrl(value: unknown): void
{
	requireValid(Type.isString(value));
	const url = value as string;
	if (url === '')
	{
		return;
	}

	requireValid(!/[\s<>"'\\]/u.test(url));
	if (url.startsWith('/'))
	{
		requireValid(/^\/(?!\/)[a-zA-Z0-9/_.-]+$/.test(url) && !url.split('/').includes('..'));

		return;
	}

	try
	{
		const parsed = new URL(url);
		requireValid(parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '');
	}
	catch
	{
		throw new TypeError('Invalid annual summary card');
	}
}

function requireValid(condition: boolean): void
{
	if (!condition)
	{
		throw new TypeError('Invalid annual summary card');
	}
}
