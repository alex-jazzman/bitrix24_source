import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Alert, AlertDesign } from 'ui.system.alert';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import { resolveMigratorLink, SOURCE_TYPE_LANDING, SOURCE_TYPE_WIKI } from '../constants';
import { type MigratorOptions, type SourcesScreenState } from '../type';

export type SourcesScreenHandlers = {
	migrator: ?MigratorOptions,
	onPick: (sourceType: string) => void,
	onMigratorOpen: () => void,
};

const TILE_ARTS = Object.freeze({
	[SOURCE_TYPE_WIKI]: renderWikiArt,
	[SOURCE_TYPE_LANDING]: renderLandingArt,
});

export function renderSourcesScreen(state: SourcesScreenState, handlers: SourcesScreenHandlers): HTMLElement
{
	const container = Tag.render`<div class="note-import-screen note-import-screen-sources"></div>`;

	if (Type.isStringFilled(state.errorMessage))
	{
		container.append(renderError(state.errorMessage));
	}

	const migratorLink = resolveMigratorLink(handlers.migrator);
	const sources = state.sources ?? [];

	if (sources.length === 0 && migratorLink === 'none')
	{
		container.append(Tag.render`
			<div class="note-import-muted" data-testid="note-import-sources-empty">
				${Text.encode(Loc.getMessage('NOTE_IMPORT_SOURCES_EMPTY'))}
			</div>
		`);

		return container;
	}

	container.append(Tag.render`
		<div class="note-import-sources-lead">${Text.encode(Loc.getMessage('NOTE_IMPORT_SOURCES_SUBTITLE'))}</div>
	`);

	if (sources.length > 0)
	{
		const tiles = Tag.render`<div class="note-import-source-tiles"></div>`;
		sources.forEach((source) => {
			tiles.append(renderTile(source, state.pendingSourceType, handlers.onPick));
		});
		container.append(tiles);
	}

	if (migratorLink !== 'none')
	{
		if (sources.length > 0)
		{
			container.append(Tag.render`<hr class="note-import-sources-divider">`);
		}

		container.append(renderMigratorCard(migratorLink, handlers));
	}

	return container;
}

// The screen is built anew on a pick and on its refusal: the focus goes back to the tile it was pressed on,
// or, should the tile be gone, to the refusal itself.
export function focusPickedSource(root: ?ParentNode, sourceType: string): void
{
	const tile = root?.querySelector(`.note-import-source-tile[data-testid="note-import-source-${sourceType}"]`);
	const target = tile ?? root?.querySelector('[data-testid="note-import-source-error"]');
	target?.focus();
}

function renderError(message: string): HTMLElement
{
	const alert = new Alert({
		design: AlertDesign.tintedAlert,
		content: message,
	});

	return Tag.render`
		<div role="alert" tabindex="-1" data-testid="note-import-source-error">${alert.render()}</div>
	`;
}

function renderTile(
	source: Object,
	pendingSourceType: string | null,
	onPick: (sourceType: string) => void,
): HTMLElement
{
	const description = source.descriptionKey ? Loc.getMessage(source.descriptionKey) : '';
	const renderArt = TILE_ARTS[source.id];
	const tile = Tag.render`
		<button
			type="button"
			class="note-import-source-tile ${source.tileClass}"
			data-testid="note-import-source-${source.id}"
		>
			<span class="note-import-source-tile__pic" aria-hidden="true">${renderArt ? renderArt() : ''}</span>
			<span class="note-import-source-tile__text">
				<span class="note-import-source-tile__title">${Text.encode(source.label ?? '')}</span>
				<span class="note-import-source-tile__description">${Text.encode(description ?? '')}</span>
			</span>
		</button>
	`;

	// Not `disabled`: a disabled button drops the focus the keyboard pressed it with, and the screen is
	// built again while the check goes on.
	const blocked = Type.isStringFilled(pendingSourceType);
	if (blocked)
	{
		Dom.attr(tile, 'aria-disabled', 'true');
		if (pendingSourceType === source.id)
		{
			Dom.attr(tile, 'aria-busy', 'true');
		}
	}

	Event.bind(tile, 'click', () => {
		if (!blocked)
		{
			onPick(source.id);
		}
	});

	return tile;
}

function renderMigratorCard(migratorLink: 'link' | 'ask', handlers: SourcesScreenHandlers): HTMLElement
{
	const action = migratorLink === 'link'
		? Tag.render`
			<div class="note-import-migrator__action">
				${renderMigratorButton(handlers.migrator.url, handlers.onMigratorOpen)}
			</div>
		`
		: Tag.render`
			<div class="note-import-migrator__ask">
				${Text.encode(Loc.getMessage('NOTE_IMPORT_MIGRATOR_ASK_ADMIN'))}
			</div>
		`;

	return Tag.render`
		<div class="note-import-migrator" data-testid="note-import-migrator">
			<div class="note-import-migrator__body">
				<h3 class="note-import-migrator__question">
					${Text.encode(Loc.getMessage('NOTE_IMPORT_MIGRATOR_QUESTION'))}
				</h3>
				<div class="note-import-migrator__text">
					${Text.encode(Loc.getMessage('NOTE_IMPORT_MIGRATOR_TEXT'))}
				</div>
				${action}
			</div>
			<span class="note-import-migrator__pic" aria-hidden="true">${renderMigratorArt()}</span>
		</div>
	`;
}

// A plain link to the app page: the slider must not take it over, the page opens in a new tab.
function renderMigratorButton(url: string, onOpen: () => void): HTMLElement
{
	const text = Loc.getMessage('NOTE_IMPORT_MIGRATOR_OPEN');
	const button = new Button({
		size: ButtonSize.MEDIUM,
		style: AirButtonStyle.OUTLINE,
		useAirDesign: true,
		text,
		link: url,
		props: {
			target: '_blank',
			rel: 'noopener',
			// The visible text comes first in the name, then the warning about the new tab.
			'aria-label': Loc.getMessage('NOTE_IMPORT_MIGRATOR_OPEN_NEW_TAB_ARIA', { '#TEXT#': text }),
			'data-slider-ignore-autobinding': 'true',
		},
		dataset: { testid: 'note-import-migrator-open' },
		onclick: () => {
			onOpen();
		},
	});

	return button.render();
}

function renderIcon(icon: ?string): HTMLElement | string
{
	if (!icon)
	{
		return '';
	}

	return new Icon({ icon }).render();
}

// The pictures are drawn of plain blocks on the design tokens: they follow the theme and need no images.
function renderLines(widths: Array<number>, modifier: string = ''): HTMLElement
{
	const lines = Tag.render`<span class="note-import-art__lines"></span>`;
	widths.forEach((width, index) => {
		const accent = modifier && index === widths.length - 1 ? ` --${modifier}` : '';
		const line = Tag.render`<span class="note-import-art__line${accent}"></span>`;
		Dom.style(line, 'width', `${width}%`);
		lines.append(line);
	});

	return lines;
}

function renderBaseCard(): HTMLElement
{
	return Tag.render`
		<span class="note-import-art__window note-import-art__base">
			<span class="note-import-art__base-head">
				${renderIcon(Outline.LIBRARY_BASE)}
				${renderLines([100])}
			</span>
			${renderLines([90, 60, 45], 'accent')}
		</span>
	`;
}

function renderWikiArt(): HTMLElement
{
	return Tag.render`
		<span class="note-import-art --wiki">
			<span class="note-import-art__window note-import-art__page">
				<span class="note-import-art__bar"><i></i><i></i><i></i><b></b></span>
				<span class="note-import-art__page-body">
					${renderLines([80, 55, 40])}
					${renderLines([100, 90, 70])}
				</span>
			</span>
			<svg class="note-import-art__arrow" viewBox="0 0 64 40" fill="none">
				<path d="M3 26 C 16 40, 40 38, 56 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 5"/>
				<path d="M48 11 L 57 10 L 58 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
			</svg>
			${renderBaseCard()}
		</span>
	`;
}

function renderLandingArt(): HTMLElement
{
	const chips = Tag.render`<span class="note-import-art__chips"></span>`;
	[70, 85, 60].forEach((width) => {
		chips.append(Tag.render`
			<span class="note-import-art__chip">${renderIcon(Outline.FILE)}${renderLines([width])}</span>
		`);
	});

	return Tag.render`
		<span class="note-import-art --landing">
			${chips}
			${renderBaseCard()}
		</span>
	`;
}

// Another service, the app of the Marketplace that moves it, and the knowledge base it arrives in.
function renderMigratorArt(): HTMLElement
{
	return Tag.render`
		<span class="note-import-art --migrator">
			<span class="note-import-art__window note-import-art__service">
				<span class="note-import-art__bar"><i></i><i></i><i></i></span>
				<span class="note-import-art__service-body">${renderLines([85, 60, 70, 45], 'green')}</span>
			</span>
			<span class="note-import-art__link"></span>
			<span class="note-import-art__badge">${renderIcon(Outline.MARKET)}</span>
			${renderBaseCard()}
		</span>
	`;
}
