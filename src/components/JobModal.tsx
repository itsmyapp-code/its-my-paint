"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createJob, updateJob, deleteJob } from "@/lib/firestore";
import { Job, PaintSpec } from "@/lib/models";
import { uploadJobImage } from "@/lib/storage";
import { UK_PAINT_MANUFACTURERS, GET_RANGES_FOR_MANUFACTURER } from "@/lib/constants";
import { matchesQuery } from "@/lib/search";
import Image from "next/image";

interface JobModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialJob?: Job;
}

const COMMON_FINISHES = [
  "Matt",
  "Vinyl Matt",
  "Diamond Matt",
  "Super Matt",
  "Eggshell",
  "Diamond Eggshell",
  "Satin",
  "Satinwood",
  "Gloss",
  "High Gloss",
  "Masonry",
  "Smooth Masonry",
  "Undercoat",
  "Primer",
  "Anti Slip",
];

const EMPTY_SPEC: PaintSpec = {
  area: "",
  what: "",
  manufacturer: "",
  range: "",
  colourName: "",
  colourCode: "",
  finish: "Matt",
  notes: "",
};

export default function JobModal({ isOpen, onClose, onSuccess, initialJob }: JobModalProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [specFilter, setSpecFilter] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: "",
    clientName: "",
    clientEmail: "",
    clientPhone: "",
    dueDate: "",
    status: "active" as Job["status"],
  });

  const [paintSpecs, setPaintSpecs] = useState<PaintSpec[]>([{ ...EMPTY_SPEC }]);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<string[]>([]);

  useEffect(() => {
    if (initialJob) {
      setFormData({
        name: initialJob.name,
        clientName: initialJob.clientName,
        clientEmail: initialJob.clientEmail || "",
        clientPhone: initialJob.clientPhone || "",
        dueDate: initialJob.dueDate ? new Date(initialJob.dueDate).toISOString().split("T")[0] : "",
        status: initialJob.status,
      });
      setPaintSpecs(
        initialJob.paintSpecs.length > 0
          ? initialJob.paintSpecs.map((s) => ({
              ...s,
              range: s.range || "",
              area: s.area || "",
              what: s.what || "",
              colourCode: s.colourCode || "",
              notes: s.notes || "",
            }))
          : [{ ...EMPTY_SPEC }]
      );
      setExistingImages(initialJob.imageUrls || []);
    } else {
      setFormData({
        name: "",
        clientName: "",
        clientEmail: "",
        clientPhone: "",
        dueDate: "",
        status: "active",
      });
      setPaintSpecs([{ ...EMPTY_SPEC }]);
      setExistingImages([]);
    }
    setNewImages([]);
    setDeleteConfirm(false);
    setErrorMsg(null);
    setSpecFilter("");
  }, [initialJob, isOpen]);

  if (!isOpen) return null;

  const handleAddPaintSpec = () => {
    setSpecFilter("");
    setPaintSpecs([...paintSpecs, { ...EMPTY_SPEC }]);
  };

  const handleDuplicatePaintSpec = (index: number) => {
    const copy = { ...paintSpecs[index] };
    const updated = [...paintSpecs];
    updated.splice(index + 1, 0, copy);
    setPaintSpecs(updated);
  };

  const handleRemovePaintSpec = (index: number) => {
    setPaintSpecs(paintSpecs.filter((_, i) => i !== index));
  };

  const handlePaintSpecChange = (index: number, field: keyof PaintSpec, value: string) => {
    const updatedSpecs = [...paintSpecs];
    updatedSpecs[index] = { ...updatedSpecs[index], [field]: value };
    setPaintSpecs(updatedSpecs);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setNewImages([...newImages, ...Array.from(e.target.files)]);
    }
  };

  const removeNewImage = (index: number) => {
    setNewImages(newImages.filter((_, i) => i !== index));
  };

  const removeExistingImage = (url: string) => {
    setExistingImages(existingImages.filter((u) => u !== url));
  };

  const handleDelete = async () => {
    if (!initialJob?.id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await deleteJob(initialJob.id);
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Error deleting job:", error);
      setErrorMsg("Could not delete this job. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent, skipClose: boolean = false) => {
    if (e) e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      let jobId = initialJob?.id;
      const filteredSpecs = paintSpecs
        .filter((spec) => spec.manufacturer.trim() || spec.colourName.trim())
        .map((spec) => ({
          ...spec,
          area: spec.area.trim(),
          what: spec.what.trim(),
          manufacturer: spec.manufacturer.trim(),
          range: (spec.range || "").trim(),
          colourName: spec.colourName.trim(),
          finish: spec.finish.trim() || "Matt",
          notes: (spec.notes || "").trim(),
        }));

      if (initialJob?.id) {
        const uploadedUrls = await Promise.all(
          newImages.map((file) => uploadJobImage(initialJob.id!, file))
        );

        await updateJob(initialJob.id, {
          ...formData,
          name: formData.name.trim(),
          clientName: formData.clientName.trim(),
          paintSpecs: filteredSpecs,
          imageUrls: [...existingImages, ...uploadedUrls],
        });
      } else {
        const result = await createJob({
          ...formData,
          name: formData.name.trim(),
          clientName: formData.clientName.trim(),
          startDate: new Date().toISOString(),
          paintSpecs: filteredSpecs,
          imageUrls: [],
        });
        jobId = result.id;

        if (newImages.length > 0) {
          const uploadedUrls = await Promise.all(
            newImages.map((file) => uploadJobImage(jobId!, file))
          );
          await updateJob(jobId!, { imageUrls: uploadedUrls });
        }
      }
      onSuccess();
      if (!skipClose) onClose();
      return jobId;
    } catch (error) {
      console.error("Error saving job:", error);
      setErrorMsg("Could not save changes. Please check your connection and try again.");
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAndDownload = async () => {
    const jobId = await handleSubmit(undefined, true);
    if (jobId) {
      router.push(`/report/${jobId}?download=true`);
    }
  };

  const visibleSpecEntries = paintSpecs
    .map((spec, index) => ({ spec, index }))
    .filter(({ spec }) =>
      matchesQuery(
        [spec.area, spec.what, spec.manufacturer, spec.range, spec.colourName, spec.finish, spec.notes],
        specFilter
      )
    );

  const inputClasses =
    "w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-all";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col rounded-2xl shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {initialJob ? initialJob.name : "New Paint Job"}
            </h2>
            <p className="text-xs text-slate-500">
              {initialJob
                ? `${paintSpecs.length} paint ${paintSpecs.length === 1 ? "spec" : "specs"} recorded`
                : "Add property details and paint specifications"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
            aria-label="Close"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-8 flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
              {errorMsg}
            </div>
          )}

          {/* Job Details Section */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-5 bg-brand rounded-full"></div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Job Details</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Job Name / Property *</label>
                <input
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Lauriston House"
                  className={inputClasses}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Client Name *</label>
                <input
                  required
                  value={formData.clientName}
                  onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                  placeholder="e.g. John Doe"
                  className={inputClasses}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Date</label>
                <input
                  type="date"
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  className={inputClasses}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as Job["status"] })}
                  className={`${inputClasses} cursor-pointer`}
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="completed">Completed</option>
                  <option value="archive">Archived</option>
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Client Contact (Optional)</label>
                <input
                  value={formData.clientEmail}
                  onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })}
                  placeholder="Email or phone number"
                  className={inputClasses}
                />
              </div>
            </div>
          </section>

          {/* Paint Specs Section */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-1 h-5 bg-brand rounded-full"></div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Paint Specifications ({paintSpecs.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddPaintSpec}
                className="text-xs font-semibold bg-amber-50 text-brand border border-amber-200 hover:bg-brand hover:text-white px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                </svg>
                Add Paint
              </button>
            </div>

            {/* Filter specs inside modal when there are multiple */}
            {paintSpecs.length >= 4 && (
              <div className="relative">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={specFilter}
                  onChange={(e) => setSpecFilter(e.target.value)}
                  placeholder="Filter paints in this job (e.g. Outside, Plinth, Thunder Cloud)..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
                {specFilter && (
                  <button
                    type="button"
                    onClick={() => setSpecFilter("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800 px-1.5 py-0.5 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <div className="space-y-4">
              {visibleSpecEntries.map(({ spec, index }) => (
                <div
                  key={index}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                    <span className="text-xs font-bold text-slate-600">
                      Paint #{index + 1}
                      {spec.area ? ` — ${spec.area}` : ""}
                      {spec.what ? ` (${spec.what})` : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicatePaintSpec(index)}
                        className="text-xs font-semibold text-slate-600 hover:text-brand px-2 py-1 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                        title="Duplicate this paint spec"
                      >
                        Duplicate
                      </button>
                      {paintSpecs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePaintSpec(index)}
                          className="text-xs font-semibold text-red-600 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                          title="Remove this paint spec"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Area / Room</label>
                      <input
                        placeholder="e.g. Outside, Kitchen"
                        value={spec.area}
                        onChange={(e) => handlePaintSpecChange(index, "area", e.target.value)}
                        className={inputClasses}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Surface (What)</label>
                      <input
                        placeholder="e.g. Walls, Bottom Plinth"
                        value={spec.what}
                        onChange={(e) => handlePaintSpecChange(index, "what", e.target.value)}
                        className={inputClasses}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Manufacturer</label>
                      <input
                        placeholder="e.g. Dulux Trade"
                        list={`manufacturers-${index}`}
                        value={spec.manufacturer}
                        onChange={(e) => handlePaintSpecChange(index, "manufacturer", e.target.value)}
                        className={inputClasses}
                      />
                      <datalist id={`manufacturers-${index}`}>
                        {UK_PAINT_MANUFACTURERS.map((m) => (
                          <option key={m.name} value={m.name} />
                        ))}
                      </datalist>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Range</label>
                      <input
                        placeholder="e.g. Weathershield"
                        list={`ranges-${index}`}
                        value={spec.range || ""}
                        onChange={(e) => handlePaintSpecChange(index, "range", e.target.value)}
                        className={inputClasses}
                      />
                      <datalist id={`ranges-${index}`}>
                        {GET_RANGES_FOR_MANUFACTURER(spec.manufacturer).map((r) => (
                          <option key={r} value={r} />
                        ))}
                      </datalist>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Colour Name</label>
                      <input
                        placeholder="e.g. Thunder Cloud"
                        value={spec.colourName}
                        onChange={(e) => handlePaintSpecChange(index, "colourName", e.target.value)}
                        className={inputClasses}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Finish</label>
                      <input
                        placeholder="e.g. Matt, Masonry, Satin"
                        list={`finishes-${index}`}
                        value={spec.finish}
                        onChange={(e) => handlePaintSpecChange(index, "finish", e.target.value)}
                        className={inputClasses}
                      />
                      <datalist id={`finishes-${index}`}>
                        {COMMON_FINISHES.map((f) => (
                          <option key={f} value={f} />
                        ))}
                      </datalist>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Swatch Colour (Optional)</label>
                      <div className="flex gap-2 items-center">
                        <input
                          type="color"
                          value={spec.colourCode || "#e2e8f0"}
                          onChange={(e) => handlePaintSpecChange(index, "colourCode", e.target.value)}
                          className="w-10 h-10 p-0.5 bg-white border border-slate-300 rounded-lg cursor-pointer shrink-0"
                        />
                        <input
                          placeholder="#FFFFFF"
                          value={spec.colourCode || ""}
                          onChange={(e) => handlePaintSpecChange(index, "colourCode", e.target.value)}
                          className={inputClasses}
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Notes</label>
                      <input
                        placeholder="Tint code, coats, or special instructions..."
                        value={spec.notes || ""}
                        onChange={(e) => handlePaintSpecChange(index, "notes", e.target.value)}
                        className={inputClasses}
                      />
                    </div>
                  </div>
                </div>
              ))}

              {visibleSpecEntries.length === 0 && specFilter && (
                <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                  <p className="text-sm text-slate-500">No paints in this job match &ldquo;{specFilter}&rdquo;.</p>
                </div>
              )}
            </div>
          </section>

          {/* Image Upload Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-1 h-5 bg-brand rounded-full"></div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Site Photos</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-brand" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" />
                  </svg>
                  Upload
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-brand" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
                  </svg>
                  Camera
                </button>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*"
                multiple
                onChange={handleFileChange}
              />
              <input
                type="file"
                ref={cameraInputRef}
                className="hidden"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
              />
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {existingImages.map((url, i) => (
                <div key={`existing-${i}`} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200">
                  <Image src={url} alt="Job photo" fill className="object-cover" />
                  <button
                    type="button"
                    onClick={() => removeExistingImage(url)}
                    className="absolute top-1.5 right-1.5 p-1 bg-slate-900/75 hover:bg-red-600 rounded-lg text-white transition-colors cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              ))}
              {newImages.map((file, i) => (
                <div key={`new-${i}`} className="relative aspect-square rounded-xl overflow-hidden border-2 border-brand bg-amber-50">
                  <img src={URL.createObjectURL(file)} alt="Preview" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-brand text-white text-[10px] font-bold uppercase">
                    New
                  </span>
                  <button
                    type="button"
                    onClick={() => removeNewImage(i)}
                    className="absolute top-1.5 right-1.5 p-1 bg-slate-900/75 hover:bg-red-600 rounded-lg text-white cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              ))}
              {existingImages.length === 0 && newImages.length === 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center cursor-pointer hover:border-brand hover:bg-amber-50/40 transition-colors text-slate-400 hover:text-brand"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  <span className="text-xs font-semibold">Add Photo</span>
                </button>
              )}
            </div>
          </section>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50">
          {initialJob ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAndDownload}
                disabled={loading}
                className="px-3.5 py-2.5 flex items-center justify-center gap-1.5 border border-amber-300 bg-amber-50 text-brand text-sm font-semibold rounded-xl hover:bg-brand hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                title="Save and download PDF report"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
                Save &amp; PDF
              </button>
              {deleteConfirm ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm(false)}
                    className="py-2.5 px-3 border border-slate-300 bg-white rounded-xl text-slate-700 font-semibold hover:bg-slate-100 text-xs cursor-pointer"
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(true)}
                  className="px-3.5 py-2.5 flex items-center justify-center gap-1.5 border border-red-200 bg-white text-red-600 text-sm font-semibold rounded-xl hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors cursor-pointer"
                  title="Delete Job"
                >
                  Delete
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none py-2.5 px-5 border border-slate-300 bg-white rounded-xl text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={loading || !formData.name.trim() || !formData.clientName.trim()}
              className="flex-1 sm:flex-none py-2.5 px-6 bg-brand hover:bg-brand-hover text-white text-sm font-semibold rounded-xl transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {initialJob ? "Save Changes" : "Save Job"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
