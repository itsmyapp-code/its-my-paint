"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useMemo, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { getJobs, getDecoratorSettings } from "@/lib/firestore";
import { Job, DecoratorSettings } from "@/lib/models";
import { matchesQuery } from "@/lib/search";

interface PaintUsage {
  key: string; // manufacturer-colourName
  manufacturer: string;
  colourName: string;
  colourCode?: string;
  range?: string;
  finish: string;
  jobs: {
    jobName: string;
    jobId: string;
    area: string;
    what: string;
  }[];
}

export default function InventoryPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-bg-base">
        <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <InventoryContent />
    </Suspense>
  );
}

function InventoryContent() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const isPrintMode = searchParams.get("print") === "true";
  const printKey = searchParams.get("key");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [settings, setSettings] = useState<DecoratorSettings | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [reportFilter, setReportFilter] = useState<string | null>(null);

  const paintUsageData = useMemo(() => {
    const usageMap: Record<string, PaintUsage> = {};

    jobs.forEach(job => {
      job.paintSpecs.forEach(spec => {
        // Create a unique key for the paint combination
        // Using colourName and manufacturer as the primary identity
        const key = `${spec.manufacturer}-${spec.colourName}`.toLowerCase().replace(/\s+/g, '-');
        
        if (!usageMap[key]) {
          usageMap[key] = {
            key,
            manufacturer: spec.manufacturer,
            colourName: spec.colourName,
            colourCode: spec.colourCode,
            range: spec.range,
            finish: spec.finish,
            jobs: []
          };
        }

        usageMap[key].jobs.push({
          jobName: job.name,
          jobId: job.id || "",
          area: spec.area,
          what: spec.what
        });
      });
    });

    // Convert to array and sort by usage count or name
    return Object.values(usageMap).sort((a, b) => b.jobs.length - a.jobs.length);
  }, [jobs]);

  const filteredUsage = useMemo(() => {
    return paintUsageData.filter((usage) =>
      matchesQuery(
        [
          usage.colourName,
          usage.manufacturer,
          usage.range,
          usage.finish,
          ...usage.jobs.flatMap((j) => [j.jobName, j.area, j.what]),
        ],
        searchTerm
      )
    );
  }, [paintUsageData, searchTerm]);

  const fetchData = async () => {
    try {
      const [allJobs, decoratorSettings] = await Promise.all([
        getJobs(),
        getDecoratorSettings(user!.uid)
      ]);
      setJobs(allJobs);
      if (decoratorSettings) {
        setSettings(decoratorSettings);
        if (decoratorSettings.logoUrl) {
          try {
            const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(decoratorSettings.logoUrl)}`;
            const response = await fetch(proxyUrl);
            const blob = await response.blob();
            const reader = new FileReader();
            reader.onloadend = () => setLogoDataUrl(reader.result as string);
            reader.readAsDataURL(blob);
          } catch (e) { console.error("Logo fetch failed", e); }
        }
      }
    } catch (error) {
      console.error("Error fetching jobs for inventory:", error);
    } finally {
      setFetching(false);
    }
  };

  const handleDownloadPDF = async (filterKey: string | null = null) => {
    setIsGenerating(true);
    
    try {
      // Small delay to let the UI update
      await new Promise(resolve => setTimeout(resolve, 500));

      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const element = document.getElementById('inventory-report-render');
      
      if (!element) return;

      // Nuclear option: Scan all elements and replace oklab/oklch with RGB
      // html2canvas fails on modern color functions
      const elements = element.querySelectorAll('*');

      elements.forEach((el: any) => {
        const style = window.getComputedStyle(el);
        ['color', 'backgroundColor', 'borderColor'].forEach(prop => {
          const val = (style as any)[prop];
          if (val && (val.includes('oklab') || val.includes('oklch'))) {
            // Force a simple color based on common classes if possible, or fallback to black/white
            if (el.classList.contains('text-brand')) el.style[prop] = '#F59E0B';
            else if (el.classList.contains('bg-brand')) el.style[prop] = '#F59E0B';
            else if (el.classList.contains('text-gray-900')) el.style[prop] = '#111827';
            else if (el.classList.contains('text-gray-500')) el.style[prop] = '#6b7280';
            else el.style[prop] = prop === 'backgroundColor' ? 'transparent' : '#111827';
          }
        });
      });

      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: `Inventory_Report_${new Date().toISOString().split('T')[0]}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true, 
          logging: false,
          letterRendering: true,
          allowTaint: true
        },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };

      await html2pdf().from(element).set(opt).save();
    } catch (error) {
      console.error("PDF generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    } else if (user) {
      fetchData();
    }
  }, [user, loading, router]);

  // Handle auto-printing when in print mode
  useEffect(() => {
    if (isPrintMode && !fetching && paintUsageData.length > 0) {
      const timer = setTimeout(() => {
        handleDownloadPDF(printKey);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isPrintMode, fetching, paintUsageData, printKey]);

  if (loading || fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-base">
        <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto flex flex-col">
      <style jsx global>{`
        #inventory-report-render, #inventory-report-render * {
          color-scheme: light !important;
          /* Strip all modern color spaces which break html2canvas */
          --color-brand: #F59E0B !important;
          --color-gray-50: #f9fafb !important;
          --color-gray-100: #f3f4f6 !important;
          --color-gray-200: #e5e7eb !important;
          --color-gray-300: #d1d5db !important;
          --color-gray-400: #9ca3af !important;
          --color-gray-500: #6b7280 !important;
          --color-gray-600: #4b5563 !important;
          --color-gray-700: #374151 !important;
          --color-gray-800: #1f2937 !important;
          --color-gray-900: #111827 !important;
          
          color: inherit;
          background-color: transparent;
        }

        #inventory-report-render {
          background-color: white !important;
          color: #111827 !important;
          font-family: sans-serif !important;
          width: 210mm;
          min-height: 297mm;
          margin: 0 auto;
          padding: 20mm !important;
          box-sizing: border-box !important;
        }

        #inventory-report-render .text-gray-900 { color: #111827 !important; }
        #inventory-report-render .text-gray-600 { color: #4b5563 !important; }
        #inventory-report-render .text-gray-500 { color: #6b7280 !important; }
        #inventory-report-render .text-gray-400 { color: #9ca3af !important; }
        #inventory-report-render .text-brand { color: #F59E0B !important; }
        
        #inventory-report-render .bg-gray-50 { background-color: #f9fafb !important; }
        #inventory-report-render .bg-brand { background-color: #F59E0B !important; }
        #inventory-report-render .border-brand { border-color: #F59E0B !important; }
        #inventory-report-render .border-gray-100 { border-color: #f3f4f6 !important; }

        .inventory-item {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          border: 1px solid #e5e7eb !important;
          margin-bottom: 20px !important;
          background-color: white !important;
          width: 100% !important;
        }
      `}</style>

      {/* Generating Overlay */}
      {isGenerating && (
        <div className="fixed inset-0 z-[200] bg-white/85 backdrop-blur-sm flex flex-col items-center justify-center print-hidden">
          <div className="w-16 h-16 border-4 border-brand border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-xl font-bold text-slate-900 uppercase tracking-tight">Generating PDF...</p>
        </div>
      )}

      {/* Header */}
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 print-hidden">
        <div className="flex items-center gap-3">
          <Link href="/" className="w-10 h-10 flex items-center justify-center rounded-xl bg-white hover:bg-slate-100 border border-slate-200 transition-all text-slate-700">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Paint Usage Inventory
            </h1>
            <p className="text-slate-500 text-sm">All paints used across your projects</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="hidden md:block relative">
            <input
              type="text"
              placeholder="Search colour, brand, job, or area..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-72 bg-white border border-slate-300 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-all"
            />
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <button 
            onClick={() => router.push("/inventory?print=true")}
            disabled={isGenerating}
            className="bg-brand hover:bg-brand-hover text-white font-semibold py-2.5 px-5 rounded-xl transition-all shadow-xs flex items-center gap-2 text-sm cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
            Export PDF
          </button>
        </div>
      </header>

      {/* Conditionally Render Dashboard or Report */}
      {isPrintMode ? (
        <div className="bg-white min-h-screen">
          <div className="max-w-[210mm] mx-auto p-4 flex justify-between items-center print-hidden mb-4 sticky top-0 bg-gray-100/80 backdrop-blur z-50 rounded-xl">
            <Link 
              href="/inventory"
              className="text-gray-600 font-bold flex items-center gap-2 hover:text-gray-900 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              CLOSE PREVIEW
            </Link>
            <div className="flex items-center gap-4">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                {isGenerating ? "GENERATING PDF..." : "REPORT PREVIEW"}
              </span>
              <button 
                onClick={() => handleDownloadPDF(printKey)}
                disabled={isGenerating}
                className="bg-brand text-bg-base font-bold py-2 px-4 rounded-lg text-sm"
              >
                DOWNLOAD AGAIN
              </button>
            </div>
          </div>

          <div id="inventory-report-render" className="shadow-2xl mb-20 bg-white">
            <div className="flex justify-between items-start border-b-2 border-brand pb-8 mb-8 w-full">
              <div className="flex-1 pr-4">
                {(logoDataUrl || settings?.logoUrl) && (
                  <div className="relative w-32 h-32 mb-4">
                    <img 
                      src={logoDataUrl || settings?.logoUrl} 
                      alt="Logo" 
                      crossOrigin="anonymous"
                      className="w-full h-full object-contain object-left" 
                    />
                  </div>
                )}
                <h1 className="text-3xl font-black text-gray-900 mb-1 break-words">{settings?.businessName || "Paint Usage Inventory"}</h1>
                <p className="text-gray-500 font-medium">Specification Inventory Report</p>
              </div>
              <div className="text-right text-sm shrink-0">
                <h2 className="text-brand font-black text-xl mb-4 uppercase tracking-tight">Product Inventory</h2>
                <div className="space-y-1 text-gray-600 font-medium">
                  <p>Generated: {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  {settings?.email && <p>{settings.email}</p>}
                  {settings?.website && <p>{settings.website}</p>}
                </div>
              </div>
            </div>

            <div className="space-y-8">
              {paintUsageData
                .filter(usage => !printKey || usage.key === printKey)
                .map((usage) => (
                <div key={usage.key} className="inventory-item border border-gray-200 rounded-2xl p-6 bg-white">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-4">
                      <div 
                        className="w-16 h-16 rounded-xl border border-gray-200 shadow-sm"
                        style={{ backgroundColor: usage.colourCode || '#f3f4f6' }}
                      />
                      <div>
                        <h3 className="text-xl font-black text-gray-900 uppercase leading-tight">{usage.colourName}</h3>
                        <p className="text-sm font-bold text-brand uppercase tracking-tighter">{usage.manufacturer}</p>
                      </div>
                    </div>
                    <div className="bg-gray-50 border border-gray-100 px-4 py-1.5 rounded-full">
                      <p className="text-[10px] font-black text-gray-900 uppercase">{usage.jobs.length} Project Applications</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Product Details</p>
                      <p className="text-xs text-gray-700">Range: <span className="font-bold text-gray-900">{usage.range || 'N/A'}</span></p>
                      <p className="text-xs text-gray-700">Finish: <span className="font-bold text-gray-900">{usage.finish}</span></p>
                    </div>
                    <div className="bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Colour Specs</p>
                      <p className="text-xs text-gray-700">Ref: <span className="font-mono text-gray-900">{usage.colourCode || 'N/A'}</span></p>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Usage History</p>
                    <div className="space-y-2">
                      {usage.jobs.map((j, idx) => (
                        <div key={idx} className="flex justify-between items-baseline py-2 border-b border-gray-50 last:border-0 gap-4">
                          <p className="text-xs font-bold text-gray-900 uppercase shrink-0">{j.jobName}</p>
                          <p className="text-[10px] text-gray-500 uppercase text-right leading-tight">
                            {j.area} <span className="mx-1 text-gray-300">•</span> {j.what}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-12 pt-8 border-t border-gray-100 flex justify-between items-end">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Report Platform</p>
                <p className="text-sm font-bold text-gray-900 uppercase">itsmypaint Professional</p>
              </div>
              <p className="text-[10px] text-gray-400 uppercase font-medium">Page Specification Analysis</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <main className="flex-1 print-hidden">
            {/* Search for mobile */}
            <div className="md:hidden mb-6 relative">
              <input
                type="text"
                placeholder="Search colour, brand, job, or area..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            {filteredUsage.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredUsage.map((usage) => (
                  <div key={usage.key} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col hover:border-brand/50 transition-all">
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div 
                          className="w-12 h-12 rounded-xl border border-slate-300 shadow-xs shrink-0"
                          style={{ backgroundColor: usage.colourCode || '#f1f5f9' }}
                        />
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900 leading-snug break-words">{usage.colourName}</h3>
                          <p className="text-xs font-semibold text-brand">{usage.manufacturer}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button 
                          onClick={() => router.push(`/inventory?print=true&key=${usage.key}`)}
                          className="p-2 bg-amber-50 text-brand rounded-lg border border-amber-200 hover:bg-brand hover:text-white transition-colors cursor-pointer"
                          title="Download PDF for this colour"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </button>
                        <span className="bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200 text-xs font-bold text-slate-700">
                          {usage.jobs.length} {usage.jobs.length === 1 ? "use" : "uses"}
                        </span>
                      </div>
                    </div>

                    <div className="mb-4 flex flex-wrap gap-1.5">
                      {usage.range && (
                        <span className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                          Range: <span className="font-semibold text-slate-900">{usage.range}</span>
                        </span>
                      )}
                      <span className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                        Finish: <span className="font-semibold text-slate-900">{usage.finish}</span>
                      </span>
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-100">
                      <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Used On</h4>
                      <div className="space-y-1.5">
                        {usage.jobs.map((j, idx) => (
                          <Link 
                            key={`${j.jobId}-${idx}`} 
                            href={`/report/${j.jobId}`}
                            className="flex items-center justify-between group/item hover:bg-slate-50 p-2 rounded-xl transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 group-hover/item:text-brand transition-colors truncate">{j.jobName}</p>
                              <p className="text-xs text-slate-500 truncate">{j.area} · {j.what}</p>
                            </div>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400 group-hover/item:text-brand transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-slate-300">
                <p className="text-base font-medium text-slate-500">No paint usage data found matching your search.</p>
              </div>
            )}
          </main>

          <footer className="mt-12 pt-6 border-t border-slate-200 text-center">
            <p className="text-xs font-medium text-slate-400">
              itsmypaint Inventory Analysis · {new Date().getFullYear()}
            </p>
          </footer>
        </>
      )}
    </div>
  );
}
