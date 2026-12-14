"""Server-side CSV parser and validator for Yelp-schema review datasets."""

import csv
from datetime import datetime, timezone
import io


ALIASES = {
    'review_id': ['review_id', 'id'],
    'reviewer_id': ['reviewer_id', 'user_id', 'author_id'],
    'product_id': ['product_id', 'business_id', 'item_id'],
    'store_node': ['store_node', 'node', 'store', 'city', 'state', 'platform'],
    'rating': ['rating', 'stars', 'score'],
    'timestamp': ['timestamp', 'date', 'created_at', 'review_date'],
    'review_text': ['review_text', 'text', 'comment', 'review', 'content'],
    'label': ['label', 'is_spam', 'spam', 'fake'],
}


def validate_and_parse_csv(csv_text: str) -> tuple[list[dict], list[str]]:
    """Validate uploaded CSV text and return (parsed_rows, errors)."""
    if not csv_text or not csv_text.strip():
        return [], ['CSV content is empty. Please upload a CSV file or load the demonstration dataset.']

    csv_text = csv_text.lstrip('\ufeff')

    if len(csv_text) > 20_000_000:
        return [], ['CSV file exceeds the 20 MB limit. Please upload a subset of up to 5,000 rows.']

    reader = csv.reader(io.StringIO(csv_text.strip()))
    matrix = [row for row in reader if any(cell.strip() for cell in row)]

    if len(matrix) < 2:
        return [], ['CSV must include a header row and at least 1 review row.']
    if len(matrix) > 5001:
        return [], ['Batch exceeds 5,000 rows. Please split your dataset into smaller batches.']

    headers = [h.strip().lower() for h in matrix[0]]
    col_index = {}
    for idx, h in enumerate(headers):
        if h not in col_index:
            col_index[h] = idx

    resolved = {}
    for canonical, candidates in ALIASES.items():
        for cand in candidates:
            if cand in col_index:
                resolved[canonical] = col_index[cand]
                break

    core_required = ['reviewer_id', 'product_id', 'rating', 'timestamp', 'review_text']
    missing = [col for col in core_required if col not in resolved]
    if missing:
        return [], [
            f"Missing required column(s): {', '.join(missing)}. Expected review_id, reviewer_id, product_id, store_node, rating, timestamp, review_text (also accepts Yelp aliases user_id, business_id, stars, date, text)."
        ]

    errors = []
    parsed_rows = []
    seen_ids = set()

    for row_idx, row in enumerate(matrix[1:], start=2):
        def get_val(name: str) -> str:
            idx = resolved.get(name)
            return row[idx].strip() if idx is not None and idx < len(row) else ''

        review_id = get_val('review_id') if 'review_id' in resolved else f"YLP-{row_idx - 1}"
        reviewer_id = get_val('reviewer_id')
        product_id = get_val('product_id')
        store_node = (
            get_val('store_node')
            if 'store_node' in resolved
            else f"Yelp_Node_{(ord(product_id[0]) % 3) + 1}" if product_id else ''
        )
        rating_str = get_val('rating')
        timestamp_str = get_val('timestamp')
        review_text = get_val('review_text')

        if not review_id or not reviewer_id or not product_id or not store_node:
            errors.append(f"Row {row_idx}: review_id, reviewer_id, product_id, and store_node must be non-empty.")
            if len(errors) >= 8:
                break
            continue

        if review_id in seen_ids:
            errors.append(f"Row {row_idx}: duplicate review_id '{review_id}'.")
            if len(errors) >= 8:
                break
            continue
        seen_ids.add(review_id)

        try:
            rating = float(rating_str)
            if rating < 1 or rating > 5:
                raise ValueError()
        except ValueError:
            errors.append(f"Row {row_idx}: rating '{rating_str}' must be a number between 1 and 5.")
            if len(errors) >= 8:
                break
            continue

        try:
            cleaned_ts = timestamp_str[:-1] + '+00:00' if timestamp_str.endswith('Z') else timestamp_str
            dt = datetime.fromisoformat(cleaned_ts)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            iso_ts = dt.isoformat()
        except ValueError:
            errors.append(f"Row {row_idx}: timestamp '{timestamp_str}' is not a valid ISO-8601 date.")
            if len(errors) >= 8:
                break
            continue

        if len(review_text) < 4:
            errors.append(f"Row {row_idx}: review_text is too short (minimum 4 characters).")
            if len(errors) >= 8:
                break
            continue

        gt_label = None
        if 'label' in resolved:
            raw_lbl = get_val('label').lower()
            if raw_lbl:
                if raw_lbl in ('1', 'spam', 'fake', 'true'):
                    gt_label = 1
                elif raw_lbl in ('0', 'genuine', 'real', 'false'):
                    gt_label = 0
                else:
                    errors.append(f"Row {row_idx}: optional label '{raw_lbl}' must be 0 or 1.")
                    if len(errors) >= 8:
                        break
                    continue

        parsed_rows.append({
            'review_id': review_id,
            'reviewer_id': reviewer_id,
            'product_id': product_id,
            'store_node': store_node,
            'rating': rating,
            'timestamp': iso_ts,
            'review_text': review_text,
            'ground_truth_label': gt_label,
        })

    if errors:
        return [], errors
    return parsed_rows, []
