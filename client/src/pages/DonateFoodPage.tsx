import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Eye, Gift, HandCoins, Heart, Pencil, Plus, SearchX, Trash2, Undo2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import api, { apiErrorMessage } from "../api/axios.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../components/product/Modal.js";
import EmptyCard from "../components/common/EmptyCard.js";
import FilterBar, { type ActiveFilter } from "../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../components/filters/FilterDrawer.js";
import DonationCard from "../components/donation/DonationCard.js";
import { DONATION_CARD, FOCUS_RING } from "../components/donation/donationStyles.js";
import LoadMore from "../components/LoadMore.js";
import { useFetch } from "../hooks/useFetch.js";
import { usePagedLimit } from "../hooks/usePagedLimit.js";
import { CARD_PAGE_SIZE } from "../utils/pagination.js";
import { useDonationLabels } from "../hooks/useDonationLabels.js";
import type { DonationOffer, DonationType } from "../types/index.js";
import InsufficientCreditsNotice from "../components/credits/InsufficientCreditsNotice.js";
import { getCreditError, type CreditError } from "../utils/credits.js";

const DRAWER_ID = "donation-filters";

type TypeFilter = "" | DonationType;
// "Removed" donations never reach the list, so it is not a filter.
type StatusFilter = "" | "Available" | "Expired";

const TYPE_FILTERS: TypeFilter[] = ["", "FREE", "SPONSORED"];
const STATUS_FILTERS: StatusFilter[] = ["", "Available", "Expired"];

function InfoCard({ icon: Icon, tile, title, text }: { icon: LucideIcon; tile: string; title: string; text: string }) {
  return (
    <div className={`flex gap-3 px-[18px] py-4 ${DONATION_CARD}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-brand-800 ${tile}`}>
        <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div>
        <p className="text-[15px] font-extrabold text-neutral-900">{title}</p>
        <p className="mt-0.5 text-[13px] leading-[1.45] text-neutral-600">{text}</p>
      </div>
    </div>
  );
}

// Doniraj hranu (/donate-food, stores and restaurants; design/donations/): the header with
// "Nova donacija", the three info cards, the FilterBar (name search, "Filteri" opening the panel with
// type and status, "Očisti", the chips) and the donor's own donation cards, active first.
function DonateFoodPage() {
  const { t } = useTranslation();
  const labels = useDonationLabels();
  const [name, setName] = useState("");
  const [type, setType] = useState<TypeFilter>("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedDonation, setSelectedDonation] = useState<DonationOffer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creditError, setCreditError] = useState<CreditError | null>(null);
  // 12 at a time; a filter change starts again from the first page, a reload keeps the limit.
  const filters = { name, type, status };
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, JSON.stringify(filters));
  const { data: donations, total, error, loading, fetching, refetch } = useFetch<DonationOffer>(
    "/donations/mine",
    "donations",
    { ...filters, limit },
  );

  const handleDelete = async (donation: DonationOffer) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/donations/${donation.id}`);
      setSelectedDonation(null);
      refetch();
      toast.success(t("donations.delete.success"));
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("donations.delete.error"));
    } finally {
      setDeleting(false);
    }
  };

  // Undoes "move to donations": the quantity goes back to the product on the marketplace.
  const handleReturn = async (donation: DonationOffer) => {
    if (deleting) return;
    setDeleting(true);
    setCreditError(null);
    try {
      await api.post(`/donations/${donation.id}/return-to-product`);
      setSelectedDonation(null);
      refetch();
      toast.success(t("donations.delete.returnSuccess"));
    } catch (err) {
      // A product that had left the offer costs a credit to publish again.
      const credits = getCreditError(err);
      if (credits) {
        setSelectedDonation(null);
        setCreditError(credits);
        return;
      }
      const message = apiErrorMessage(err);
      toast.error(message || t("donations.delete.returnError"));
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setName("");
    setType("");
    setStatus("");
  };

  const typeLabel = (value: TypeFilter) => (value ? t(`donations.filters.types.${value}`) : t("donations.filters.allTypes"));
  const statusLabel = (value: StatusFilter) => (value ? labels.statuses[value] : t("donations.filters.allStatuses"));

  const activeFilters: ActiveFilter[] = [];
  if (type) {
    activeFilters.push({
      key: "type",
      label: typeLabel(type),
      removeLabel: t("listFilters.remove", { filter: t("donations.filters.type") }),
      onRemove: () => setType(""),
    });
  }
  if (status) {
    activeFilters.push({
      key: "status",
      label: statusLabel(status),
      removeLabel: t("listFilters.remove", { filter: t("donations.filters.status") }),
      onRemove: () => setStatus(""),
    });
  }
  const canClear = name.trim() !== "" || activeFilters.length > 0;

  if (loading) {
    return <LoadingSpinner />;
  }

  // Only an active donation moved from a product can go back to the marketplace.
  const canReturn = Boolean(
    selectedDonation?.source_product_id && selectedDonation.status === "Available",
  );

  const renderList = () => {
    if (error && donations.length === 0) return <LoadErrorState />;
    if (donations.length === 0) {
      return canClear ? (
        <EmptyCard
          testId="donations-empty"
          icon={SearchX}
          title={t("donations.noResultsTitle")}
          text={t("donations.noResultsSubtitle")}
          action={{ label: t("filters.clear"), onClick: clearFilters }}
        />
      ) : (
        <EmptyCard
          testId="donations-empty"
          icon={Heart}
          title={t("donations.emptyTitle")}
          text={t("donations.emptySubtitle")}
          link={{ label: t("donations.newButton"), to: "/donate-food/new" }}
        />
      );
    }
    return (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {donations.map((donation) => {
          const active = donation.status === "Available";
          return (
            <DonationCard
              key={donation.id}
              donation={donation}
              actions={
                <>
                  {active && (
                    <Link
                      to={`/donate-food/${donation.id}/edit`}
                      aria-label={t("donations.editLabel", { name: donation.name })}
                      className={`inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-50 px-[18px] text-sm font-bold text-brand-800 transition-colors hover:bg-brand-100 ${FOCUS_RING}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      {t("donations.editButton")}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDonation(donation)}
                    aria-label={t("donations.delete.label", { name: donation.name })}
                    className={`inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white text-sm font-bold text-neutral-600 transition-colors hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700 ${FOCUS_RING} ${
                      active ? "w-11 shrink-0" : "flex-1"
                    }`}
                  >
                    <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                    {!active && t("donations.delete.button")}
                  </button>
                </>
              }
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 pb-10 font-jakarta text-neutral-900">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <Heart className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-[1_1_240px]">
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em]">{t("donations.title")}</h1>
          <p className="mt-1 text-[15px] text-neutral-600">{t("donations.subtitle")}</p>
        </div>
        <Link
          to="/donate-food/new"
          className={`inline-flex h-12 items-center gap-2 rounded-full bg-brand-800 px-[22px] text-[15px] font-extrabold text-white transition-colors hover:bg-brand-900 ${FOCUS_RING}`}
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t("donations.newButton")}
        </Link>
      </div>

      {creditError && <InsufficientCreditsNotice error={creditError} />}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <InfoCard icon={Gift} tile="bg-brand-100" title={t("donations.types.FREE")} text={t("donations.typeDescriptions.FREE")} />
        <InfoCard
          icon={HandCoins}
          tile="bg-info-100"
          title={t("donations.types.SPONSORED")}
          text={t("donations.typeDescriptions.SPONSORED")}
        />
        <InfoCard icon={Eye} tile="bg-neutral-100" title={t("donations.info.title")} text={t("donations.info.text")} />
      </div>

      <FilterBar
        search={name}
        onSearchChange={setName}
        searchPlaceholder={t("donations.searchPlaceholder")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={canClear}
      />

      {renderList()}

      <LoadMore
        shown={donations.length}
        total={total ?? donations.length}
        fetching={fetching}
        onLoadMore={loadMore}
      />

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={canClear}>
          <FilterPills
            label={t("donations.filters.type")}
            options={TYPE_FILTERS.map((value) => ({ value, label: typeLabel(value) }))}
            value={type}
            onChange={setType}
          />
          <FilterPills
            label={t("donations.filters.status")}
            options={STATUS_FILTERS.map((value) => ({ value, label: statusLabel(value) }))}
            value={status}
            onChange={setStatus}
          />
        </FilterDrawer>
      )}

      {selectedDonation && (
        <Modal onClose={() => setSelectedDonation(null)} labelledBy="delete-donation-title">
          <ModalHeader className="flex flex-col items-center text-center">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-700">
              <AlertTriangle className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <h3 id="delete-donation-title" className="text-lg font-bold text-neutral-900">
              {canReturn ? t("donations.delete.returnTitle") : t("donations.delete.title")}
            </h3>
          </ModalHeader>
          <ModalBody className="pt-1">
            <p className="text-center text-sm text-neutral-500">
              {canReturn
                ? t("donations.delete.returnText", { name: selectedDonation.name })
                : t("donations.delete.text", { name: selectedDonation.name })}
            </p>
          </ModalBody>
          <ModalFooter className="flex-col pt-6">
            {canReturn && (
              <button
                type="button"
                onClick={() => handleReturn(selectedDonation)}
                disabled={deleting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-brand-800 py-2.5 font-semibold text-white transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60"
              >
                <Undo2 className="h-4 w-4" />
                {t("donations.delete.returnButton")}
              </button>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedDonation(null)}
                className="flex-1 cursor-pointer rounded-xl bg-neutral-100 py-2.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-200"
              >
                {t("donations.delete.cancel")}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selectedDonation)}
                disabled={deleting}
                className="flex-1 cursor-pointer rounded-xl bg-danger-600 py-2.5 font-semibold text-white transition-colors hover:bg-danger-700 disabled:cursor-wait disabled:opacity-60"
              >
                {canReturn ? t("donations.delete.deleteForGood") : t("donations.delete.confirm")}
              </button>
            </div>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}

export default DonateFoodPage;
