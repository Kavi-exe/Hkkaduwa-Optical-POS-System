const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export interface Pagination {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

export function parsePagination(query: Record<string, unknown>): Pagination {
  const page = Math.max(parseInt(String(query.page || ''), 10) || DEFAULT_PAGE, 1);
  const limit = Math.min(
    Math.max(parseInt(String(query.limit || ''), 10) || DEFAULT_LIMIT, 1),
    MAX_LIMIT
  );
  return { page, limit, skip: (page - 1) * limit, take: limit };
}

export function paginationMeta(pagination: Pagination, total: number) {
  return {
    total,
    page: pagination.page,
    limit: pagination.limit,
    totalPages: Math.ceil(total / pagination.limit),
  };
}
