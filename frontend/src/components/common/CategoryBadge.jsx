import { formatCategory } from '../../utils/formatters';

export function CategoryBadge({ category }) {
  return <span className="badge badge-category">{formatCategory(category)}</span>;
}
