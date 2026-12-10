import { Type } from 'main.core';
import { NoteAvatarStack } from 'note.ui.avatar-stack';
import { ActivityDayKind, describeActivityTimestamp } from './format-date';
import { createHistoryMessages } from './messages';

export function toActivityTimestampSeconds(value)
{
	if (!Type.isStringFilled(value))
	{
		return null;
	}

	const ms = Date.parse(value);

	return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

export function buildActivityChipText(ts, phrases)
{
	const { kind, date, time } = describeActivityTimestamp(ts);
	const phrase = phrases[kind];

	return Type.isStringFilled(phrase) ? phrase.replace('#DATE#', date).replace('#TIME#', time) : '';
}

export const LastChangeChip = {
	name: 'NoteLastChangeChip',
	components: { NoteAvatarStack },
	props: {
		lastChange: { type: Object, default: null },
		createdAt: { type: String, default: null },
		messages: { type: Object, default: createHistoryMessages },
		interactive: { type: Boolean, default: true },
		showAuthors: { type: Boolean, default: true },
	},
	emits: ['open-history', 'avatar-click'],
	computed: {
		authors()
		{
			const authors = this.lastChange?.authors;

			return Array.isArray(authors) ? authors.map((author) => ({
				...author, avatar: author.avatar || author.photoUrl || null,
			})) : [];
		},
		authorsLabel()
		{
			return this.authors.map((author) => author.name).filter(Boolean).join(', ');
		},
		hasInfo()
		{
			return (this.authors.length > 0 || !this.interactive) && Type.isStringFilled(this.lastChange?.time);
		},
		text()
		{
			const ts = toActivityTimestampSeconds(this.hasInfo ? this.lastChange.time : this.createdAt);
			if (ts === null)
			{
				return this.hasInfo ? '' : this.messages.activityOpenHistory;
			}

			return buildActivityChipText(ts, this.hasInfo ? {
				[ActivityDayKind.Today]: this.messages.activityChangedToday,
				[ActivityDayKind.Yesterday]: this.messages.activityChangedYesterday,
				[ActivityDayKind.Date]: this.messages.activityChangedAtDate,
			} : {
				[ActivityDayKind.Today]: this.messages.activityCreatedToday,
				[ActivityDayKind.Yesterday]: this.messages.activityCreatedYesterday,
				[ActivityDayKind.Date]: this.messages.activityCreatedAtDate,
			});
		},
	},
	methods: {
		openHistory()
		{
			if (this.interactive)
			{
				this.$emit('open-history');
			}
		},
	},
	template: `
		<component :is="interactive ? 'button' : 'span'" :type="interactive ? 'button' : null"
			class="note-activity-line__chip" :class="{ 'note-activity-line__chip--static': !interactive }"
			:title="interactive ? messages.activityOpenHistory : null"
			data-testid="note-activity-chip" v-on="interactive ? { click: openHistory } : {}">
			<span class="note-activity-line__chip-text" data-testid="note-activity-chip-text">{{ text }}</span>
		</component>
		<template v-if="hasInfo && showAuthors && authors.length > 0">
			<span class="note-activity-line__chip-sep" aria-hidden="true">·</span>
			<NoteAvatarStack class="note-activity-line__chip-avatars"
				:class="{ 'note-activity-line__chip-avatars--static': !interactive }" :participants="authors"
				:avatars-clickable="interactive"
				:role="!interactive && authorsLabel ? 'img' : null"
				:aria-label="!interactive && authorsLabel ? authorsLabel : null"
				:menu-aria-label="messages.historyCoAuthorsTitle"
				@avatar-click="$emit('avatar-click', $event)"/>
		</template>
	`,
};
