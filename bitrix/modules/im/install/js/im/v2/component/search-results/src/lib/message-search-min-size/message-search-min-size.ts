// API-01 refuses a shorter query by a constant of its own (`MessageSearchQuery::MIN_QUERY_LENGTH`) and
// PRD SC-003 fixes the same figure. The portal setting behind `getMinTokenSize()` sizes the fulltext
// token of the chat index and says nothing about this contract: tied to it, a portal configured above
// three would hold back a query the server accepts and the section would never appear at all.
const SERVER_MIN_QUERY_SIZE = 3;

export const getMessageSearchMinSize = (): number => {
	return SERVER_MIN_QUERY_SIZE;
};
