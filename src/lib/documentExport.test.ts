import { describe, expect, it } from "vitest";
import { prepareDocumentPageClone } from "./documentExport";

describe("document export clone", () => {
  it("makes a responsive-hidden preview renderable at the export viewport size", () => {
    const clonedDocument = document.implementation.createHTMLDocument();
    clonedDocument.body.innerHTML = `
      <section id="a4-document-preview-card" class="hidden xl:block overflow-hidden">
        <div id="a4-document-preview-viewport">
          <div id="a4-document-preview-pages">
            <div class="a4-preview-page shadow-xl" data-page-index="0">
              <article style="transform: scale(.5)">
                <div data-document-page-body style="overflow: hidden"></div>
              </article>
            </div>
          </div>
        </div>
      </section>
    `;

    prepareDocumentPageClone(clonedDocument, 0);

    expect(clonedDocument.getElementById("a4-document-preview-card")?.style.display).toBe("block");
    expect(clonedDocument.getElementById("a4-document-preview-card")?.style.overflow).toBe("visible");
    expect(clonedDocument.getElementById("a4-document-preview-viewport")?.style.overflow).toBe("visible");
    expect(clonedDocument.querySelector(".a4-preview-page")?.classList.contains("shadow-xl")).toBe(false);
    expect(clonedDocument.querySelector<HTMLElement>("article")?.style.transform).toBe("none");
    expect(clonedDocument.querySelector<HTMLElement>("article")?.style.width).toBe("794px");
    expect(clonedDocument.querySelector<HTMLElement>("[data-document-page-body]")?.style.overflow).toBe("visible");
  });
});
