/** The part of the in-app-url route context the opener reads. */
type MyCompanyOpenContext = {
	presentation?: { isModal(): boolean } | null,
	parentWidget?: LayoutWidget,
};

/** Where the section is opened from, for its analytics: see `my-company/analytics`. */
type MyCompanyOpenEntry = {
	entryPoint: string,
	/** Only with the entry from an aha-moment: the type of that moment. */
	ahaType?: string,
};

type MyCompanyOpenParams = {
	context?: MyCompanyOpenContext,
	/** Code of the section to highlight after opening; comes from the query string as a raw string. */
	highlight?: string,
	/** Whether the section may be opened in the default stack when the caller has none of its own. */
	canOpenInDefault?: boolean,
	/** Without it the opening of the section is not counted by analytics. */
	entry?: MyCompanyOpenEntry,
};

/** Parameters of the component of the section; a key without a value is left out. */
type MyCompanyComponentParams = {
	highlight?: string,
	entryPoint?: string,
	ahaType?: string,
};

export {
	MyCompanyComponentParams,
	MyCompanyOpenContext,
	MyCompanyOpenEntry,
	MyCompanyOpenParams,
};
