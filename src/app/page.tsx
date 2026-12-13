"use client";

import Image from "next/image";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getJobs, updateJob } from "@/lib/firestore";
import { Job, PaintSpec } from "@/lib/models";
import { searchJobs } from "@/lib/search";
import JobModal from "@/components/JobModal";

type StatusTab = "all" | "active" | "completed" | "archive";
type DisplayMode = "cards" | "table";

function formatDate(dateVal?: Date | string): string {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusBadgeClasses(status: Job["status"]): string {
  switch (status) {
    case "active":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "pending":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "completed":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "archive":
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function Swatch({ colourCode, size = "md" }: { colourCode?: string; size?: "sm" | "md" }) {
  const dims = size === "sm" ? "w-7 h-7 rounded-lg" : "w-9 h-9 rounded-xl";
  if (colourCode) {
    return (
      <div
        className={`${dims} border border-slate-300 shrink-0 shadow-xs`}
        style={{ backgroundColor: colourCode }}
        title={colourCode}
      />
    );
  }
  return (
    <div
      className={`${dims} border border-slate-200 bg-slate-100 text-slate-400 shrink-0 flex items-center justify-center`}
      title="No hex colour set"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
      </svg>
    </div>
  );
}

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [allJobs, setAllJobs] = useState<Job[]>([]);
  const [fetching, setFetching] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState("");
  const [view, setView] = useState<StatusTab>("all");
  const [displayMode, setDisplayMode] = useState<DisplayMode>("cards");

  const fetchData = async () => {
    try {
      const all = await getJobs();
      setAllJobs(all);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    } else if (user) {
      fetchData();
    }
  }, [user, loading, router]);

  const isSearching = searchTerm.trim().length > 0;

  const counts = useMemo(() => {
    return {
      all: allJobs.length,
      active: allJobs.filter((j) => j.status === "active" || j.status === "pending").length,
      completed: allJobs.filter((j) => j.status === "completed").length,
      archive: allJobs.filter((j) => j.status === "archive").length,
    };
  }, [allJobs]);

  // When searching, search across ALL statuses so a user never misses a completed/archived job!
  const searchResults = useMemo(() => {
    const baseJobs = isSearching
      ? allJobs
      : allJobs.filter((job) => {
          if (view === "all") return true;
          if (view === "active") return job.status === "active" || job.status === "pending";
          if (view === "completed") return job.status === "completed";
          return job.status === "archive";
        });

    return searchJobs(baseJobs, searchTerm);
  }, [allJobs, view, searchTerm, isSearching]);

  const flatSpecRows = useMemo(() => {
    const rows: { job: Job; spec: PaintSpec }[] = [];
    for (const { job, matchingSpecs } of searchResults) {
      for (const spec of matchingSpecs) {
        rows.push({ job, spec });
      }
    }
    return rows;
  }, [searchResults]);

  const totalMatchingSpecs = useMemo(
    () => searchResults.reduce((acc, r) => acc + r.matchingSpecs.length, 0),
    [searchResults]
  );

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-base">
        <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const openNewJobModal = () => {
    setSelectedJob(undefined);
    setIsModalOpen(true);
  };

  const openEditJobModal = (job: Job) => {
    setSelectedJob(job);
    setIsModalOpen(true);
  };

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : "U";

  return (
    <div className="min-h-screen bg-bg-base text-text-main">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="relative w-10 h-10 rounded-xl overflow-hidden shadow-xs border border-border-subtle">
              <Image
                src="/its-my-paint.png"
                alt="itsmypaint logo"
                fill
                className="object-cover"
                priority
              />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">
              itsmy<span className="text-brand">paint</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-amber-50 text-brand"
            >
              Jobs
            </Link>
            <Link
              href="/inventory"
              className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Paint Inventory
            </Link>
            <Link
              href="/settings"
              className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Settings
            </Link>
            <Link
              href="/help"
              className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Help
            </Link>
            {user.email === "martin@cozens.me.uk" && (
              <Link
                href="/developer"
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                Import / Export
              </Link>
            )}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 relative">
            <button
              onClick={openNewJobModal}
              className="hidden sm:inline-flex items-center gap-1.5 bg-brand hover:bg-brand-hover text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              New Job
            </button>

            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 border border-border-subtle transition-colors cursor-pointer"
              aria-label="Account & Menu"
            >
              <div className="relative h-8 w-8 rounded-full bg-brand text-white flex items-center justify-center font-bold text-sm overflow-hidden">
                {user.photoURL ? (
                  <Image src={user.photoURL} alt="Profile" fill className="object-cover" />
                ) : (
                  <span>{userInitial}</span>
                )}
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Dropdown Menu */}
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute top-12 right-0 w-56 bg-white border border-slate-200 rounded-2xl shadow-lg p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-xs text-slate-500">Signed in as</p>
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.email}</p>
                  </div>
                  <Link
                    href="/inventory"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Paint Inventory
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Business Settings
                  </Link>
                  <Link
                    href="/help"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Help &amp; Support
                  </Link>
                  <Link
                    href="/developer"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    CSV Import / Export
                  </Link>
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button
                      onClick={() => import("@/lib/firebase").then((m) => m.auth?.signOut())}
                      className="w-full text-left px-3 py-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
        {/* Search & Quick Action Card */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 md:p-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search property, area, surface, colour, or brand (e.g. Lauriston House - Outside)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-3.5 pl-12 pr-11 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  aria-label="Clear search"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
              )}
            </div>
            <button
              onClick={openNewJobModal}
              className="sm:hidden w-full bg-brand hover:bg-brand-hover text-white font-semibold py-3.5 px-6 rounded-xl transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              New Job
            </button>
          </div>

          {isSearching && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="text-slate-600">
                Found{" "}
                <span className="font-bold text-slate-900">{searchResults.length}</span>{" "}
                {searchResults.length === 1 ? "job" : "jobs"} with{" "}
                <span className="font-bold text-brand">{totalMatchingSpecs}</span>{" "}
                matching paint {totalMatchingSpecs === 1 ? "spec" : "specs"} across all statuses.
              </p>
              <button
                onClick={() => setSearchTerm("")}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          )}
        </section>

        {/* Filter Tabs + View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 p-1 bg-white border border-slate-200 rounded-xl w-fit shadow-2xs">
            {(
              [
                { id: "all", label: "All Jobs", count: counts.all },
                { id: "active", label: "Active", count: counts.active },
                { id: "completed", label: "Completed", count: counts.completed },
                { id: "archive", label: "Archived", count: counts.archive },
              ] as { id: StatusTab; label: string; count: number }[]
            ).map((tab) => {
              const isSelected = !isSearching && view === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setView(tab.id);
                    if (isSearching) setSearchTerm("");
                  }}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    isSelected
                      ? "bg-brand text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-md font-bold ${
                      isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* View Mode Toggle: Cards vs Paint Table */}
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl w-fit shadow-2xs">
            <button
              onClick={() => setDisplayMode("cards")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                displayMode === "cards"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
              Job Cards
            </button>
            <button
              onClick={() => setDisplayMode("table")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                displayMode === "table"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Paint List
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <main>
          {fetching ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-16 flex flex-col items-center justify-center text-slate-500">
              <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-sm font-medium">Loading your paint jobs...</p>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 md:p-16 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">
                {isSearching ? `No results for "${searchTerm}"` : "No jobs in this view"}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
                {isSearching
                  ? "Try fewer words or check the spelling of the property, area, or colour name."
                  : "Create a new job to start recording paint colours, finishes, and room details."}
              </p>
              {isSearching ? (
                <button
                  onClick={() => setSearchTerm("")}
                  className="px-5 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Show All Jobs
                </button>
              ) : (
                <button
                  onClick={openNewJobModal}
                  className="px-5 py-2.5 bg-brand text-white rounded-xl text-sm font-semibold hover:bg-brand-hover transition-colors cursor-pointer"
                >
                  Create Your First Job
                </button>
              )}
            </div>
          ) : displayMode === "table" ? (
            /* Flat Paint Lookup Table */
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3.5">Job &amp; Date</th>
                      <th className="px-5 py-3.5">Area &amp; Surface</th>
                      <th className="px-5 py-3.5">Colour</th>
                      <th className="px-5 py-3.5">Brand / Range / Finish</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {flatSpecRows.map(({ job, spec }, idx) => (
                      <tr
                        key={`${job.id}-${idx}`}
                        onClick={() => openEditJobModal(job)}
                        className="hover:bg-amber-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3.5 align-top">
                          <p className="font-bold text-slate-900">{job.name}</p>
                          <p className="text-xs text-slate-500">
                            {job.clientName}
                            {formatDate(job.dueDate || job.createdAt)
                              ? ` · ${formatDate(job.dueDate || job.createdAt)}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          <p className="font-semibold text-slate-800">{spec.area || "General"}</p>
                          <p className="text-xs text-brand font-medium">{spec.what || "Surface"}</p>
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          <div className="flex items-center gap-2.5">
                            <Swatch colourCode={spec.colourCode} size="sm" />
                            <div>
                              <p className="font-bold text-slate-900">{spec.colourName}</p>
                              {spec.notes && (
                                <p className="text-xs text-slate-500 mt-0.5 max-w-xs">{spec.notes}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          <p className="font-medium text-slate-800">
                            {spec.manufacturer}
                            {spec.range ? ` · ${spec.range}` : ""}
                          </p>
                          <p className="text-xs text-slate-500">{spec.finish}</p>
                        </td>
                        <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                          <Link
                            href={`/report/${job.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-brand hover:text-white transition-colors"
                          >
                            PDF
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Job Cards Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {searchResults.map(({ job, matchingSpecs }) => {
                const specsToShow = isSearching ? matchingSpecs.slice(0, 5) : job.paintSpecs.slice(0, 3);
                const remainingCount = (isSearching ? matchingSpecs.length : job.paintSpecs.length) - specsToShow.length;

                return (
                  <div
                    key={job.id}
                    onClick={() => openEditJobModal(job)}
                    className="flex flex-col bg-white rounded-2xl border border-slate-200 hover:border-brand/60 hover:shadow-md transition-all cursor-pointer overflow-hidden"
                  >
                    {/* Card Header */}
                    <div className="p-5 pb-3 border-b border-slate-100">
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <h3 className="text-lg font-bold text-slate-900 leading-snug break-words">
                          {job.name}
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize shrink-0 ${getStatusBadgeClasses(
                            job.status
                          )}`}
                        >
                          {job.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate font-medium">{job.clientName}</span>
                        <span className="shrink-0">{formatDate(job.dueDate || job.createdAt)}</span>
                      </div>
                    </div>

                    {/* Paint Specs Preview */}
                    <div className="p-5 py-4 flex-1 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          {isSearching
                            ? `Matching Paints (${matchingSpecs.length})`
                            : `Paint Specs (${job.paintSpecs.length})`}
                        </span>
                        {job.imageUrls && job.imageUrls.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-brand" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" />
                            </svg>
                            {job.imageUrls.length}
                          </span>
                        )}
                      </div>

                      {specsToShow.length > 0 ? (
                        <div className="space-y-2">
                          {specsToShow.map((spec, idx) => (
                            <div
                              key={idx}
                              className={`flex items-start gap-3 p-2.5 rounded-xl border ${
                                isSearching
                                  ? "bg-amber-50/70 border-amber-200/80"
                                  : "bg-slate-50 border-slate-100"
                              }`}
                            >
                              <Swatch colourCode={spec.colourCode} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-brand truncate">
                                  {[spec.area?.trim(), spec.what?.trim()].filter(Boolean).join(" · ") || "General"}
                                </p>
                                <p className="text-sm font-bold text-slate-900 truncate">
                                  {spec.colourName}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {[spec.manufacturer?.trim(), spec.range?.trim(), spec.finish?.trim()]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                                {isSearching && spec.notes && (
                                  <p className="text-xs text-slate-600 mt-1 italic line-clamp-2">
                                    Note: {spec.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                          {remainingCount > 0 && (
                            <p className="text-xs font-semibold text-slate-500 text-center pt-1">
                              +{remainingCount} more paint {remainingCount === 1 ? "spec" : "specs"} — click to view all
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic py-3">No paint specs added yet.</p>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditJobModal(job);
                        }}
                        className="text-xs font-semibold text-slate-700 hover:text-brand px-2.5 py-1.5 rounded-lg hover:bg-white transition-colors cursor-pointer"
                      >
                        Edit Specs
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (job.id) {
                              const newStatus = job.status === "archive" ? "active" : "archive";
                              updateJob(job.id, { status: newStatus }).then(fetchData);
                            }
                          }}
                          className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors cursor-pointer"
                          title={job.status === "archive" ? "Restore to Active" : "Archive Job"}
                        >
                          {job.status === "archive" ? "Restore" : "Archive"}
                        </button>
                        <Link
                          href={`/report/${job.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-50 text-brand border border-amber-200 hover:bg-brand hover:text-white hover:border-brand transition-colors flex items-center gap-1"
                          title="View or Download PDF Report"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                          PDF
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      <JobModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchData}
        initialJob={selectedJob}
      />
    </div>
  );
}
