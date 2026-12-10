import {
	type CoveredDepartment,
	type QuotaRow,
	type RecipientChip,
	type RecipientEntity,
} from '../quota-list/types';

// A chip together with the employees it was resolved into at the moment it was added.
type ChipEntry = {
	chip: RecipientChip,
	userIds: number[],
};

/**
 * The key a chip is known by, the one the server answers a resolved chip under: an employee by
 * their id, a department by its id and whether its subdepartments are reached too.
 */
export function toRecipientKey(entity: RecipientEntity): string
{
	if (entity.entityType === 'user')
	{
		return `user:${entity.entityId}`;
	}

	return `department:${entity.entityId}:${entity.includeNested ? 1 : 0}`;
}

function toSnapshotKey(department: CoveredDepartment): string
{
	return `department-snapshot:${department.id}:${department.includeNested ? 1 : 0}`;
}

/**
 * The recipients of one assignment: the chips of the field and the employees each of them stands
 * for, counted once however many chips name them.
 *
 * Every chip keeps the employees it was resolved into when it was added. A department that gains
 * an employee afterwards does not widen the selection behind the back of the administrator, and a
 * department drawn out of selected rows stands for those rows alone.
 *
 * Fields are plain on purpose - the wizard holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class QuotaRecipientSelection
{
	entries: ChipEntry[] = [];
	excludedUserIds: number[] = [];

	/**
	 * The selection an edit of rows marked in the list starts from. A department the rows take in
	 * whole is shown as one chip; everybody else as a chip of their own. Nobody outside the rows is
	 * ever added: a department is folded into a chip only where all its members were marked, and
	 * the chip holds only them.
	 */
	static fromRows(rows: QuotaRow[], covered: CoveredDepartment[]): QuotaRecipientSelection
	{
		const selection = new QuotaRecipientSelection();
		const selectedIds = new Set<number>(rows.map((row: QuotaRow): number => row.userId));
		const foldedIds = new Set<number>();

		// The widest departments first, so that a department inside a subtree already folded adds
		// no chip of its own.
		const departments = [...covered].sort(
			(left: CoveredDepartment, right: CoveredDepartment): number => right.userIds.length - left.userIds.length,
		);

		for (const department of departments)
		{
			const members = [...new Set(department.userIds)];
			const isWhollySelected = members.length > 0
				&& members.every((userId: number): boolean => selectedIds.has(userId));
			const addsAnybody = members.some((userId: number): boolean => !foldedIds.has(userId));

			if (!isWhollySelected || !addsAnybody)
			{
				continue;
			}

			selection.addChip(
				{
					key: toSnapshotKey(department),
					kind: 'department-snapshot',
					title: department.name,
					includeNested: department.includeNested,
				},
				members,
			);
			members.forEach((userId: number): void => {
				foldedIds.add(userId);
			});
		}

		for (const row of rows)
		{
			if (foldedIds.has(row.userId))
			{
				continue;
			}

			selection.addChip(
				{
					key: toRecipientKey({ entityType: 'user', entityId: row.userId, includeNested: false }),
					kind: 'user',
					title: row.userName,
					includeNested: false,
				},
				[row.userId],
			);
		}

		return selection;
	}

	/**
	 * Adds a chip with the employees it was resolved into. A chip added again replaces the one of
	 * the same key: it was resolved anew, and its old members are not kept beside the new ones.
	 */
	addChip(chip: RecipientChip, userIds: number[]): void
	{
		const entry: ChipEntry = { chip: { ...chip }, userIds: [...new Set(userIds)] };
		const index = this.entries.findIndex((existing: ChipEntry): boolean => existing.chip.key === chip.key);

		this.entries = index === -1
			? [...this.entries, entry]
			: this.entries.map((existing: ChipEntry, position: number): ChipEntry => (
				position === index ? entry : existing
			));
	}

	// Takes a chip away; an employee another chip names stays selected.
	removeChip(key: string): void
	{
		this.entries = this.entries.filter((entry: ChipEntry): boolean => entry.chip.key !== key);
	}

	// Leaves employees out of the selection whatever chips name them - the ones the assignment
	// cannot reach, as the preview named them.
	exclude(userIds: number[]): void
	{
		this.excludedUserIds = [...new Set([...this.excludedUserIds, ...userIds])];
	}

	// The employees the assignment goes to, each of them once, in the order the chips name them.
	get userIds(): number[]
	{
		const excluded = new Set<number>(this.excludedUserIds);
		const unique = new Set<number>();

		for (const entry of this.entries)
		{
			for (const userId of entry.userIds)
			{
				if (!excluded.has(userId))
				{
					unique.add(userId);
				}
			}
		}

		return [...unique];
	}

	get count(): number
	{
		return this.userIds.length;
	}

	// Whether some employee is named by more than one chip and so is counted fewer times than named.
	get hasOverlap(): boolean
	{
		const excluded = new Set<number>(this.excludedUserIds);
		const named = this.entries.reduce(
			(total: number, entry: ChipEntry): number => total + entry.userIds.filter(
				(userId: number): boolean => !excluded.has(userId),
			).length,
			0,
		);

		return named > this.count;
	}

	get chips(): RecipientChip[]
	{
		return this.entries.map((entry: ChipEntry): RecipientChip => ({ ...entry.chip }));
	}
}
