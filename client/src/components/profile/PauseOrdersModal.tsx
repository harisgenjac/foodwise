import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PauseCircle } from "lucide-react";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import {
  CHOICE_RADIO,
  DIALOG_BODY,
  DIALOG_CANCEL,
  DIALOG_FOOTER,
  DIALOG_PRIMARY,
  DIALOG_TEXT,
  DialogHeading,
  choiceCard,
} from "../common/dialog.js";
import { PAUSE_OPTIONS, type PauseOption } from "../../utils/orderPause.js";

interface PauseOrdersModalProps {
  busy: boolean;
  onConfirm: (option: PauseOption) => void;
  onClose: () => void;
}

// Asks how long the store pauses new orders: a few hours, the rest of the day, or until it
// switches the pause off itself.
function PauseOrdersModal({ busy, onConfirm, onClose }: PauseOrdersModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [option, setOption] = useState<PauseOption>("1h");

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!busy) onConfirm(option);
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={t("orderPause.modalTitle")} icon={PauseCircle} tone="warning" />
      <form noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={DIALOG_BODY}>
          <p className={DIALOG_TEXT}>{t("orderPause.modalText")}</p>
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-neutral-900">{t("orderPause.howLong")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAUSE_OPTIONS.map((value) => (
                <label key={value} className={choiceCard(option === value)}>
                  <input
                    type="radio"
                    name="pause-length"
                    value={value}
                    checked={option === value}
                    onChange={() => setOption(value)}
                    className={CHOICE_RADIO}
                  />
                  {t(`orderPause.options.${value}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </ModalBody>
        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={busy} className={DIALOG_PRIMARY}>
            {t("orderPause.confirm")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default PauseOrdersModal;
