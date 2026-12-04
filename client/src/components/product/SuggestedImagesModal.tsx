import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Images } from "lucide-react";
import Modal, { ModalBody, ModalFooter } from "./Modal.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DialogHeading } from "../common/dialog.js";
import { SUGGESTED_IMAGES } from "../../utils/productImages.js";

interface SuggestedImagesModalProps {
  // The product's current image, selected when it is one of the suggested images.
  current: string | null;
  onSelect: (value: string) => void;
  onClose: () => void;
}

// One plain gallery of the suggested images (not grouped or named by category). Clicking an image
// selects it; "Select image" confirms.
function SuggestedImagesModal({ current, onSelect, onClose }: SuggestedImagesModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [selected, setSelected] = useState<string | null>(
    SUGGESTED_IMAGES.some((image) => image.value === current) ? current : null,
  );

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading
        id={titleId}
        icon={Images}
        tone="success"
        title={t("productImage.galleryTitle")}
        subtitle={t("productImage.gallerySubtitle")}
      />
      <ModalBody className={DIALOG_BODY}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SUGGESTED_IMAGES.map((image, index) => {
            const isSelected = selected === image.value;
            return (
              <li key={image.value}>
                <button
                  type="button"
                  onClick={() => setSelected(image.value)}
                  aria-pressed={isSelected}
                  aria-label={t("productImage.galleryOption", { number: index + 1 })}
                  className={`relative block aspect-4/3 w-full cursor-pointer overflow-hidden rounded-2xl border-2 transition-all focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 ${
                    isSelected
                      ? "border-brand-800 ring-4 ring-brand-100"
                      : "border-transparent hover:border-brand-200"
                  }`}
                >
                  <img src={image.src} alt="" className="h-full w-full object-cover" />
                  {isSelected && (
                    <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-brand-800 text-white shadow">
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </ModalBody>
      <ModalFooter className={DIALOG_FOOTER}>
        <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
          {t("productImage.cancel")}
        </button>
        <button
          type="button"
          disabled={!selected}
          onClick={() => selected && onSelect(selected)}
          className={DIALOG_PRIMARY}
        >
          {t("productImage.select")}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export default SuggestedImagesModal;
