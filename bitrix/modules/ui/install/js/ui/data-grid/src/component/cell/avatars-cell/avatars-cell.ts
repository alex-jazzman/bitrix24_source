import { Loc, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { type AvatarsValue, type UserValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';
import { MAX_PHOTOS, PhotoStack } from '../photo-stack/photo-stack';

import './avatars-cell.css';

export type AvatarPillKind = 'heads' | 'members';

/** A pill of the cell: the photos it shows, the people «+N» counts and the people it has in all. */
export type AvatarPill = {
	kind: AvatarPillKind,
	users: UserValue[],
	more: number,
	count: number,
};

const LABEL_BY_KIND: { [kind in AvatarPillKind]: string } = {
	heads: 'UI_DATA_GRID_AVATARS_HEADS',
	members: 'UI_DATA_GRID_AVATARS_MEMBERS',
};

const toCount = (value: number | undefined): number => {
	return Type.isNumber(value) && value > 0 ? Math.floor(value) : 0;
};

function makePill(kind: AvatarPillKind, users: UserValue[] | undefined, more: number | undefined): AvatarPill
{
	const people = Type.isArray(users) ? users : [];
	const counted = toCount(more);

	return {
		kind,
		users: people.slice(0, MAX_PHOTOS),
		more: counted + Math.max(0, people.length - MAX_PHOTOS),
		count: people.length + counted,
	};
}

/** The pills of a value, the heads first; a pill with nobody in it is left out. */
export function getAvatarPills(value: AvatarsValue | null): AvatarPill[]
{
	if (!Type.isPlainObject(value))
	{
		return [];
	}

	return [makePill('heads', value.heads, value.headsMore), makePill('members', value.members, value.membersMore)]
		.filter((pill: AvatarPill): boolean => pill.count > 0);
}

/**
 * People as photos in two pills: the heads of a group in a green pill, each with a crown, then its
 * members. A pill shows three photos at most and counts the rest in «+N»; it is read by its name
 * and the number of its people.
 */
export const AvatarsCell = defineComponent({
	name: 'UiDataGridAvatarsCell',
	components: {
		PhotoStack,
	},
	props: cellProps,
	computed: {
		pills(): AvatarPill[]
		{
			return getAvatarPills(Type.isPlainObject(this.value) ? this.value as AvatarsValue : null);
		},
	},
	methods: {
		pillLabel(pill: AvatarPill): string
		{
			return Loc.getMessage(LABEL_BY_KIND[pill.kind], { '#COUNT#': String(pill.count) }) ?? '';
		},
	},
	template: `
		<div
			v-if="pills.length > 0"
			class="ui-data-grid-avatars-cell"
			:data-testid="'ui-data-grid-avatars-' + rowId + '-' + column.id"
		>
			<span
				v-for="pill in pills"
				:key="pill.kind"
				class="ui-data-grid-avatars-cell__pill"
				:class="'--' + pill.kind"
				role="group"
				:aria-label="pillLabel(pill)"
				:data-testid="'ui-data-grid-avatars-' + pill.kind + '-' + rowId + '-' + column.id"
			>
				<PhotoStack v-if="pill.users.length > 0" :users="pill.users" :crowned="pill.kind === 'heads'"/>
				<span
					v-if="pill.more > 0"
					class="ui-text --2xs ui-data-grid-avatars-cell__more"
					aria-hidden="true"
				>+{{ pill.more }}</span>
			</span>
		</div>
	`,
});
