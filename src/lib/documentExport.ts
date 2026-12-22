export function prepareDocumentPageClone(clonedDocument: Document, pageIndex: number): void {
  const clonedCard = clonedDocument.getElementById("a4-document-preview-card");
  if (clonedCard) {
    clonedCard.style.display = "block";
    clonedCard.style.overflow = "visible";
  }

  const clonedViewport = clonedDocument.getElementById("a4-document-preview-viewport");
  if (clonedViewport) {
    clonedViewport.style.display = "block";
    clonedViewport.style.height = "auto";
    clonedViewport.style.overflow = "visible";
    clonedViewport.style.padding = "0";
  }

  const clonedPages = clonedDocument.getElementById("a4-document-preview-pages");
  if (clonedPages) {
    clonedPages.style.display = "block";
    clonedPages.style.width = "794px";
    clonedPages.style.margin = "0";
    clonedPages.style.padding = "0";
  }

  const clonedPage = clonedDocument.querySelector<HTMLElement>(`[data-page-index="${pageIndex}"]`);
  if (!clonedPage) return;
  clonedPage.classList.remove("shadow-xl");
  clonedPage.style.width = "794px";
  clonedPage.style.height = "1123px";

  const clonedArticle = clonedPage.querySelector<HTMLElement>("article");
  if (!clonedArticle) return;
  clonedArticle.style.transform = "none";
  clonedArticle.style.width = "794px";
  clonedArticle.style.height = "1123px";

  const clonedBody = clonedPage.querySelector<HTMLElement>("[data-document-page-body]");
  if (clonedBody) clonedBody.style.overflow = "visible";
}
