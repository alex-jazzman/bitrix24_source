/** Opens the new editor on a template of the catalogue; the link names the catalogue as the entry point. */
export function openTemplateEditor(templateId: number): void
{
	window.open(`/bizprocdesigner/editor/?from=templates&ID=${encodeURIComponent(templateId)}`, '_blank');
}
