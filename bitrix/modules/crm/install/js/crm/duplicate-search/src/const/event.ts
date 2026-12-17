// Names of the in-page events the extension raises for itself. They exist so that
// `infrastructure/pull` can reach `application` without either importing the other: the dependency
// matrix (architecture.md § 3) allows no edge between those two layers in either direction.
export const EventName = Object.freeze({
	RunFinished: 'crm:duplicate-search:run-finished',
});
