import type { Ref } from "react";

export function PearlDocumentWatermark({ className = "" }: { className?: string }) {
  return (
    <img
      src="/SubMark%20Logo%20Transparent%20Burgandy.png"
      alt=""
      className={`pointer-events-none absolute left-1/2 top-1/2 z-0 h-[430px] w-[430px] -translate-x-1/2 -translate-y-1/2 object-contain opacity-[0.12] ${className}`}
    />
  );
}

export function PearlDocumentHeader() {
  return (
    <header className="flex items-center gap-5 border-b-2 border-[#6b1d2b] pb-4">
      <img
        src="/Primary%20Logo%20Transparent%20Burgandy.png"
        alt="Pearl Hijja and Umrah Services"
        className="h-[112px] w-[112px] shrink-0 object-contain"
      />
      <div className="flex-1 text-center">
        <div className="text-[28px] font-bold leading-tight text-[#6b1d2b]">Pearl Hijja &amp; Umrah Services</div>
        <div className="mt-1 text-sm italic text-[#6f5a5e]">Travel with confidence and comfort.</div>
        <div className="mt-2 text-[13px] leading-[1.55] text-[#2b1a1e]">
          <div><b className="text-[#6b1d2b]">Location:</b> Liberty Tower, Kampala Road, Opposite King Fahad Plaza</div>
          <div><b className="text-[#6b1d2b]">Office:</b> Level 4, Room B09 · Kampala, Uganda</div>
          <div><b className="text-[#6b1d2b]">Contact:</b> 0705447319 · 0702184524 · 0756505926</div>
        </div>
      </div>
    </header>
  );
}

export function PearlDocumentFooter({
  pageIndex,
  pageCount,
  footerRef,
  showPageNumber = true,
}: {
  pageIndex: number;
  pageCount: number;
  footerRef?: Ref<HTMLElement>;
  showPageNumber?: boolean;
}) {
  return (
    <footer ref={footerRef} className="absolute bottom-[58px] left-[68px] right-[68px] flex justify-between border-t-2 border-[#6b1d2b] pt-3 text-[11px] text-[#6f5a5e]">
      <span>Liberty Tower, Kampala Road, Opposite King Fahad Plaza</span>
      {showPageNumber && <span>Page {pageIndex + 1} of {pageCount}</span>}
      <span>www.pearlhijjaandumrah.com</span>
    </footer>
  );
}

