import { useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import axios from "axios";
import toast from "react-hot-toast";
import { ImageIcon, Images, Loader2, Trash2, Upload } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import FormSection from "../form/FormSection.js";
import ProductImage from "./ProductImage.js";
import SuggestedImagesModal from "./SuggestedImagesModal.js";
import { MAX_PRODUCT_IMAGE_MB, PRODUCT_IMAGE_TYPES } from "../../utils/productImages.js";

interface ProductImagePickerProps {
  // "" when there is no image (the generic image is shown).
  value: string;
  onChange: (value: string) => void;
  // Where an upload goes: the product form's POST /products/images, the donation form's
  // POST /donations/images (same files and rules).
  uploadPath?: string;
  // The generic image shown without one (by default the generic product image).
  fallbackSrc?: string;
  // "section": the product form's FormSection with its own title and hint. "pill": only the
  // picker, in the redesigned pages' style (pill buttons, an "Opća slika" badge on the generic
  // image, and a file can also be dropped on it); the page puts it in its own section.
  variant?: "section" | "pill";
}

const buttonStyle =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:border-brand-200 hover:bg-brand-50/50 disabled:opacity-60 cursor-pointer";

const pillButtonStyle =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-neutral-200 bg-white px-[18px] text-sm font-bold text-neutral-900 transition-colors hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:opacity-60 cursor-pointer";

// The own image on Add product, Edit product and the donation form: an upload (sent to the server
// at once, the form then saves its URL) or one of the suggested images. No camera option for now.
function ProductImagePicker({
  value,
  onChange,
  uploadPath = "/products/images",
  fallbackSrc,
  variant = "section",
}: ProductImagePickerProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pill = variant === "pill";

  const upload = async (file: File) => {
    if (!PRODUCT_IMAGE_TYPES.includes(file.type)) {
      toast.error(t("productImage.invalidType"));
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_MB * 1024 * 1024) {
      toast.error(t("productImage.tooLarge"));
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("image", file);
      const response = await api.post(uploadPath, data);
      onChange(response.data.image_url);
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("productImage.uploadError"));
    } finally {
      setUploading(false);
    }
  };

  const dropHandlers = pill
    ? {
        onDragOver: (e: DragEvent) => {
          e.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file && !uploading) void upload(file);
        },
      }
    : {};

  const picker = (
    <div
      {...dropHandlers}
      data-testid="image-picker"
      className={`flex flex-col gap-4 sm:flex-row sm:items-center ${pill ? "gap-[18px] rounded-2xl" : ""} ${
        dragging ? "outline-2 outline-offset-4 outline-dashed outline-brand-800" : ""
      }`}
    >
      <div
        className={`relative w-full shrink-0 overflow-hidden border border-neutral-100 bg-neutral-50 ${
          pill ? "h-32 rounded-2xl sm:w-44" : "h-32 rounded-xl sm:w-44"
        }`}
      >
        <ProductImage
          imageUrl={value || null}
          alt={value ? t("productImage.current") : t("productImage.none")}
          fallbackSrc={fallbackSrc}
          className="h-full w-full object-cover"
        />
        {pill && !value && (
          <span className="absolute bottom-2 left-2 flex h-[22px] items-center rounded-full bg-white/90 px-2 text-[11px] font-bold text-neutral-600">
            {t("productImage.generic")}
          </span>
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="h-6 w-6 animate-spin text-brand-800" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={pill ? pillButtonStyle : buttonStyle}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? t("productImage.uploading") : t("productImage.upload")}
          </button>
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            disabled={uploading}
            aria-haspopup="dialog"
            className={pill ? pillButtonStyle : buttonStyle}
          >
            <Images className="h-4 w-4" aria-hidden="true" />
            {t("productImage.suggested")}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              disabled={uploading}
              className={`inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 text-sm text-danger-700 transition-colors hover:bg-danger-50 disabled:opacity-60 cursor-pointer ${
                pill
                  ? "rounded-full font-bold focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                  : "rounded-xl font-medium"
              }`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("productImage.remove")}
            </button>
          )}
        </div>
        {pill && <span className="text-xs text-neutral-600">{t("productImage.dropHint")}</span>}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={PRODUCT_IMAGE_TYPES.join(",")}
        aria-label={t("productImage.upload")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );

  return (
    <>
      {pill ? (
        picker
      ) : (
        <FormSection title={t("productImage.title")} icon={ImageIcon} description={t("productImage.hint")}>
          {picker}
        </FormSection>
      )}
      {galleryOpen && (
        <SuggestedImagesModal
          current={value || null}
          onClose={() => setGalleryOpen(false)}
          onSelect={(selected) => {
            onChange(selected);
            setGalleryOpen(false);
          }}
        />
      )}
    </>
  );
}

export default ProductImagePicker;
