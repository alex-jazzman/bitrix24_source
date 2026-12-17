export const HELP_ARTICLE_CODE = '20732764';

export function getHelpArticleRedirect(): string
{
	return `redirect=detail&code=${HELP_ARTICLE_CODE}`;
}

export function showHelpArticle(): void
{
	top.BX.Helper?.show(getHelpArticleRedirect());
}
