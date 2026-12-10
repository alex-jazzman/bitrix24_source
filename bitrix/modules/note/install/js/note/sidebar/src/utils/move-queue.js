// Two presses of the move shortcut within a third of a second used to give one move and two words
// about it: the second press was planned against the tree the first one had not changed yet, both
// asked for the same place, and the reader heard a move that never happened. So the moves go one
// after another - the next one starts on the tree the previous one left behind.
let chain: Promise<void> = Promise.resolve();

export function queueMove(task: () => Promise<void>): Promise<void>
{
	const done = chain.then(task, task);

	chain = done.catch(() => {});

	return done;
}
