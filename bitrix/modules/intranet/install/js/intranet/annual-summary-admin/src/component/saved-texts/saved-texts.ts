import { Dom, Loc, Tag } from 'main.core';
import { Headline, Text } from 'ui.system.typography';
import { type SavedCard, type UserSummary } from '../../model/summary/types';
import './saved-texts.css';

type TextField = { key: string, value: string | null };

export class SavedTexts
{
	render(summary: UserSummary): HTMLElement
	{
		const root = Tag.render`<section class="intranet-annual-summary-texts"></section>`;
		Dom.append(this.#heading('h3', 'SAVED_TEXTS'), root);
		const cards = new Map(summary.cards.map((card) => [card.type, card]));
		const tools = summary.winnerCodes.map((code) => cards.get(code));
		const intro = cards.get('intro');
		const avatar = cards.get('avatar');
		const prediction = cards.get('prediction');
		const hasAvatar = Boolean(avatar?.title && avatar?.description);
		if (
			!tools.some((card) => card?.title || card?.statistic || card?.description)
			&& !intro?.description && !hasAvatar && !prediction?.description && !prediction?.theme
		)
		{
			const empty = this.#text(this.#message('TEXTS_EMPTY'));
			Dom.attr(empty, 'data-testid', 'intranet-annual-summary-texts-empty');
			Dom.append(empty, root);

			return root;
		}

		if (tools.length > 0)
		{
			Dom.append(this.#renderTools(summary, cards), root);
		}

		if (intro?.description)
		{
			Dom.append(this.#personalCard(intro, 'INTRO_TEXT', [
				{ key: 'TEXT_DESCRIPTION', value: intro.description },
			]), root);
		}

		if (avatar?.title && avatar.description)
		{
			Dom.append(this.#personalCard(avatar, 'AVATAR_TEXT', [
				{ key: 'TEXT_AVATAR_NAME', value: avatar.title },
				{ key: 'TEXT_DESCRIPTION', value: avatar.description },
			]), root);
		}

		if (prediction?.description || prediction?.theme)
		{
			Dom.append(this.#personalCard(prediction, 'PREDICTION_TEXT', [
				{ key: 'TEXT_DESCRIPTION', value: prediction.description ?? this.#message('TEXTS_EMPTY') },
				{ key: 'TEXT_THEME', value: prediction.theme },
			]), root);
		}

		return root;
	}

	#renderTools(summary: UserSummary, cards: Map<string, SavedCard>): HTMLElement
	{
		const block = Tag.render`<section data-testid="intranet-annual-summary-saved-tools"></section>`;
		Dom.append(this.#heading('h4', 'TOOL_TEXTS'), block);
		const metrics = new Map(summary.metrics.map((metric) => [metric.code, metric]));
		for (const code of summary.winnerCodes)
		{
			const metric = metrics.get(code);
			const card = cards.get(code);
			if (metric)
			{
				Dom.append(this.#card(code, metric.name, [
					{ key: 'TEXT_TITLE', value: card?.title ?? null },
					{ key: 'TEXT_STATISTIC', value: card?.statistic ?? null },
					{ key: 'TEXT_DESCRIPTION', value: card?.description || null },
				], 'h5'), block);
			}
		}

		return block;
	}

	#personalCard(card: SavedCard, key: string, fields: TextField[]): HTMLElement
	{
		return this.#card(card.type, this.#message(key), fields, 'h4');
	}

	#card(type: string, title: string, fields: TextField[], heading: 'h4' | 'h5'): HTMLElement
	{
		const block = Tag.render`<section class="intranet-annual-summary-texts__card"></section>`;
		Dom.attr(block, 'data-card-type', type);
		const name = Headline.render(title, { tag: heading, size: 'xs', accent: true });
		Dom.append(name, block);
		const values = fields.filter((field) => field.value !== null);
		if (values.length === 0)
		{
			Dom.append(this.#text(this.#message('TEXTS_EMPTY')), block);
		}
		else
		{
			const list = Tag.render`<dl></dl>`;
			for (const field of values)
			{
				const label = Text.render(this.#message(field.key), { tag: 'dt', size: 'sm' });
				const value = Text.render(field.value ?? '', {
					tag: 'dd',
					size: 'sm',
					className: 'intranet-annual-summary-texts__value',
				});
				Dom.append(label, list);
				Dom.append(value, list);
			}
			Dom.append(list, block);
		}

		return block;
	}

	#heading(tag: 'h3' | 'h4', key: string): HTMLElement
	{
		return Headline.render(this.#message(key), {
			tag,
			size: tag === 'h3' ? 'sm' : 'xs',
			accent: true,
		});
	}

	#text(value: string): HTMLElement
	{
		return Text.render(value, { tag: 'p', size: 'sm' });
	}

	#message(key: string): string
	{
		return Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '';
	}
}
