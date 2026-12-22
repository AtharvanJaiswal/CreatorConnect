'use client';

import React, { useRef, useState } from 'react';
import { FileText, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../lib/media-upload';
import {
  MAX_VERIFICATION_DOC_COUNT,
  validateVerificationDocumentFiles,
} from '../../lib/profile-validation';

export interface QueuedVerificationDoc {
  id: string;
  file: File;
  name: string;
  size: number;
  mimeType: string;
}

export function BusinessDocDropzone({
  files,
  onAddFiles,
  onRemoveFile,
  disabled = false,
}: {
  files: QueuedVerificationDoc[];
  onAddFiles: (validFiles: File[]) => void;
  onRemoveFile: (id: string) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const handleSelection = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const raw = Array.from(fileList);
    const { validFiles, errors: validationErrors } = validateVerificationDocumentFiles(
      raw,
      files.length,
    );
    setErrors(validationErrors);
    if (validFiles.length > 0) {
      onAddFiles(raw.filter((f) => validFiles.some((v) => v.name === f.name && v.size === f.size)));
    }
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!disabled) handleSelection(e.dataTransfer.files);
        }}
        className={`border-[1.5px] border-dashed border-[#C7BEB0] bg-[#FAF6EF] rounded-[16px] px-4 py-6 text-center transition-colors ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-[#14110F]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="hidden"
          onChange={(e) => handleSelection(e.target.files)}
        />
        <Upload className="w-5 h-5 mx-auto mb-1.5 text-[#14110F]" aria-hidden="true" />
        <div className="text-[13px] font-extrabold text-[#14110F]">
          Drop GST / Incorporation Certificate
        </div>
        <div className="text-[11.5px] text-[#6F675E] mt-0.5">
          PDF, JPG, PNG · Up to 10 MB each (max {MAX_VERIFICATION_DOC_COUNT} files)
        </div>
      </div>

      {errors.length > 0 ? (
        <ul role="alert" className="mt-2 space-y-1 text-[11.5px] font-semibold text-[#D8483C]">
          {errors.map((err, idx) => (
            <li key={idx}>{err}</li>
          ))}
        </ul>
      ) : null}

      {files.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {files.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-[12px] border border-[#E7E0D5] bg-white px-3 py-2 text-[12px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#6F675E] shrink-0" aria-hidden="true" />
                <span className="font-bold text-[#14110F] truncate">{item.name}</span>
                <span className="text-[#A39A8F] shrink-0">{formatBytes(item.size)}</span>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemoveFile(item.id)}
                aria-label={`Remove ${item.name}`}
                className="text-[#6F675E] hover:text-[#D8483C] p-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
