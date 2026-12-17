// the entity data of the detail card the actions run on
type ActionsPanelModel = Record<string, unknown>;

// an item action of the detail card: the panel shows a button for each active one
type ActionsPanelAction = {
	id?: string;
	type?: string;
	title: string;
	onActiveCallback: (model?: ActionsPanelModel | null) => boolean;
	// resolves with the data the card reloads with, rejects with the errors to show
	onClickCallback: (model?: ActionsPanelModel | null) => Promise<unknown>;
};

type ActionsPanelProps = {
	actions: Array<ActionsPanelAction>;
	// the detail card sets it through setModel() before showing the panel
	model?: ActionsPanelModel | null;
	// what the actions are checked against to be shown
	item?: ActionsPanelModel | null;
	onActionStart: (action: ActionsPanelAction) => void;
	onActionSuccess: (action: ActionsPanelAction, data: unknown) => void;
	onActionFailure: (action: ActionsPanelAction, data: unknown) => void;
};

type ActionsPanelState = {
	visible: boolean;
};
