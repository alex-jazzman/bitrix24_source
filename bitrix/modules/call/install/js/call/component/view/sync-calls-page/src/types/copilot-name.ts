// The name of the AI assistant depends on the region of the portal, and only the server knows it: the
// view layer is given the name and never asks for it.
export type CopilotName = string;

// The provider and the consumer live in different extensions, so the key is declared once here.
export const CopilotNameKey = 'copilotName';
