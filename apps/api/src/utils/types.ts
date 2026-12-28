export interface BaseService {
  requestId?: string | null;
}

export type PaginatedResult<TItem> = {
  items: TItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type SelectOption = {
  value: string;
  label: string;
};
