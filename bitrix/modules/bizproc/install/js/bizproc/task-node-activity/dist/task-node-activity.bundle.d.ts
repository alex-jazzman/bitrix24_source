/* eslint-disable */
type TaskNodeActivityParameters = {
	/** Values of the properties of the node, as the dialog hands them to the form. */
	currentValues: Record<string, unknown>;
	/** Container of the constructor of every structured property, by the name of the property. */
	domElementIds: Record<string, string>;
	/** Holder of a standard control a constructor shows in place of one of its own, by logical name. */
	controlIds: Record<string, string>;
	runtimeData: Record<string, unknown>;
};

declare namespace BX.Bizproc {
	/**
	 * The constructors of the structured properties of the node (DTO-01) inside the ordinary settings form
	 * of an activity. One application per property: the application owns the hidden input its property is
	 * saved through, so a property whose constructor does not exist yet still reaches the form with the
	 * value the dialog was opened with. What more than one property is built from - the buttons, the mode of
	 * the response fields, the deadline switch - the class keeps in a state of its own and hands to every
	 * application. The standard controls the dialog rendered for the constructors are handed over the same
	 * way: a control belongs to the form and outlives the constructor that shows it.
	 */
	class TaskNodeActivity {
		constructor(parameters: TaskNodeActivityParameters);
		init(): void;
		/**
		 * The event asks every constructor of the open form to leave, and the form releases its resources both
		 * on a node switch and on closing, so leaving twice has to be harmless.
		 */
		unmount(): void;
	}
}
