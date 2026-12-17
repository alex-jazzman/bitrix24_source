import { Dom, Event, Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import {
	type AvatarDto, type GiftDto, type MediaDto, type MetricDto, type WelcomeDto,
} from '../model/web-contract';
import { AVAILABLE_ASSETS, cardMedia, createMedia, safeIconUrl, type MediaOptions } from './media';
import { renderMetricSubtitle } from './metric-subtitle';
import './card-view.css';

export type CardDescriptor = { kind: 'welcome'; data: WelcomeDto }
	| { kind: 'metric'; data: MetricDto }
	| { kind: 'avatar'; data: AvatarDto }
	| { kind: 'gift'; data: GiftDto };

export type CardViewOptions = MediaOptions & {
	shareDisabled?: boolean;
	welcomeMetricsCount?: number;
	devUseRawWelcome?: boolean;
	onStart?: () => void;
	onShare?: () => void;
	onDownload?: () => void;
	onClaimGift?: () => void;
};

const PREFIX = 'intranet-annual-summary-v1';

function element(tag: string, className: string, text?: string, testId?: string): HTMLElement
{
	const node = document.createElement(tag);
	node.className = `${PREFIX}__${className}`;

	if (text !== undefined)
	{
		node.textContent = text;
	}

	if (testId)
	{
		node.dataset.testid = `intranet-annual-summary-${testId}`;
	}

	return node;
}

function message(key: string): string
{
	return Loc.getMessage(`INTRANET_ANNUAL_SUMMARY_${key}`) ?? '';
}

function welcomeDescription(metricsCount: number): string
{
	return metricsCount === 0
		? message('2026_WELCOME_DESCRIPTION_EMPTY')
		: Loc.getMessagePlural('INTRANET_ANNUAL_SUMMARY_2026_WELCOME_DESCRIPTION', metricsCount, {
			'#COUNT#': String(metricsCount),
		}) ?? '';
}

function welcomeNote(): string
{
	const dateFormat = DateTimeFormat.getFormat('FORMAT_DATE');

	return Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_WELCOME_NOTE', {
		'#DATE_FROM#': DateTimeFormat.format(dateFormat, new Date(2026, 0, 1)),
		'#DATE_TO#': DateTimeFormat.format(dateFormat, new Date(2026, 10, 30)),
	}) ?? '';
}

function welcomeCopy(data: WelcomeDto, options: CardViewOptions): { title: string; description: string }
{
	return options.devUseRawWelcome
		? { title: data.title, description: data.description }
		: { title: message('2026_WELCOME_TITLE'), description: welcomeDescription(options.welcomeMetricsCount ?? 0) };
}

function button(text: string, testId: string, action?: () => void): HTMLButtonElement
{
	const node = element('button', 'button', text, testId) as HTMLButtonElement;
	node.type = 'button';
	if (action)
	{
		Event.bind(node, 'click', action);
	}

	return node;
}

function actions(options: CardViewOptions): HTMLElement
{
	const row = element('div', 'actions', undefined, 'share-row');
	const share = button(message('2026_SHARE'), 'share', options.onShare);
	share.disabled = options.shareDisabled === true;
	const download = button('', 'download', options.onDownload);
	Dom.addClass(download, `${PREFIX}__download`);
	download.setAttribute('aria-label', message('2026_ARIA_DOWNLOAD'));
	const downloadIcon = element('span', 'download-icon');
	downloadIcon.setAttribute('aria-hidden', 'true');
	download.append(downloadIcon);
	row.append(share, download);

	return row;
}

function icon(key: string, className: string, options: MediaOptions, alt: string = ''): HTMLElement
{
	const url = safeIconUrl(key);
	if (url === null || !(options.availableAssets ?? AVAILABLE_ASSETS).has(url))
	{
		return element('span', className, alt);
	}

	const image = element('img', className) as HTMLImageElement;
	image.src = url;
	image.alt = alt;
	image.draggable = false;
	Event.bind(image, 'error', () => {
		image.replaceWith(element('span', className, alt));
	}, { once: true });

	return image;
}

function brand(variant: 'cover' | 'footer', options: MediaOptions): HTMLElement
{
	const name = message('2026_ARIA_BRAND');
	if (name === 'Битрикс24')
	{
		return icon(`${variant}-logo`, 'brand', options, name);
	}

	const logo = element('span', 'brand', name);
	logo.setAttribute('aria-label', name);

	return logo;
}

function createFrame(descriptor: CardDescriptor, media: MediaDto, options: CardViewOptions): HTMLElement
{
	const frame = element('div', 'frame', undefined, 'screen');
	Dom.addClass(frame, PREFIX);
	frame.dataset.screenKind = descriptor.kind === 'avatar' && descriptor.data.kind === 'placeholder'
		? 'placeholder' : descriptor.kind;
	frame.dataset.fontState = 'missing-tt-travels';
	const background = createMedia(media, { ...options, reducedMotion: true });
	background.className = `${PREFIX}__background`;
	background.dataset.testid = 'intranet-annual-summary-background';
	background.querySelector('img')?.removeAttribute('data-testid');
	frame.append(background, element('div', 'shade'));

	return frame;
}

export function createCardView(descriptor: CardDescriptor, options: CardViewOptions = {}): HTMLElement
{
	const media = cardMedia(descriptor.data);
	const frame = createFrame(descriptor, media, options);
	const card = element('article', 'card', undefined, 'card');
	Dom.addClass(card, `${PREFIX}__card--${descriptor.kind}`);
	const image = createMedia(media, options);
	const body = element('div', 'body');
	const text = element('div', 'text');

	switch (descriptor.kind)
	{
		case 'welcome':
		{
			const { title, description } = welcomeCopy(descriptor.data, options);
			const head = element('div', 'welcome-head');
			head.append(brand('cover', options), icon('cover-tile', 'cover-tile', options));
			head.append(element('h1', 'title', title, 'title'));
			body.append(element('p', 'description', description, 'description'));
			if (!options.devUseRawWelcome)
			{
				body.append(element('p', 'welcome-note', welcomeNote(), 'welcome-note'));
			}
			body.append(image, button(message('2026_START'), 'start', options.onStart));
			card.append(head, body);
			break;
		}

		case 'metric':
		{
			frame.dataset.cardId = descriptor.data.cardId;
			frame.dataset.metricType = descriptor.data.typeId;
			const label = element('div', 'label', undefined, 'metric-label');
			const value = element('span', 'label-value', undefined, 'metric-subtitle');
			renderMetricSubtitle(value, descriptor.data.subtitle ?? '');
			label.append(value);
			const header = element('div', 'header');
			header.append(label, element('h2', 'title', descriptor.data.title, 'title'));
			text.append(header);

			const description = descriptor.data.description;
			if (description !== '')
			{
				text.append(element('p', 'description', description, 'description'));
			}

			body.append(text, actions(options));
			card.append(image, body);
			break;
		}

		case 'avatar':
		{
			frame.dataset.cardId = descriptor.data.cardId;
			frame.dataset.avatarKind = descriptor.data.kind;
			const header = element('div', 'header');
			const name = element('h2', 'title', descriptor.data.title, 'avatar-name');
			Dom.addClass(name, `${PREFIX}__avatar-name`);
			const label = element('div', 'label', undefined, 'title');
			const avatarIcon = descriptor.data.kind === 'placeholder' ? 'avicon-stub' : 'avicon-messages';
			label.append(
				icon(avatarIcon, 'label-icon', options),
				document.createTextNode(descriptor.data.subtitle || message('2026_AVATAR_LABEL')),
			);
			header.append(label, name);
			text.append(header);
			text.append(element('p', 'description', descriptor.data.description, 'description'));
			body.append(text, actions(options));
			card.append(image, body);
			break;
		}

		case 'gift':
		{
			const label = element('div', 'gift-label');
			label.append(icon('icon-gift', 'gift-icon', options), document.createTextNode(message('2026_GIFT_LABEL')));
			text.append(label);
			text.append(element('h2', 'title', descriptor.data.title, 'title'));
			const offer = element('div', 'offer', undefined, 'gift-offer');
			offer.append(element('h2', 'title', message('2026_GIFT_TITLE'), 'gift-offer-title'));
			const offerBody = element('div', 'body');
			offerBody.append(element('p', 'description', message('2026_GIFT_DESCRIPTION')));
			const claim = button(message('2026_GIFT_BUTTON'), 'gift-action', options.onClaimGift);
			offerBody.append(claim);
			offer.append(offerBody);
			card.append(text, offer, image);
			break;
		}

		default:
			throw new TypeError('Unknown annual summary card');
	}

	frame.append(card);
	if (descriptor.kind !== 'welcome')
	{
		const footer = element('footer', 'footer', undefined, 'footer');
		const season = element('span', 'season');
		season.append(icon('footer-2026-icon', 'season-icon', options), document.createTextNode('2026'));
		footer.append(brand('footer', options), season);
		frame.append(footer);
	}

	return frame;
}
