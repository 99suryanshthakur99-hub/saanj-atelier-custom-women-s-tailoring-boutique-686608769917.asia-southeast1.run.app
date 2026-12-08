import { X } from 'lucide-react';
import { ResilientImage } from './ResilientImage';

interface ImageLightboxProps {
  src: string;
  caption: string;
  onClose: () => void;
}

export function ImageLightbox({ src, caption, onClose }: ImageLightboxProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={caption}
      onClick={onClose}
    >
      <div
        className="relative max-w-3xl w-full bg-white rounded-2xl overflow-hidden border border-[#E7E2D8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E7E2D8]">
          <p className="text-sm font-medium text-[#1F1C19] truncate">{caption}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6B635B] hover:bg-[#F3EFE8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="bg-[#FAF9F6] max-h-[75vh] flex items-center justify-center overflow-hidden">
          <ResilientImage
            src={src}
            alt={caption}
            className="max-h-[75vh] w-auto object-contain"
          />
        </div>
      </div>
    </div>
  );
}
