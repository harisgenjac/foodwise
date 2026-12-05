import StoreAvatar from "../store/StoreAvatar.js";
import { storeTone } from "../../utils/storeTone.js";

interface BranchAvatarProps {
  id: number;
  name: string;
  logoUrl?: string | null;
  // Size, rounding and text size, e.g. "h-8 w-8 rounded-xl text-xs".
  className: string;
  // The name is next to it: no alt text, the initials hidden from screen readers.
  decorative?: boolean;
}

// A branch's or company's tile in the headquarters' pages: the logo, or the initials in white on the
// name's strong tone (storeTone), as in design/company/.
function BranchAvatar({ id, name, logoUrl = null, className, decorative = true }: BranchAvatarProps) {
  const tone = storeTone(id);
  return (
    <StoreAvatar
      store={{ business_name: name, ...(logoUrl ? { logo_url: logoUrl } : {}) }}
      decorative={decorative}
      frameClassName="font-extrabold text-white"
      style={{ backgroundColor: tone.strong }}
      className={className}
    />
  );
}

export default BranchAvatar;
