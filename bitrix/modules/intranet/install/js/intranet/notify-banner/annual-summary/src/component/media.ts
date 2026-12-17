import { Event } from 'main.core';
import { type MediaDto, type MetricType } from '../model/web-contract';

export const ASSET_PATH = '/bitrix/js/intranet/notify-banner/annual-summary/assets/';

export const METRIC_ART: Record<MetricType, string> = {
	'vibecodeconnector.cowork_active_minutes': 'tool-cowork',
	'im.received_reactions': 'tool-reactions',
	'ai.chat_requests_total': 'tool-bitrixgpt',
	'tasks.created_audio_tasks': 'tool-voice-tasks',
	'tasks.completed_tasks': 'tool-tasks-closed',
	'socialnetwork.created_ai_projects': 'tool-projects',
	'im.sent_messages': 'tool-messages',
	'crm.closed_deals': 'tool-crm',
	'disk.created_boards': 'tool-boards',
	'bizproc.started_workflows': 'tool-automation',
	'stafftrack.checkins': 'tool-checkin',
	'note.created_collections': 'tool-knowledge-base',
	'call.calls_count': 'tool-sync',
};

const avatarKeys = [
	'avatar-stub',
	'avatar-messages',
	'avatar-cowork',
	'avatar-reactions',
	'avatar-bitrixgpt',
	'avatar-voice-tasks',
	'avatar-tasks-closed',
	'avatar-projects',
	'avatar-crm',
	'avatar-boards',
	'avatar-automation',
	'avatar-checkin',
	'avatar-knowledge-base',
	'avatar-sync',
	'avatar-booking',
];

const mediaKeys = new Set([
	...Object.values(METRIC_ART),
	'cover',
	'gift',
	...avatarKeys,
]);

const iconKeys = new Set([
	'avicon-messages', 'avicon-stub', 'cover-logo', 'cover-tile', 'footer-2026-icon', 'footer-logo',
	'icon-automation', 'icon-bitrixgpt', 'icon-boards', 'icon-checkin', 'icon-cowork', 'icon-crm',
	'icon-gift', 'icon-knowledge-base', 'icon-messages', 'icon-projects', 'icon-reactions', 'icon-sync',
	'icon-tasks-closed', 'icon-voice-tasks',
]);

export const AVAILABLE_ASSETS: ReadonlySet<string> = new Set([
	...[...mediaKeys].map((key) => `${ASSET_PATH}video/${key}.mp4`),
	...Object.values(METRIC_ART).map((key) => `${ASSET_PATH}${key}.webp`),
	...['cover', 'gift', ...avatarKeys, 'banner-3d-crown', 'banner-bg-crown']
		.map((key) => `${ASSET_PATH}${key}.webp`),
	...[...iconKeys].map((key) => `${ASSET_PATH}figma-icons/${key}.svg`),
]);

export type MediaOptions = {
	availableAssets?: ReadonlySet<string>;
	reducedMotion?: boolean;
};

export function safeIconUrl(key: string): string | null
{
	return iconKeys.has(key) ? `${ASSET_PATH}figma-icons/${key}.svg` : null;
}

export function safeMediaUrl(value: string, video: boolean = false): string | null
{
	const prefix = video ? `${ASSET_PATH}video/` : ASSET_PATH;
	const extension = video ? '.mp4' : '.webp';
	if (!value.startsWith(prefix) || !value.endsWith(extension))
	{
		return null;
	}

	const key = value.slice(prefix.length, -extension.length);

	return mediaKeys.has(key) ? value : null;
}

export function cardMedia(card: { illustration: string }): MediaDto
{
	return {
		image: card.illustration,
		fallbackImage: card.illustration,
		video: card.illustration.startsWith(ASSET_PATH)
			? card.illustration.replace(ASSET_PATH, `${ASSET_PATH}video/`).replace(/\.webp$/, '.mp4') : undefined,
	};
}

export function createMedia(media: MediaDto, options: MediaOptions = {}): HTMLElement
{
	const slot = document.createElement('div');
	slot.className = 'intranet-annual-summary-v1__media';
	slot.dataset.testid = 'intranet-annual-summary-image-slot';
	slot.dataset.mediaState = 'missing';
	slot.setAttribute('aria-hidden', 'true');
	const available = (url: string | null): url is string => (
		url !== null && (options.availableAssets ?? AVAILABLE_ASSETS).has(url)
	);
	const primary = safeMediaUrl(media.image);
	const fallback = safeMediaUrl(media.fallbackImage);
	const imageUrl = available(primary) ? primary : fallback;
	if (!available(imageUrl))
	{
		return slot;
	}

	const image = document.createElement('img');
	image.dataset.testid = 'intranet-annual-summary-image';
	image.alt = '';
	image.draggable = false;
	const showMissing = (): void => {
		image.remove();
		slot.dataset.mediaState = 'missing';
	};
	Event.bind(image, 'error', () => {
		if (available(fallback) && image.getAttribute('src') !== fallback)
		{
			image.src = fallback;
		}
		else
		{
			showMissing();
		}
	});
	image.src = imageUrl;
	slot.dataset.mediaState = 'image';
	slot.append(image);

	const reducedMotion = options.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const videoUrl = media.video ? safeMediaUrl(media.video, true) : null;
	if (!reducedMotion && available(videoUrl))
	{
		const video = document.createElement('video');
		video.muted = true;
		video.autoplay = true;
		video.loop = true;
		video.playsInline = true;
		video.poster = imageUrl;
		video.setAttribute('aria-hidden', 'true');
		const restoreImage = (): void => {
			video.remove();
			slot.dataset.mediaState = image.parentElement === slot ? 'image' : 'missing';
		};
		Event.bind(video, 'error', restoreImage, { once: true });
		Event.bind(video, 'playing', () => {
			slot.dataset.mediaState = 'video';
		}, { once: true });
		video.src = videoUrl;
		slot.append(video);
		video.play().catch(restoreImage);
	}

	return slot;
}
