import { type Assignment } from '../../const/types';

/**
 * The list of hand-outs of a set, kept the way the server answers with it: an employee and whether
 * the hand-out still acts. A hand-out that lost its subordination stays in the list on purpose - the
 * head is the one who sees it as void and takes it back, and nothing is cleaned up behind their back.
 */

export function hasAssignment(assignments: Assignment[], userId: number): boolean
{
	return assignments.some((assignment: Assignment) => assignment.userId === userId);
}

/** A hand-out just made is a hand-out to a subordinate: the server let it through by that very check. */
export function addAssignment(assignments: Assignment[], userId: number): Assignment[]
{
	if (userId <= 0 || hasAssignment(assignments, userId))
	{
		return assignments;
	}

	return [...assignments, { userId, isSubordinate: true }];
}

export function removeAssignment(assignments: Assignment[], userId: number): Assignment[]
{
	return hasAssignment(assignments, userId)
		? assignments.filter((assignment: Assignment) => assignment.userId !== userId)
		: assignments
	;
}

/** The hand-outs that act no more: the employee is no longer a direct subordinate of the head. */
export function voidAssignments(assignments: Assignment[]): Assignment[]
{
	return assignments.filter((assignment: Assignment) => !assignment.isSubordinate);
}
