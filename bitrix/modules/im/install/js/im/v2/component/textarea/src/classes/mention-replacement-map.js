import { Utils } from 'im.v2.lib.utils';

type MentionTextToInsert = string;
export type MentionReplacements = {[textToReplace: string]: MentionTextToInsert};

const CHAT_MENTION_CODE = 'chat';
const MENTION_BOUNDARY = '\u2063';

export class MentionReplacementMap
{
	#replacements: MentionReplacements = {};
	#mentionTextByUserId: Map<string, string> = new Map();

	set(map: MentionReplacements): void
	{
		this.#replacements = map;
		this.#mentionTextByUserId.clear();
	}

	add(
		textToReplace: string,
		textToInsert: string,
		mentionedUserId: string | number | null = null,
	): MentionReplacements
	{
		this.#replacements[textToReplace] = textToInsert;

		if (mentionedUserId)
		{
			this.#mentionTextByUserId.set(mentionedUserId.toString(), textToReplace);
		}

		return this.#replacements;
	}

	// Boundaries persist with the draft and distinguish an inserted name from ordinary text.
	addBounded(text: string, bbCode: string, userId: string | number): string
	{
		let token = `${MENTION_BOUNDARY}${text}${MENTION_BOUNDARY}`;
		while (this.#replacements[token] && this.#replacements[token] !== bbCode)
		{
			token = `${MENTION_BOUNDARY}${token}${MENTION_BOUNDARY}`;
		}
		this.add(token, bbCode, userId);

		return token;
	}

	hasMentionOfUser(text: string, userId: string | number): boolean
	{
		const mentionText = this.#mentionTextByUserId.get(userId.toString());

		return Boolean(mentionText) && text.includes(mentionText);
	}

	getAll(): MentionReplacements
	{
		return { ...this.#replacements };
	}

	apply(text: string): string
	{
		const names = Object.keys(this.#replacements).filter(Boolean).sort((a, b) => b.length - a.length);
		const pattern = names.map((name) => name.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')).join('|');
		// One pass keeps a shorter name from rewriting another mention or the generated BBCode.
		const result = names.length > 0
			? text.replaceAll(new RegExp(pattern, 'g'), (name) => this.#replacements[name])
			: text;

		return result.replaceAll(MENTION_BOUNDARY, '');
	}

	extract(text: string): MentionReplacements
	{
		const mentions = {};
		const mentionRegExp = /\[(?<type>user|chat)=(?<dialogId>\w+)](?<mentionText>.*?)\[\/(user|chat)]/gi;

		const matches = text.matchAll(mentionRegExp);
		for (const match of matches)
		{
			const { mentionText } = match.groups;
			let { type: mentionType, dialogId } = match.groups;

			mentionType = mentionType.toLowerCase();
			if (mentionType === CHAT_MENTION_CODE)
			{
				dialogId = `${mentionType}${dialogId}`;
			}

			mentions[mentionText] = Utils.text.getMentionBbCode(dialogId, mentionText);
		}

		return mentions;
	}

	clear(): void
	{
		this.#replacements = {};
		this.#mentionTextByUserId.clear();
	}
}
