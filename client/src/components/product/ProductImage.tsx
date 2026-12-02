import { useState } from "react";
import { GENERIC_PRODUCT_IMAGE, productImageSrc } from "../../utils/productImages.js";

interface ProductImageProps {
  imageUrl: string | null | undefined;
  alt: string;
  className?: string;
  // Shown without an image of its own, or when it fails to load (by default the generic product
  // image; a donation passes its category's image).
  fallbackSrc?: string;
}

// A product's (or donation's) own image; without one, or when it fails to load, the fallback.
function ProductImage({ imageUrl, alt, className = "", fallbackSrc = GENERIC_PRODUCT_IMAGE }: ProductImageProps) {
  const src = imageUrl ? productImageSrc(imageUrl) : fallbackSrc;
  // Remembers which src failed, so a new image (e.g. picked in the form) is tried again.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <img
      src={failedSrc === src ? fallbackSrc : src}
      alt={alt}
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}

export default ProductImage;
