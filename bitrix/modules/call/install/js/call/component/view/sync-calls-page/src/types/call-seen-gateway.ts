// The port of the write command of the journal: the view layer declares what it needs, the composition root decides
// who satisfies it. Kept apart from CallHistoryGateway on purpose: there a page is asked for, here a command is sent
// and nothing comes back.
//
// The identifiers are numbers, the way the model of a row carries them. A refusal is a state and not an exception of
// the caller: the promise is handed back, but whoever asked does not wait for it. An empty batch never reaches the
// port -- the caller drops it before the call.
export type CallSeenGateway = {
	markAsSeen: (rowIds: number[]) => Promise<void>;
};
