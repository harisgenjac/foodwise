import { useState, useEffect } from "react";
import api, { apiErrorMessage } from "../api/axios.js";
import axios from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Pencil, Save, SearchX } from "lucide-react";
import { useAuth } from "../context/AuthContext.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import Breadcrumbs, { BreadcrumbPlaceholder } from "../components/Breadcrumbs.js";
import EmptyState from "../components/product/EmptyState.js";
import ProductFormFields, { EMPTY_PRODUCT_FORM, validateProductForm } from "../components/product/ProductFormFields.js";
import RequiredHint from "../components/form/RequiredHint.js";
import { useFormValidation } from "../hooks/useFormValidation.js";
import ProductPreview from "../components/product/ProductPreview.js";
import PageHeader from "../components/common/PageHeader.js";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "../components/common/buttonStyles.js";
import type { Product, ProductFormValues } from "../types/index.js";

function EditProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [form, setForm] = useState<ProductFormValues>(EMPTY_PRODUCT_FORM);
  // The saved name for the breadcrumb; form.name changes while typing.
  const [productName, setProductName] = useState("");
  // The saved product, for the preview (its added date and available quantity).
  const [saved, setSaved] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const { t } = useTranslation();
  const { formRef, errorFor, blur, validate } = useFormValidation(validateProductForm(form));

  const fetchProduct = async () => {
    try {
      const response = await api.get("/products/" + id);
      const data: Product = response.data.product;
      // Only the owner may edit; the server would refuse the PUT anyway.
      if (data.store_id !== user?.id) {
        setNotFound(true);
        return;
      }
      setProductName(data.name);
      setSaved(data);
      setForm({
        name: data.name,
        description: data.description,
        category: data.category,
        original_price: data.original_price,
        discounted_price: data.discounted_price,
        quantity: data.quantity,
        unit: data.unit,
        expiry_date: data.expiry_date.slice(0, 10),
        image_url: data.image_url ?? "",
      });
    } catch (err) {
      console.error("Error fetching product:", err);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProduct();
  }, [id]);

  const updateField = (field: keyof ProductFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const response = await api.put("/products/" + id, { ...form, image_url: form.image_url || null });
      toast.success(response.data.message);
      navigate("/my-products");
    } catch (err) {
      // The server explains why (sold product, invalid field).
      const message = apiErrorMessage(err);
      toast.error(message || t("product.editError"));
    } finally {
      setSaving(false);
    }
  };

  const section = { label: t("sidebar.myProducts"), to: "/my-products" };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto pb-16">
        <Breadcrumbs
          items={[section, { label: <BreadcrumbPlaceholder /> }, { label: t("breadcrumbs.edit") }]}
        />
        <LoadingSpinner />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        <Breadcrumbs items={[section]} />
        <EmptyState
          icon={SearchX}
          title={t("myProducts.productNotFoundTitle")}
          subtitle={t("myProducts.notFoundSubtitle")}
          action={{ to: "/my-products", label: t("myProducts.backToList") }}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto pb-16">
      <Breadcrumbs
        className="mb-4"
        items={[section, { label: productName, to: `/products/${id}` }, { label: t("breadcrumbs.edit") }]}
      />
      <PageHeader icon={Pencil} title={t("product.editTitle")} subtitle={t("product.editSubtitle")} />

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* The published quantity and expiry date were paid for with a credit, so they stay fixed. */}
          <ProductFormFields values={form} onChange={updateField} stockLocked errorFor={errorFor} onBlur={blur} />
        </div>

        <aside className="lg:sticky lg:top-22 lg:self-start space-y-4">
          <ProductPreview values={form} saved={saved ?? undefined} />

          <button
            type="submit"
            disabled={saving}
            className={`${BUTTON_PRIMARY} w-full`}
          >
            <Save className="h-5 w-5" strokeWidth={1.8} />
            {t("product.saveChanges")}
          </button>
          <RequiredHint className="text-center" />
          <Link
            to={`/products/${id}`}
            className={`${BUTTON_SECONDARY} w-full`}
          >
            {t("product.cancel")}
          </Link>
        </aside>
      </form>
    </div>
  );
}

export default EditProductPage;
