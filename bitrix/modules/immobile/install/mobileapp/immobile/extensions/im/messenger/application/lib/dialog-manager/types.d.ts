/**
 * Facts of a single openDialog invocation, read once from DialogOpenContext and handed to the
 * nested strategies. Conditions of the strategies are written over these fields alone, which is
 * what makes them mutually exclusive regardless of the order of the strategy list.
 */
declare type NestedStrategyFacts = {
	isProjectOrChildOfProject: boolean,
	isChannelComment: boolean,
	// the parent a caller declared in the options of the open — never taken from the chat model,
	// so opening the same chat by its address alone raises nothing under it
	parentChatIdFromOptions: number | null,
	// the ready address of that parent, when the caller knows it
	parentDialogId: string | null,
}
